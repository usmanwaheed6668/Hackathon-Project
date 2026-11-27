using ExamShield.Core.Entities;
using ExamShield.Core.Enums;

namespace ExamShield.Core.Interfaces;

public interface ICurrentUserService
{
    Guid? UserId { get; }
    Role? Role { get; }
    string? SecurityStamp { get; }
    bool IsAuthenticated { get; }
}

public interface IPasswordHashingService
{
    string HashPassword(User user, string password);
    (bool Verified, bool NeedsRehash) VerifyPassword(User user, string hash, string providedPassword);
    string DummyHash { get; }
}

public interface ITokenService
{
    (string Token, DateTime ExpiresAtUtc) CreateAccessToken(User user);
    string GenerateRefreshToken();
    string HashToken(string token);
}

public interface IUserSecurityCache
{
    void Invalidate(Guid userId);
}

public interface IVerificationCodeGenerator
{
    string GenerateCode();
}

public interface IPdfReportService
{
    byte[] GenerateCandidateReportPdf(
        string candidateName,
        string examTitle,
        string examinerName,
        DateTime submittedAtUtc,
        decimal score,
        decimal totalMarks,
        decimal percentage,
        bool passed,
        string verificationCode,
        string verifyUrl,
        IReadOnlyList<(int Order, string Text, decimal Marks, decimal AwardedMarks, bool IsVoided)> questions);

    byte[] GenerateExamSummaryPdf(
        string examTitle,
        DateTime? concludedAtUtc,
        int attemptsCount,
        int enrolledCount,
        decimal averagePercent,
        decimal passRate,
        IReadOnlyList<(int Rank, string Name, string Email, decimal Score, decimal TotalMarks, decimal Percentage, bool Passed)> candidates);
}
