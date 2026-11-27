using ExamShield.Core.Enums;

namespace ExamShield.Core.Entities;

public class User
{
    public Guid Id { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string NormalizedEmail { get; set; } = string.Empty;
    public Role Role { get; set; }
    public string PasswordHash { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
    public bool MustChangePassword { get; set; }
    public string SecurityStamp { get; set; } = Guid.NewGuid().ToString("N");
    public int AccessFailedCount { get; set; }
    public DateTime? LockoutEndUtc { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? LastLoginAt { get; set; }
    public byte[] RowVersion { get; set; } = Array.Empty<byte>();

    public UserPreference? Preference { get; set; }
    public ICollection<RefreshToken> RefreshTokens { get; set; } = new List<RefreshToken>();
}

public class RefreshToken
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public string TokenHash { get; set; } = string.Empty;
    public Guid FamilyId { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime ExpiresAt { get; set; }
    public DateTime AbsoluteExpiresAt { get; set; }
    public DateTime? RotatedAt { get; set; }
    public DateTime? RevokedAt { get; set; }
    public Guid? ReplacedById { get; set; }

    public User User { get; set; } = null!;
}

public class UserPreference
{
    public Guid UserId { get; set; }
    public ThemePreference Theme { get; set; } = ThemePreference.light;
    public FontSizePreference FontSize { get; set; } = FontSizePreference.md;
    public LayoutPreference Layout { get; set; } = LayoutPreference.paletteRight;
    public bool HighContrast { get; set; }
    public GradingLayout GradingLayout { get; set; } = GradingLayout.SplitScreen;
    public bool AutoAdvance { get; set; } = true;
    public bool BlindGrading { get; set; }

    public User User { get; set; } = null!;
}
