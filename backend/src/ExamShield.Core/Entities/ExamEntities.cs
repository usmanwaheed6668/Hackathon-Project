using ExamShield.Core.Enums;

namespace ExamShield.Core.Entities;

public class Category
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;

    public ICollection<Question> Questions { get; set; } = new List<Question>();
}

public class Question
{
    public Guid Id { get; set; }
    public QuestionType Type { get; set; }
    public string Text { get; set; } = string.Empty;
    public Guid CategoryId { get; set; }
    public Difficulty Difficulty { get; set; }
    public decimal DefaultMarks { get; set; }
    public string? ModelAnswer { get; set; }
    public Guid CreatedById { get; set; }
    public bool IsArchived { get; set; }
    public byte[] RowVersion { get; set; } = Array.Empty<byte>();

    public Category Category { get; set; } = null!;
    public User CreatedBy { get; set; } = null!;
    public ICollection<QuestionOption> Options { get; set; } = new List<QuestionOption>();
    public ICollection<ExamQuestion> ExamQuestions { get; set; } = new List<ExamQuestion>();
}

public class QuestionOption
{
    public Guid Id { get; set; }
    public Guid QuestionId { get; set; }
    public string Text { get; set; } = string.Empty;
    public bool IsCorrect { get; set; }
    public int Order { get; set; }

    public Question Question { get; set; } = null!;
}

public class Exam
{
    public Guid Id { get; set; }
    public Guid OwnerId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Instructions { get; set; } = string.Empty;
    public DateTime? StartAtUtc { get; set; }
    public DateTime? EndAtUtc { get; set; }
    public int? DurationMinutes { get; set; }
    public decimal TotalMarks { get; set; }
    public int PassPercentage { get; set; } = 50;
    public MultiSelectScoring MultiSelectScoring { get; set; } = MultiSelectScoring.PartialWithPenalty;
    public int DisputeWindowHours { get; set; } = 48;
    public bool ShuffleQuestions { get; set; }
    public bool ShuffleOptions { get; set; }
    public bool IsPublished { get; set; }
    public DateTime? PublishedAt { get; set; }
    public DateTime? ResultsPublishedAt { get; set; }
    public bool IsDeleted { get; set; }
    public byte[] RowVersion { get; set; } = Array.Empty<byte>();

    public User Owner { get; set; } = null!;
    public ICollection<ExamQuestion> ExamQuestions { get; set; } = new List<ExamQuestion>();
    public ICollection<Enrollment> Enrollments { get; set; } = new List<Enrollment>();
    public ICollection<Attempt> Attempts { get; set; } = new List<Attempt>();
    public ICollection<Announcement> Announcements { get; set; } = new List<Announcement>();
}

public class ExamQuestion
{
    public Guid Id { get; set; }
    public Guid ExamId { get; set; }
    public Guid QuestionId { get; set; }
    public int Order { get; set; }
    public decimal Marks { get; set; }

    public Exam Exam { get; set; } = null!;
    public Question Question { get; set; } = null!;
}

public class Enrollment
{
    public Guid Id { get; set; }
    public Guid ExamId { get; set; }
    public Guid CandidateId { get; set; }
    public DateTime EnrolledAt { get; set; }

    public Exam Exam { get; set; } = null!;
    public User Candidate { get; set; } = null!;
}
