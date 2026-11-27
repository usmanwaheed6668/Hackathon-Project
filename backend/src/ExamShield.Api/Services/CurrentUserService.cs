using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using ExamShield.Core.Enums;
using ExamShield.Core.Interfaces;

namespace ExamShield.Api.Services;

public sealed class CurrentUserService : ICurrentUserService
{
    private readonly IHttpContextAccessor _httpContextAccessor;

    public CurrentUserService(IHttpContextAccessor httpContextAccessor)
    {
        _httpContextAccessor = httpContextAccessor;
    }

    public bool IsAuthenticated => _httpContextAccessor.HttpContext?.User?.Identity?.IsAuthenticated ?? false;

    public Guid? UserId
    {
        get
        {
            var sub = _httpContextAccessor.HttpContext?.User?.FindFirstValue(JwtRegisteredClaimNames.Sub)
                   ?? _httpContextAccessor.HttpContext?.User?.FindFirstValue(ClaimTypes.NameIdentifier);
            return Guid.TryParse(sub, out var id) ? id : null;
        }
    }

    public Role? Role
    {
        get
        {
            var r = _httpContextAccessor.HttpContext?.User?.FindFirstValue(ClaimTypes.Role)
                 ?? _httpContextAccessor.HttpContext?.User?.FindFirstValue("role");
            return Enum.TryParse<Role>(r, out var parsed) ? parsed : null;
        }
    }

    public string? SecurityStamp => _httpContextAccessor.HttpContext?.User?.FindFirstValue("stamp");
}
