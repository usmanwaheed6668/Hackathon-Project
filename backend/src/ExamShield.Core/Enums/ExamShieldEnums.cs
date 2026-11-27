namespace ExamShield.Core.Enums;

public enum Role
{
    Admin,
    Examiner,
    Candidate
}

public enum QuestionType
{
    SingleChoice,
    MultiSelect,
    Written
}

public enum Difficulty
{
    Easy,
    Medium,
    Hard
}

public enum ObservedDifficulty
{
    Easy,
    Medium,
    Hard
}

public enum ExamStatus
{
    Draft,
    Upcoming,
    Ongoing,
    Completed
}

public enum AttemptStatus
{
    InProgress,
    Submitted,
    AutoSubmitted
}

public enum IncidentType
{
    TabHidden,
    FullscreenExit,
    Offline,
    Reconnected,
    PasteBlocked,
    LateSyncRejected,
    DeviceResume
}

public enum DisputeCategory
{
    GradingError,
    AmbiguousQuestion,
    TechnicalIssue
}

public enum DisputeStatus
{
    Open,
    Accepted,
    Rejected
}

public enum MultiSelectScoring
{
    PartialWithPenalty,
    AllOrNothing
}

public enum ParticipantState
{
    NotStarted,
    Online,
    Offline,
    Submitted,
    AutoSubmitted
}

public enum GradingTab
{
    NeedsGrading,
    All,
    Disputed
}

public enum GradingLayout
{
    SplitScreen,
    StackedDrawer
}

public enum ScriptQuestionState
{
    Correct,
    NeedsMarking,
    Zero,
    Unattempted,
    Graded
}

public enum EnrollmentCandidateState
{
    Enrolled,
    Started,
    Submitted
}

public enum AdminAuditAction
{
    UserCreated,
    UserUpdated,
    RoleChanged,
    UserDeactivated,
    UserActivated,
    PasswordReset,
    UsersExported,
    UsersImported
}

public enum ExamAuditAction
{
    ExamCreated,
    ExamUpdated,
    ExamPublished,
    ExamUnpublished,
    ExamDeleted,
    CandidatesEnrolled,
    CandidateRemoved,
    AnnouncementSent,
    TimeGranted,
    GradingFinalized,
    ResultsPublished,
    ResultsRecalled,
    DisputeAccepted,
    DisputeRejected,
    QuestionVoided,
    QuestionsImported
}

public enum ThemePreference
{
    light,
    dark
}

public enum FontSizePreference
{
    sm,
    md,
    lg,
    xl
}

public enum LayoutPreference
{
    paletteLeft,
    paletteRight,
    focus
}
