using System.ComponentModel.DataAnnotations;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using CsvHelper;
using ExamShield.Api.DTOs;
using ExamShield.Core.Entities;
using ExamShield.Core.Enums;
using ExamShield.Core.Exceptions;
using ExamShield.Core.Interfaces;
using ExamShield.Core.Services;
using ExamShield.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace ExamShield.Api.Controllers;

[ApiController]
[Route("api/admin/users")]
[Authorize(Roles = nameof(Role.Admin))]
public sealed class AdminUsersController : ControllerBase
{
    private readonly ExamDbContext _db;
    private readonly IPasswordHashingService _hasher;
    private readonly ICurrentUserService _currentUser;
    private readonly IUserSecurityCache _securityCache;
    private readonly TimeProvider _timeProvider;

    public AdminUsersController(
        ExamDbContext db,
        IPasswordHashingService hasher,
        ICurrentUserService currentUser,
        IUserSecurityCache securityCache,
        TimeProvider timeProvider)
    {
        _db = db;
        _hasher = hasher;
        _currentUser = currentUser;
        _securityCache = securityCache;
        _timeProvider = timeProvider;
    }

    [HttpGet]
    public async Task<ActionResult<PagedResponse<AdminUserListItemDto>>> List(
        [FromQuery] string? search,
        [FromQuery] Role? role,
        [FromQuery] bool activeOnly = false,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        [FromQuery] string? sort = "createdAt_desc",
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);
        if (search?.Length > 100) search = search[..100];

        var query = BuildFilteredQuery(search, role, activeOnly);
        query = sort switch
        {
            "name_asc" => query.OrderBy(u => u.FullName),
            "name_desc" => query.OrderByDescending(u => u.FullName),
            "createdAt_asc" => query.OrderBy(u => u.CreatedAt),
            _ => query.OrderByDescending(u => u.CreatedAt),
        };

        var total = await query.CountAsync(ct);
        var items = await query
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(u => new AdminUserListItemDto(u.Id, u.FullName, u.Email, u.Role, u.IsActive, u.CreatedAt, u.LastLoginAt))
            .ToListAsync(ct);

        return Ok(new PagedResponse<AdminUserListItemDto>(items, total, page, pageSize));
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<AdminUserDetailDto>> GetDetail(Guid id, CancellationToken ct)
    {
        var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == id, ct)
            ?? throw new NotFoundAppException("NotFound", "User not found.");

