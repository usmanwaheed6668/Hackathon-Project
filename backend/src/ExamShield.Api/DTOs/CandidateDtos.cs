using System.ComponentModel.DataAnnotations;
using ExamShield.Core.Enums;

namespace ExamShield.Api.DTOs;

public record SaveAnswerRequest(
    List<Guid>? SelectedOptionIds,
    [MaxLength(20000)] string? WrittenText,
    bool IsMarkedForReview,
    long ClientSeq
);

public record SyncAnswerItem(
    [Required] Guid AttemptQuestionId,
    List<Guid>? SelectedOptionIds,
    [MaxLength(20000)] string? WrittenText,
    bool IsMarkedForReview,
    long ClientSeq
);

public record SyncIncidentItem(
    [Required] IncidentType Type,
    [MaxLength(500)] string? Details,
    DateTime? At
);

public record SyncAttemptRequest(
    List<SyncAnswerItem>? Answers,
    List<SyncIncidentItem>? Incidents
);

public record PostIncidentRequest(
    [Required] IncidentType Type,
    [MaxLength(500)] string? Details,
    DateTime? At
);

public record SaveScratchpadRequest(
    [MaxLength(20000)] string Content
);

public record CreateDisputeRequest(
    [Required] Guid AttemptQuestionId,
    [Required] DisputeCategory Category,
    [Required, MinLength(10), MaxLength(1000)] string Reason
);
