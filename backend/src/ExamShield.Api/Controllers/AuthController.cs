using ExamShield.Api.DTOs;
using ExamShield.Core.Entities;
using ExamShield.Core.Exceptions;
using ExamShield.Core.Interfaces;
using ExamShield.Core.Services;
using ExamShield.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace ExamShield.Api.Controllers;

[ApiController]
[Route("api/auth")]
public sealed class AuthController : ControllerBase
{
    private const string RefreshCookieName = "es_rt";
    private readonly ExamDbContext _db;
    private readonly IPasswordHashingService _hasher;
    private readonly ITokenService _tokenService;
    private readonly ICurrentUserService _currentUser;
    private readonly IUserSecurityCache _securityCache;
    private readonly IMemoryCache _memoryCache;
    private readonly TimeProvider _timeProvider;
    private readonly IConfiguration _config;

    public AuthController(
        ExamDbContext db,
        IPasswordHashingService hasher,
        ITokenService tokenService,
        ICurrentUserService currentUser,
        IUserSecurityCache securityCache,
        IMemoryCache memoryCache,
        TimeProvider timeProvider,
        IConfiguration config)
    {
        _db = db;
        _hasher = hasher;
        _tokenService = tokenService;
        _currentUser = currentUser;
        _securityCache = securityCache;
        _memoryCache = memoryCache;
        _timeProvider = timeProvider;
        _config = config;
    }

    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting("login-ip")]
    public async Task<ActionResult<AuthResponse>> Login([FromBody] LoginRequest req, CancellationToken ct)
    {
        var now = _timeProvider.GetUtcNow().UtcDateTime;
        var normEmail = req.Email.Trim().ToUpperInvariant();
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown";

        // Per IP + email rate limit: 5 per minute
        var rlKey = $"login-rl:{ip}:{normEmail}";
        var count = _memoryCache.Get<int>(rlKey);
        if (count >= 5)
        {
            Response.Headers["Retry-After"] = "60";
            throw new TooManyRequestsAppException("Too many login attempts. Please wait 1 minute.");
        }
        _memoryCache.Set(rlKey, count + 1, TimeSpan.FromMinutes(1));

        var user = await _db.Users.FirstOrDefaultAsync(u => u.NormalizedEmail == normEmail, ct);

        if (user is null)
        {
            // Constant-time dummy check so timing does not leak user existence
            _hasher.VerifyPassword(new User(), _hasher.DummyHash, req.Password);
            throw new UnauthorizedAppException("InvalidCredentials", "Invalid email or password");
        }

        if (!user.IsActive || (user.LockoutEndUtc.HasValue && user.LockoutEndUtc.Value > now))
        {
            _hasher.VerifyPassword(user, user.PasswordHash, req.Password);
            throw new UnauthorizedAppException("InvalidCredentials", "Invalid email or password");
        }

        var (verified, needsRehash) = _hasher.VerifyPassword(user, user.PasswordHash, req.Password);
        if (!verified)
        {
            user.AccessFailedCount += 1;
            if (user.AccessFailedCount >= 5)
            {
                user.LockoutEndUtc = now.AddMinutes(5);
                user.AccessFailedCount = 0;
            }
            await _db.SaveChangesAsync(ct);
            throw new UnauthorizedAppException("InvalidCredentials", "Invalid email or password");
        }

        user.AccessFailedCount = 0;
        user.LockoutEndUtc = null;
        user.LastLoginAt = now;
        if (needsRehash)
        {
            user.PasswordHash = _hasher.HashPassword(user, req.Password);
        }

        var rawRefresh = _tokenService.GenerateRefreshToken();
        var refreshEntity = new RefreshToken
        {
            Id = Guid.NewGuid(),
            UserId = user.Id,
            TokenHash = _tokenService.HashToken(rawRefresh),
            FamilyId = Guid.NewGuid(),
            CreatedAt = now,
            ExpiresAt = now.AddHours(8),
            AbsoluteExpiresAt = now.AddHours(12),
        };
        _db.RefreshTokens.Add(refreshEntity);
        await _db.SaveChangesAsync(ct);

        SetRefreshCookie(rawRefresh, refreshEntity.ExpiresAt);
        var (accessToken, expiresAt) = _tokenService.CreateAccessToken(user);

        return Ok(new AuthResponse(
            accessToken,
            expiresAt,
            new UserDto(user.Id, user.FullName, user.Email, user.Role),
            user.MustChangePassword));
    }

    [HttpPost("refresh")]
    [AllowAnonymous]
    [EnableRateLimiting("refresh")]
    public async Task<ActionResult<AuthResponse>> Refresh(CancellationToken ct)
    {
        ValidateCsrfAndOrigin();

        if (!Request.Cookies.TryGetValue(RefreshCookieName, out var rawToken) || string.IsNullOrWhiteSpace(rawToken))
        {
            throw new UnauthorizedAppException("RefreshMissing", "Session expired");
        }

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        var hash = _tokenService.HashToken(rawToken);
        var existing = await _db.RefreshTokens
            .Include(r => r.User)
            .FirstOrDefaultAsync(r => r.TokenHash == hash, ct);

        if (existing is null || existing.RevokedAt.HasValue || existing.AbsoluteExpiresAt <= now)
        {
            throw new UnauthorizedAppException("RefreshInvalid", "Session expired");
        }

        if (!existing.User.IsActive)
        {
            throw new UnauthorizedAppException("AccountDisabled", "Session expired");
        }

        // Reuse detection with 10-second grace window
        if (existing.RotatedAt.HasValue)
        {
            if (now - existing.RotatedAt.Value <= TimeSpan.FromSeconds(10) && existing.ReplacedById.HasValue)
            {
                var (accessGrace, expGrace) = _tokenService.CreateAccessToken(existing.User);
                return Ok(new AuthResponse(
                    accessGrace,
                    expGrace,
                    new UserDto(existing.User.Id, existing.User.FullName, existing.User.Email, existing.User.Role),
                    existing.User.MustChangePassword));
            }

            // Reuse outside grace window: revoke whole family
            var familyTokens = await _db.RefreshTokens
                .Where(r => r.FamilyId == existing.FamilyId && r.RevokedAt == null)
                .ToListAsync(ct);
            foreach (var ft in familyTokens) ft.RevokedAt = now;
            await _db.SaveChangesAsync(ct);
            ClearRefreshCookie();
            throw new UnauthorizedAppException("RefreshReuse", "Session expired");
        }

        if (existing.ExpiresAt <= now)
        {
            throw new UnauthorizedAppException("RefreshExpired", "Session expired");
        }

        var nextRaw = _tokenService.GenerateRefreshToken();
        var nextEntity = new RefreshToken
        {
            Id = Guid.NewGuid(),
            UserId = existing.UserId,
            TokenHash = _tokenService.HashToken(nextRaw),
            FamilyId = existing.FamilyId,
            CreatedAt = now,
            ExpiresAt = new DateTime(Math.Min(now.AddHours(8).Ticks, existing.AbsoluteExpiresAt.Ticks), DateTimeKind.Utc),
            AbsoluteExpiresAt = existing.AbsoluteExpiresAt,
        };

        existing.RotatedAt = now;
        existing.ReplacedById = nextEntity.Id;
        _db.RefreshTokens.Add(nextEntity);
        await _db.SaveChangesAsync(ct);

        SetRefreshCookie(nextRaw, nextEntity.ExpiresAt);
        var (accessToken, expiresAt) = _tokenService.CreateAccessToken(existing.User);

        return Ok(new AuthResponse(
            accessToken,
            expiresAt,
            new UserDto(existing.User.Id, existing.User.FullName, existing.User.Email, existing.User.Role),
            existing.User.MustChangePassword));
    }

    [HttpPost("logout")]
    [AllowAnonymous]
    public async Task<IActionResult> Logout(CancellationToken ct)
    {
        ValidateCsrfAndOrigin();

        if (Request.Cookies.TryGetValue(RefreshCookieName, out var rawToken) && !string.IsNullOrWhiteSpace(rawToken))
        {
            var now = _timeProvider.GetUtcNow().UtcDateTime;
            var hash = _tokenService.HashToken(rawToken);
            var existing = await _db.RefreshTokens.FirstOrDefaultAsync(r => r.TokenHash == hash, ct);
            if (existing != null)
            {
                var family = await _db.RefreshTokens
                    .Where(r => r.FamilyId == existing.FamilyId && r.RevokedAt == null)
                    .ToListAsync(ct);
                foreach (var t in family) t.RevokedAt = now;
                await _db.SaveChangesAsync(ct);
            }
        }

        ClearRefreshCookie();
        return NoContent();
    }

    [HttpGet("me")]
    public async Task<ActionResult<MeResponse>> Me(CancellationToken ct)
    {
        var userId = _currentUser.UserId ?? throw new UnauthorizedAppException();
        var u = await _db.Users.AsNoTracking().FirstOrDefaultAsync(x => x.Id == userId, ct)
            ?? throw new UnauthorizedAppException();

        return Ok(new MeResponse(u.Id, u.FullName, u.Email, u.Role, u.MustChangePassword));
    }

    [HttpPost("change-password")]
    [EnableRateLimiting("change-password")]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest req, CancellationToken ct)
    {
        var userId = _currentUser.UserId ?? throw new UnauthorizedAppException();
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == userId, ct)
            ?? throw new UnauthorizedAppException();

        var (verified, _) = _hasher.VerifyPassword(user, user.PasswordHash, req.CurrentPassword);
        if (!verified)
        {
            throw new ValidationAppException("InvalidCredentials", "Current password is incorrect.");
        }

        if (!PasswordPolicy.IsValid(req.NewPassword))
        {
            throw new ValidationAppException("WeakPassword", "Password must be 8–128 chars with upper, lower, digit, and symbol.");
        }

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        user.PasswordHash = _hasher.HashPassword(user, req.NewPassword);
        user.MustChangePassword = false;
        user.SecurityStamp = Guid.NewGuid().ToString("N");

        // Keep current refresh family if present; revoke other sessions
        Guid? currentFamilyId = null;
        if (Request.Cookies.TryGetValue(RefreshCookieName, out var rawToken) && !string.IsNullOrWhiteSpace(rawToken))
        {
            var hash = _tokenService.HashToken(rawToken);
            currentFamilyId = await _db.RefreshTokens
                .Where(r => r.TokenHash == hash)
                .Select(r => (Guid?)r.FamilyId)
                .FirstOrDefaultAsync(ct);
        }

        var otherTokens = await _db.RefreshTokens
            .Where(r => r.UserId == userId && r.RevokedAt == null && (!currentFamilyId.HasValue || r.FamilyId != currentFamilyId.Value))
            .ToListAsync(ct);
        foreach (var t in otherTokens) t.RevokedAt = now;

        await _db.SaveChangesAsync(ct);
        _securityCache.Invalidate(userId);
        return NoContent();
    }

    private void ValidateCsrfAndOrigin()
    {
        if (!Request.Headers.TryGetValue("X-CSRF", out var csrf) || csrf.ToString() != "1")
        {
            throw new ForbiddenAppException("CsrfRequired", "Missing CSRF header.");
        }

        if (Request.Headers.TryGetValue("Origin", out var originHeader) && !string.IsNullOrWhiteSpace(originHeader))
        {
            var allowed = _config.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
            var origin = originHeader.ToString().TrimEnd('/');
            if (allowed.Length > 0 && !allowed.Any(a => string.Equals(a.TrimEnd('/'), origin, StringComparison.OrdinalIgnoreCase)))
            {
                throw new ForbiddenAppException("InvalidOrigin", "Origin not allowed.");
            }
        }
    }

    private void SetRefreshCookie(string rawToken, DateTime expiresAtUtc)
    {
        Response.Cookies.Append(RefreshCookieName, rawToken, new CookieOptions
        {
            HttpOnly = true,
            Secure = true,
            SameSite = SameSiteMode.Strict,
            Path = "/api/auth",
            Expires = expiresAtUtc,
        });
    }

    private void ClearRefreshCookie()
    {
        Response.Cookies.Delete(RefreshCookieName, new CookieOptions
        {
            HttpOnly = true,
            Secure = true,
            SameSite = SameSiteMode.Strict,
            Path = "/api/auth",
        });
    }
}
