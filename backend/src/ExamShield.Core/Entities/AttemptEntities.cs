using ExamShield.Core.Enums;

namespace ExamShield.Core.Entities;

public class Attempt
{
    public Guid Id { get; set; }
    public Guid ExamId { get; set; }
    public Guid UserId { get; set; }
    public bool IsSandbox { get; set; }
    public AttemptStatus Status { get; set; } = AttemptStatus.InProgress;
    public DateTime StartedAt { get; set; }
    public DateTime Deadline { get; set; }
    public int GrantedMinutes { get; set; }
    public DateTime? SubmittedAt { get; set; }
    public decimal AutoScore { get; set; }
    public decimal WrittenScore { get; set; }
    public decimal TotalScore { get; set; }
    public bool IsGraded { get; set; }
    public DateTime LastSeenAt { get; set; }
    public int VerifiedOfflineSeconds { get; set; }
    public string? LastDeviceId { get; set; }
    public long LastClientSeq { get; set; }
    public byte[] RowVersion { get; set; } = Array.Empty<byte>();

    public Exam Exam { get; set; } = null!;
    public User User { get; set; } = null!;
    public ICollection<AttemptQuestion> AttemptQuestions { get; set; } = new List<AttemptQuestion>();
    public Scratchpad? Scratchpad { get; set; }
    public ICollection<Incident> Incidents { get; set; } = new List<Incident>();
    public ICollection<TimeExtension> TimeExtensions { get; set; } = new List<TimeExtension>();
    public ICollection<Dispute> Disputes { get; set; } = new List<Dispute>();
    public ICollection<ScoreHistory> ScoreHistories { get; set; } = new List<ScoreHistory>();
    public ICollection<ResultReport> ResultReports { get; set; } = new List<ResultReport>();
    public ICollection<AnnouncementReceipt> AnnouncementReceipts { get; set; } = new List<AnnouncementReceipt>();
}

public class AttemptQuestion
{
    public Guid Id { get; set; }
    public Guid AttemptId { get; set; }
    public Guid SourceQuestionId { get; set; }
    public int Order { get; set; }
    public QuestionType Type { get; set; }
    public string Text { get; set; } = string.Empty;
    public decimal Marks { get; set; }
    public MultiSelectScoring ScoringRule { get; set; }
    public string? ModelAnswer { get; set; }
    public decimal? AwardedMarks { get; set; }
    public string? Feedback { get; set; }
    public Guid? GradedById { get; set; }
    public DateTime? GradedAt { get; set; }
    public bool IsVoided { get; set; }

    public Attempt Attempt { get; set; } = null!;
    public ICollection<AttemptOption> Options { get; set; } = new List<AttemptOption>();
    public Answer? Answer { get; set; }
}

public class AttemptOption
{
    public Guid Id { get; set; }
    public Guid AttemptQuestionId { get; set; }
    public string Text { get; set; } = string.Empty;
    public bool IsCorrect { get; set; }
    public int Order { get; set; }

    public AttemptQuestion AttemptQuestion { get; set; } = null!;
}

public class Answer
{
    public Guid Id { get; set; }
    public Guid AttemptQuestionId { get; set; }
    public string? WrittenText { get; set; }
    public bool IsMarkedForReview { get; set; }
    public long ClientSeq { get; set; }
    public DateTime? SavedAt { get; set; }

    public AttemptQuestion AttemptQuestion { get; set; } = null!;
    public ICollection<AnswerSelection> Selections { get; set; } = new List<AnswerSelection>();
}

public class AnswerSelection
{
    public Guid Id { get; set; }
    public Guid AnswerId { get; set; }
    public Guid AttemptOptionId { get; set; }

    public Answer Answer { get; set; } = null!;
    public AttemptOption AttemptOption { get; set; } = null!;
}

public class Scratchpad
{
    public Guid Id { get; set; }
    public Guid AttemptId { get; set; }
    public string Content { get; set; } = string.Empty;
    public DateTime UpdatedAt { get; set; }

    public Attempt Attempt { get; set; } = null!;
}

public class Incident
{
    public Guid Id { get; set; }
    public Guid AttemptId { get; set; }
    public IncidentType Type { get; set; }
    public string Details { get; set; } = string.Empty;
    public DateTime? ClientTime { get; set; }
    public DateTime ServerTime { get; set; }

    public Attempt Attempt { get; set; } = null!;
}

public class Announcement
{
    public Guid Id { get; set; }
    public Guid ExamId { get; set; }
    public string Message { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }

    public Exam Exam { get; set; } = null!;
    public ICollection<AnnouncementReceipt> Receipts { get; set; } = new List<AnnouncementReceipt>();
}

public class AnnouncementReceipt
{
    public Guid Id { get; set; }
    public Guid AnnouncementId { get; set; }
    public Guid AttemptId { get; set; }
    public DateTime ReceivedAt { get; set; }

    public Announcement Announcement { get; set; } = null!;
    public Attempt Attempt { get; set; } = null!;
}

public class TimeExtension
{
    public Guid Id { get; set; }
    public Guid AttemptId { get; set; }
    public int Minutes { get; set; }
    public string Reason { get; set; } = string.Empty;
    public Guid GrantedById { get; set; }
    public DateTime GrantedAt { get; set; }
    public DateTime PreviousDeadline { get; set; }
    public DateTime NewDeadline { get; set; }

    public Attempt Attempt { get; set; } = null!;
}
