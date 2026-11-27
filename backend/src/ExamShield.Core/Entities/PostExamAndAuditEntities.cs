using ExamShield.Core.Enums;

namespace ExamShield.Core.Entities;

public class ScoreHistory
{
    public Guid Id { get; set; }
    public Guid AttemptId { get; set; }
    public Guid AttemptQuestionId { get; set; }
    public decimal OldMarks { get; set; }
    public decimal NewMarks { get; set; }
    public string Reason { get; set; } = string.Empty;
    public Guid ChangedById { get; set; }
    public DateTime ChangedAt { get; set; }
    public bool AfterPublication { get; set; }

    public Attempt Attempt { get; set; } = null!;
}

public class Dispute
{
    public Guid Id { get; set; }
    public Guid AttemptId { get; set; }
    public Guid AttemptQuestionId { get; set; }
    public DisputeCategory Category { get; set; }
    public string Reason { get; set; } = string.Empty;
    public DisputeStatus Status { get; set; } = DisputeStatus.Open;
    public string? Resolution { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? ResolvedAt { get; set; }
    public Guid? ResolvedById { get; set; }

    public Attempt Attempt { get; set; } = null!;
    public AttemptQuestion AttemptQuestion { get; set; } = null!;
}

public class ResultReport
{
    public Guid Id { get; set; }
    public Guid AttemptId { get; set; }
    public string VerificationCode { get; set; } = string.Empty;
    public decimal Percentage { get; set; }
    public DateTime IssuedAt { get; set; }
    public DateTime? RevokedAt { get; set; }
    public string? RevokedReason { get; set; }

    public Attempt Attempt { get; set; } = null!;
}

public class AdminAuditLog
{
    public Guid Id { get; set; }
    public DateTime At { get; set; }
    public Guid ActorId { get; set; }
    public string ActorName { get; set; } = string.Empty;
    public AdminAuditAction Action { get; set; }
    public string Target { get; set; } = string.Empty;
    public string Details { get; set; } = string.Empty;
}

public class ExamAuditLog
{
    public Guid Id { get; set; }
    public Guid ExamId { get; set; }
    public DateTime At { get; set; }
    public Guid ActorId { get; set; }
    public ExamAuditAction Action { get; set; }
    public string Target { get; set; } = string.Empty;
    public string Details { get; set; } = string.Empty;
}