        var impact = await ComputeImpactAsync(id, ct);
        return Ok(new AdminUserDetailDto(user.Id, user.FullName, user.Email, user.Role, user.IsActive, user.CreatedAt, user.LastLoginAt, impact));
    }

    [HttpGet("{id:guid}/impact")]
    public async Task<ActionResult<UserImpactDto>> GetImpact(Guid id, CancellationToken ct)
    {
        var exists = await _db.Users.AnyAsync(u => u.Id == id, ct);
        if (!exists) throw new NotFoundAppException("NotFound", "User not found.");
        return Ok(await ComputeImpactAsync(id, ct));
    }

    [HttpPost]
    [EnableRateLimiting("admin-write")]
    public async Task<ActionResult<AdminUserListItemDto>> Create([FromBody] CreateAdminUserRequest req, CancellationToken ct)
    {
        if (!PasswordPolicy.IsValid(req.TemporaryPassword))
        {
            throw new ValidationAppException("WeakPassword", "Temporary password must be 8–128 chars with upper, lower, digit, and symbol.",
                new Dictionary<string, string[]> { ["temporaryPassword"] = ["Password does not meet complexity requirements."] });
        }

        var adminId = _currentUser.UserId ?? throw new UnauthorizedAppException();
        var adminName = await _db.Users.Where(u => u.Id == adminId).Select(u => u.FullName).FirstAsync(ct);
        var normEmail = req.Email.Trim().ToUpperInvariant();
        var now = _timeProvider.GetUtcNow().UtcDateTime;

        if (await _db.Users.AnyAsync(u => u.NormalizedEmail == normEmail, ct))
        {
            throw new ConflictAppException("EmailTaken", "An account with this email already exists.",
                new Dictionary<string, string[]> { ["email"] = ["This email address is already registered."] });
        }

        var user = new User
        {
            Id = Guid.NewGuid(),
            FullName = req.FullName.Trim(),
            Email = req.Email.Trim(),
            NormalizedEmail = normEmail,
            Role = req.Role,
            IsActive = true,
            MustChangePassword = req.MustChangePassword,
            SecurityStamp = Guid.NewGuid().ToString("N"),
            CreatedAt = now,
        };
        user.PasswordHash = _hasher.HashPassword(user, req.TemporaryPassword);

        _db.Users.Add(user);
        _db.AdminAuditLogs.Add(new AdminAuditLog
        {
            Id = Guid.NewGuid(),
            At = now,
            ActorId = adminId,
            ActorName = adminName,
            Action = AdminAuditAction.UserCreated,
            Target = user.FullName,
            Details = $"Created {user.Role} account {user.Email}",
        });

        try
        {
            await _db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            throw new ConflictAppException("EmailTaken", "An account with this email already exists.",
                new Dictionary<string, string[]> { ["email"] = ["This email address is already registered."] });
        }

        return CreatedAtAction(nameof(GetDetail), new { id = user.Id },
            new AdminUserListItemDto(user.Id, user.FullName, user.Email, user.Role, user.IsActive, user.CreatedAt, user.LastLoginAt));
    }

    [HttpPut("{id:guid}")]
    [EnableRateLimiting("admin-write")]
    public async Task<ActionResult<AdminUserListItemDto>> Update(Guid id, [FromBody] UpdateAdminUserRequest req, CancellationToken ct)
    {
        var adminId = _currentUser.UserId ?? throw new UnauthorizedAppException();
        await using var tx = await _db.Database.BeginTransactionAsync(ct);

        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == id, ct)
            ?? throw new NotFoundAppException("NotFound", "User not found.");

        if (id == adminId && (req.Role != user.Role || !req.IsActive))
        {
            throw new ConflictAppException("CannotModifySelf", "You cannot change your own role or deactivate your own account.");
        }

        if (user.Role == Role.Admin && (req.Role != Role.Admin || !req.IsActive))
        {
            var otherActiveAdmins = await _db.Users.CountAsync(u => u.Role == Role.Admin && u.IsActive && u.Id != id, ct);
            if (otherActiveAdmins == 0)
            {
                throw new ConflictAppException("LastAdmin", "At least one active admin is required.");
            }
        }

        if (req.Role != user.Role)
        {
            var impact = await ComputeImpactAsync(id, ct);
            if (impact.InProgressAttempts > 0 || impact.OwnedOpenExams > 0)
            {
                throw new ConflictAppException("RoleChangeBlocked", "Cannot change role while this user has in-progress attempts or owns non-completed exams.");
            }
        }

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        var adminName = await _db.Users.Where(u => u.Id == adminId).Select(u => u.FullName).FirstAsync(ct);
        var oldRole = user.Role;
        var oldActive = user.IsActive;

        user.FullName = req.FullName.Trim();
        user.Role = req.Role;
        user.IsActive = req.IsActive;

        if (oldRole != req.Role || !req.IsActive)
        {
            user.SecurityStamp = Guid.NewGuid().ToString("N");
            await RevokeRefreshTokensAsync(id, now, ct);
        }

        var action = oldRole != req.Role
            ? AdminAuditAction.RoleChanged
            : oldActive != req.IsActive
                ? (req.IsActive ? AdminAuditAction.UserActivated : AdminAuditAction.UserDeactivated)
                : AdminAuditAction.UserUpdated;

        _db.AdminAuditLogs.Add(new AdminAuditLog
        {
            Id = Guid.NewGuid(),
            At = now,
            ActorId = adminId,
            ActorName = adminName,
            Action = action,
            Target = user.FullName,
            Details = action == AdminAuditAction.RoleChanged
                ? $"Role changed from {oldRole} to {req.Role}"
                : $"Updated user account ({(req.IsActive ? "Active" : "Inactive")})",
        });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        _securityCache.Invalidate(id);

        return Ok(new AdminUserListItemDto(user.Id, user.FullName, user.Email, user.Role, user.IsActive, user.CreatedAt, user.LastLoginAt));
    }

    [HttpPost("{id:guid}/reset-password")]
    [EnableRateLimiting("admin-write")]
    public async Task<IActionResult> ResetPassword(Guid id, [FromBody] AdminResetPasswordRequest req, CancellationToken ct)
    {
        if (!PasswordPolicy.IsValid(req.TemporaryPassword))
        {
            throw new ValidationAppException("WeakPassword", "Temporary password must be 8–128 chars with upper, lower, digit, and symbol.");
        }

        var adminId = _currentUser.UserId ?? throw new UnauthorizedAppException();
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == id, ct)
            ?? throw new NotFoundAppException("NotFound", "User not found.");

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        var adminName = await _db.Users.Where(u => u.Id == adminId).Select(u => u.FullName).FirstAsync(ct);

        user.PasswordHash = _hasher.HashPassword(user, req.TemporaryPassword);
        user.MustChangePassword = req.MustChangePassword;
        user.SecurityStamp = Guid.NewGuid().ToString("N");
        await RevokeRefreshTokensAsync(id, now, ct);

        _db.AdminAuditLogs.Add(new AdminAuditLog
        {
            Id = Guid.NewGuid(),
            At = now,
            ActorId = adminId,
            ActorName = adminName,
            Action = AdminAuditAction.PasswordReset,
            Target = user.FullName,
            Details = $"Temporary password set (mustChangePassword={req.MustChangePassword})",
        });

        await _db.SaveChangesAsync(ct);
        _securityCache.Invalidate(id);
        return NoContent();
    }

    [HttpPost("{id:guid}/deactivate")]
    [EnableRateLimiting("admin-write")]
    public async Task<ActionResult<AdminUserListItemDto>> Deactivate(Guid id, CancellationToken ct)
    {
        var adminId = _currentUser.UserId ?? throw new UnauthorizedAppException();
        if (id == adminId)
        {
            throw new ConflictAppException("CannotModifySelf", "You can't deactivate your own account.");
        }

        await using var tx = await _db.Database.BeginTransactionAsync(ct);
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == id, ct)
            ?? throw new NotFoundAppException("NotFound", "User not found.");

        if (user.Role == Role.Admin)
        {
            var otherActiveAdmins = await _db.Users.CountAsync(u => u.Role == Role.Admin && u.IsActive && u.Id != id, ct);
            if (otherActiveAdmins == 0)
            {
                throw new ConflictAppException("LastAdmin", "At least one active admin is required.");
            }
        }

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        var adminName = await _db.Users.Where(u => u.Id == adminId).Select(u => u.FullName).FirstAsync(ct);
        user.IsActive = false;
        user.SecurityStamp = Guid.NewGuid().ToString("N");
        await RevokeRefreshTokensAsync(id, now, ct);

        _db.AdminAuditLogs.Add(new AdminAuditLog
        {
            Id = Guid.NewGuid(),
            At = now,
            ActorId = adminId,
            ActorName = adminName,
            Action = AdminAuditAction.UserDeactivated,
            Target = user.FullName,
            Details = "Account deactivated by administrator",
        });

        await _db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        _securityCache.Invalidate(id);

        return Ok(new AdminUserListItemDto(user.Id, user.FullName, user.Email, user.Role, user.IsActive, user.CreatedAt, user.LastLoginAt));
    }

    [HttpPost("{id:guid}/activate")]
    [EnableRateLimiting("admin-write")]
    public async Task<ActionResult<AdminUserListItemDto>> Activate(Guid id, CancellationToken ct)
    {
        var adminId = _currentUser.UserId ?? throw new UnauthorizedAppException();
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == id, ct)
            ?? throw new NotFoundAppException("NotFound", "User not found.");

        var now = _timeProvider.GetUtcNow().UtcDateTime;
        var adminName = await _db.Users.Where(u => u.Id == adminId).Select(u => u.FullName).FirstAsync(ct);
        user.IsActive = true;

        _db.AdminAuditLogs.Add(new AdminAuditLog
        {
            Id = Guid.NewGuid(),
            At = now,
            ActorId = adminId,
            ActorName = adminName,
            Action = AdminAuditAction.UserActivated,
            Target = user.FullName,
            Details = "Account activated by administrator",
        });

        await _db.SaveChangesAsync(ct);
        _securityCache.Invalidate(id);

        return Ok(new AdminUserListItemDto(user.Id, user.FullName, user.Email, user.Role, user.IsActive, user.CreatedAt, user.LastLoginAt));
    }

    [HttpGet("export")]
    public async Task<IActionResult> Export(
        [FromQuery] string? search,
        [FromQuery] Role? role,
        [FromQuery] bool activeOnly = false,
        CancellationToken ct = default)
    {
        var adminId = _currentUser.UserId ?? throw new UnauthorizedAppException();
        var adminName = await _db.Users.Where(u => u.Id == adminId).Select(u => u.FullName).FirstAsync(ct);

        var rows = await BuildFilteredQuery(search, role, activeOnly)
            .OrderBy(u => u.FullName)
            .Select(u => new { u.Id, u.FullName, u.Email, u.Role, u.IsActive, u.CreatedAt })
            .ToListAsync(ct);

        using var sw = new StringWriter();
        using var csv = new CsvWriter(sw, CultureInfo.InvariantCulture);
        csv.WriteField("Id");
        csv.WriteField("FullName");
        csv.WriteField("Email");
        csv.WriteField("Role");
        csv.WriteField("IsActive");
        csv.WriteField("CreatedAt");
        csv.NextRecord();

        foreach (var r in rows)
        {
            csv.WriteField(r.Id.ToString());
            csv.WriteField(CsvSanitizer.SanitizeCell(r.FullName));
            csv.WriteField(CsvSanitizer.SanitizeCell(r.Email));
            csv.WriteField(r.Role.ToString());
            csv.WriteField(r.IsActive ? "true" : "false");
            csv.WriteField(r.CreatedAt.ToString("O"));
            csv.NextRecord();
        }

        _db.AdminAuditLogs.Add(new AdminAuditLog
        {
            Id = Guid.NewGuid(),
            At = _timeProvider.GetUtcNow().UtcDateTime,
            ActorId = adminId,
            ActorName = adminName,
            Action = AdminAuditAction.UsersExported,
            Target = "Users CSV",
            Details = $"Exported {rows.Count} user record(s)",
        });
        await _db.SaveChangesAsync(ct);

        return File(Encoding.UTF8.GetBytes(sw.ToString()), "text/csv; charset=utf-8", "examshield-users.csv");
    }

    [HttpGet("import/template.csv")]
    public IActionResult DownloadTemplate()
    {
        const string csv = "fullName,email,role\nAli Raza,new.candidate@examshield.test,Candidate\nDr. Sara Khan,sara.examiner@examshield.test,Examiner\n";
        return File(Encoding.UTF8.GetBytes(csv), "text/csv; charset=utf-8", "users-template.csv");
    }

    [HttpPost("import")]
    [RequestSizeLimit(2 * 1024 * 1024)]
    [EnableRateLimiting("admin-write")]
    public async Task<ActionResult<AdminUserImportResponse>> Import(
        IFormFile file,
        [FromQuery] bool dryRun = true,
        CancellationToken ct = default)
    {
        if (file is null || file.Length == 0)
            throw new ValidationAppException("EmptyFile", "Uploaded file is empty.");

        var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (ext is not ".csv" and not ".json")
            throw new ValidationAppException("UnsupportedFileType", "Only .csv and .json files are allowed.");

        var rawRows = new List<(int Row, string FullName, string Email, string RoleStr)>();
        using (var reader = new StreamReader(file.OpenReadStream(), Encoding.UTF8))
        {
            var content = await reader.ReadToEndAsync(ct);
            if (string.IsNullOrWhiteSpace(content))
                throw new ValidationAppException("EmptyFile", "Uploaded file is empty.");

            if (ext == ".json")
            {
                try
                {
                    using var doc = JsonDocument.Parse(content);
                    if (doc.RootElement.ValueKind != JsonValueKind.Array)
                        throw new ValidationAppException("InvalidJson", "JSON root must be an array.");
                    int rNum = 1;
                    foreach (var el in doc.RootElement.EnumerateArray())
                    {
                        var fn = el.TryGetProperty("fullName", out var fProp) ? fProp.GetString() ?? "" : "";
                        var em = el.TryGetProperty("email", out var eProp) ? eProp.GetString() ?? "" : "";
                        var rl = el.TryGetProperty("role", out var rProp) ? rProp.GetString() ?? "Candidate" : "Candidate";
                        rawRows.Add((rNum++, fn, em, rl));
                    }
                }
                catch (JsonException)
                {
                    throw new ValidationAppException("InvalidJson", "Invalid JSON format.");
                }
            }
            else
            {
                using var sr = new StringReader(content);
                using var csv = new CsvReader(sr, CultureInfo.InvariantCulture);
                if (!await csv.ReadAsync() || !csv.ReadHeader())
                    throw new ValidationAppException("InvalidHeader", "CSV header is missing.");
                var headers = (csv.HeaderRecord ?? []).Select(h => h.Trim().ToLowerInvariant()).ToHashSet();
                if (!headers.Contains("fullname") || !headers.Contains("email"))
                    throw new ValidationAppException("InvalidHeader", "CSV must contain fullName and email columns.");

                int rNum = 2;
                while (await csv.ReadAsync())
                {
                    var fn = csv.TryGetField<string>("fullName", out var fVal) ? fVal ?? "" : "";
                    var em = csv.TryGetField<string>("email", out var eVal) ? eVal ?? "" : "";
                    var rl = csv.TryGetField<string>("role", out var rVal) ? rVal ?? "Candidate" : "Candidate";
                    rawRows.Add((rNum++, fn, em, rl));
                }
            }
        }

        if (rawRows.Count > 500)
            throw new ValidationAppException("TooManyRows", "Maximum 500 rows allowed per import.");

        var existingEmails = (await _db.Users.AsNoTracking().Select(u => u.NormalizedEmail).ToListAsync(ct)).ToHashSet();
        var seenEmails = new HashSet<string>();
        var errors = new List<ImportErrorDto>();
        var valid = new List<(int Row, string FullName, string Email, Role Role)>();

        foreach (var (row, fn, em, roleStr) in rawRows)
        {
            var name = fn.Trim();
            var email = em.Trim();
            var norm = email.ToUpperInvariant();

            if (name.Length < 2 || name.Length > 100)
            {
                errors.Add(new ImportErrorDto(row, "fullName", name, "Full name must be 2–100 characters."));
            }
            else if (email.Length > 254 || !new EmailAddressAttribute().IsValid(email))
            {
                errors.Add(new ImportErrorDto(row, "email", email, "Invalid email format."));
            }
            else if (!Enum.TryParse<Role>(roleStr.Trim(), ignoreCase: false, out var parsedRole))
            {
                errors.Add(new ImportErrorDto(row, "role", roleStr, "Role must be Admin, Examiner, or Candidate."));
            }
            else if (existingEmails.Contains(norm) || !seenEmails.Add(norm))
            {
                errors.Add(new ImportErrorDto(row, "email", email, "Email already exists or is duplicated."));
            }
            else
            {
                valid.Add((row, name, email, parsedRole));
            }
        }

        var credentials = new List<ImportedCredentialDto>();
        int imported = 0;

        if (!dryRun && valid.Count > 0)
        {
            var adminId = _currentUser.UserId ?? throw new UnauthorizedAppException();
            var adminName = await _db.Users.Where(u => u.Id == adminId).Select(u => u.FullName).FirstAsync(ct);
            var now = _timeProvider.GetUtcNow().UtcDateTime;

            await using var tx = await _db.Database.BeginTransactionAsync(ct);
            foreach (var v in valid)
            {
                var tempPw = GenerateCompliantTempPassword();
                var u = new User
                {
                    Id = Guid.NewGuid(),
                    FullName = v.FullName,
                    Email = v.Email,
                    NormalizedEmail = v.Email.ToUpperInvariant(),
                    Role = v.Role,
                    IsActive = true,
                    MustChangePassword = true,
                    SecurityStamp = Guid.NewGuid().ToString("N"),
                    CreatedAt = now,
                };
                u.PasswordHash = _hasher.HashPassword(u, tempPw);
                _db.Users.Add(u);
                credentials.Add(new ImportedCredentialDto(u.Email, tempPw));
            }

            _db.AdminAuditLogs.Add(new AdminAuditLog
            {
                Id = Guid.NewGuid(),
                At = now,
                ActorId = adminId,
                ActorName = adminName,
                Action = AdminAuditAction.UsersImported,
                Target = $"{valid.Count} users",
                Details = $"Imported {valid.Count} user(s) from {Path.GetFileName(file.FileName)}",
            });

            await _db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            imported = valid.Count;
        }

        Response.Headers["Cache-Control"] = "no-store";
        return Ok(new AdminUserImportResponse(
            Path.GetFileName(file.FileName),
            file.Length,
            rawRows.Count,
            valid.Count,
            errors,
            valid.Take(5).Select(v => new AdminUserImportPreviewRowDto(v.Row, v.FullName, v.Email, v.Role)).ToList(),
            imported,
            credentials));
    }

    private IQueryable<User> BuildFilteredQuery(string? search, Role? role, bool activeOnly)
    {
        var query = _db.Users.AsNoTracking();
        if (activeOnly) query = query.Where(u => u.IsActive);
        if (role.HasValue) query = query.Where(u => u.Role == role.Value);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(u => u.FullName.ToLower().Contains(term) || u.Email.ToLower().Contains(term));
        }
        return query;
    }

    private async Task<UserImpactDto> ComputeImpactAsync(Guid userId, CancellationToken ct)
    {
        var now = _timeProvider.GetUtcNow().UtcDateTime;
        var inProgress = await _db.Attempts.CountAsync(a => !a.IsSandbox && a.UserId == userId && a.Status == AttemptStatus.InProgress, ct);
        var upcomingEnrollments = await _db.Enrollments.CountAsync(e => e.CandidateId == userId && e.Exam.StartAtUtc > now && !e.Exam.IsDeleted, ct);
        var ownedOpenExams = await _db.Exams.CountAsync(e => e.OwnerId == userId && !e.IsDeleted && (!e.EndAtUtc.HasValue || e.EndAtUtc > now || e.Attempts.Any(a => !a.IsSandbox && a.Status == AttemptStatus.InProgress)), ct);
        return new UserImpactDto(inProgress, upcomingEnrollments, ownedOpenExams);
    }

    private async Task RevokeRefreshTokensAsync(Guid userId, DateTime now, CancellationToken ct)
    {
        var tokens = await _db.RefreshTokens.Where(t => t.UserId == userId && t.RevokedAt == null).ToListAsync(ct);
        foreach (var t in tokens) t.RevokedAt = now;
    }

    private static string GenerateCompliantTempPassword()
    {
        const string upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
        const string lower = "abcdefghijkmnpqrstuvwxyz";
        const string digits = "23456789";
        const string symbols = "!@#$%&*?";
        var all = upper + lower + digits + symbols;
        var chars = new char[12];
        chars[0] = upper[RandomNumberGenerator.GetInt32(upper.Length)];
        chars[1] = lower[RandomNumberGenerator.GetInt32(lower.Length)];
        chars[2] = digits[RandomNumberGenerator.GetInt32(digits.Length)];
        chars[3] = symbols[RandomNumberGenerator.GetInt32(symbols.Length)];
        for (int i = 4; i < 12; i++)
            chars[i] = all[RandomNumberGenerator.GetInt32(all.Length)];
        RandomNumberGenerator.Shuffle(chars.AsSpan());
        return new string(chars);
    }
}
