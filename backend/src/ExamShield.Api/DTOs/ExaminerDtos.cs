using System.ComponentModel.DataAnnotations;
using ExamShield.Core.Enums;

namespace ExamShield.Api.DTOs;

public record ExaminerQuestionOptionInput(
    [Required, MaxLength(500)] string Text,
    bool IsCorrect
);

public record CreateQuestionRequest(
    [Required] QuestionType Type,
    [Required, MaxLength(4000)] string Text,
    [Required] Guid CategoryId,
    [Required] Difficulty Difficulty,
    [Range(0.5, 100)] decimal Marks,
    List<ExaminerQuestionOptionInput>? Options,
    [MaxLength(4000)] string? ModelAnswer
);

public record UpdateQuestionRequest(
    [Required] QuestionType Type,
    [Required, MaxLength(4000)] string Text,
    [Required] Guid CategoryId,
    [Required] Difficulty Difficulty,
    [Range(0.5, 100)] decimal Marks,
    List<ExaminerQuestionOptionInput>? Options,
    [MaxLength(4000)] string? ModelAnswer,
    string? RowVersion
);

public record CreateCategoryRequest(
    [Required, MaxLength(100)] string Name
);

public record CreateExamRequest(
    [Required, MaxLength(200)] string Title
);

public record UpdateExamRequest(
    [Required, MaxLength(200)] string Title,
    [MaxLength(8000)] string? Instructions,
    DateTime? StartAt,
    DateTime? EndAt,
    int? DurationMinutes,
    decimal TotalMarks,
    [Range(0, 100)] int PassPercentage,
    MultiSelectScoring MultiSelectScoring,
    [Range(1, 720)] int DisputeWindowHours,
    bool ShuffleQuestions,
    bool ShuffleOptions,
    string? RowVersion
);

public record ExamQuestionAssignmentInput(
    [Required] Guid QuestionId,
    [Range(0.5, 100)] decimal Marks
);

public record UpdateExamQuestionsRequest(
    List<ExamQuestionAssignmentInput>? Items,
    List<ExamQuestionAssignmentInput>? Questions,
    string? RowVersion
);

public record EnrollCandidatesRequest(
    List<string>? Emails,
    List<Guid>? CandidateIds
);

public record SendAnnouncementRequest(
    [Required, MinLength(1), MaxLength(500)] string Message
);

public record ExtendTimeRequest(
    [Range(1, 180)] int Minutes,
    [Required, MinLength(10), MaxLength(500)] string Reason
);

public record GradeQuestionRequest(
    [Range(0, 100)] decimal AwardedMarks,
    [MaxLength(2000)] string? Feedback
);

public record ResolveDisputeRequest(
    [Required] string Decision, // "Accept" or "Reject"
    decimal? NewMarks,
    [Required, MinLength(10), MaxLength(2000)] string Resolution,
    bool VoidForAll
);
