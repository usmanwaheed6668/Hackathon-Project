export const Role = {
  Admin: 'Admin',
  Examiner: 'Examiner',
  Candidate: 'Candidate',
};

export const ExamStatus = {
  Draft: 'Draft',
  Upcoming: 'Upcoming',
  Ongoing: 'Ongoing',
  Completed: 'Completed',
};

export const QuestionType = {
  SingleChoice: 'SingleChoice',
  MultiSelect: 'MultiSelect',
  Written: 'Written',
};

export const QuestionTypeLabels = {
  SingleChoice: 'Single choice',
  MultiSelect: 'Multi-select',
  Written: 'Written',
};

export const Difficulty = {
  Easy: 'Easy',
  Medium: 'Medium',
  Hard: 'Hard',
};

export const ObservedDifficulty = {
  Easy: 'Easy',
  Medium: 'Medium',
  Hard: 'Hard',
};

export const AttemptStatus = {
  InProgress: 'InProgress',
  Submitted: 'Submitted',
  AutoSubmitted: 'AutoSubmitted',
};

export const IncidentType = {
  TabHidden: 'TabHidden',
  FullscreenExit: 'FullscreenExit',
  Offline: 'Offline',
  Reconnected: 'Reconnected',
  PasteBlocked: 'PasteBlocked',
  LateSyncRejected: 'LateSyncRejected',
  DeviceResume: 'DeviceResume',
};

export const IncidentTypeLabels = {
  TabHidden: 'Focus lost',
  FullscreenExit: 'Left fullscreen',
  Offline: 'Network drop',
  Reconnected: 'Reconnected',
  PasteBlocked: 'Paste blocked',
  LateSyncRejected: 'Late sync rejected',
  DeviceResume: 'Device resumed',
};

export const DisputeCategory = {
  GradingError: 'GradingError',
  AmbiguousQuestion: 'AmbiguousQuestion',
  TechnicalIssue: 'TechnicalIssue',
};

export const DisputeCategoryLabels = {
  GradingError: 'Grading Error',
  AmbiguousQuestion: 'Ambiguous Question',
  TechnicalIssue: 'Technical Issue',
};

export const DisputeStatus = {
  Open: 'Open',
  Accepted: 'Accepted',
  Rejected: 'Rejected',
};

export const AdminAuditAction = {
  UserCreated: 'UserCreated',
  UserUpdated: 'UserUpdated',
  RoleChanged: 'RoleChanged',
  UserDeactivated: 'UserDeactivated',
  UserActivated: 'UserActivated',
  PasswordReset: 'PasswordReset',
  UsersExported: 'UsersExported',
  UsersImported: 'UsersImported',
};

export const AdminAuditActionLabels = {
  UserCreated: 'User Created',
  UserUpdated: 'User Updated',
  RoleChanged: 'Role Changed',
  UserDeactivated: 'User Deactivated',
  UserActivated: 'User Activated',
  PasswordReset: 'Password Reset',
  UsersExported: 'Users Exported',
  UsersImported: 'Users Imported',
};

export const MultiSelectScoring = {
  PartialWithPenalty: 'PartialWithPenalty',
  AllOrNothing: 'AllOrNothing',
};

export const MultiSelectScoringLabels = {
  PartialWithPenalty: 'Partial credit with negative penalty',
  AllOrNothing: 'All or nothing',
};

export const DisputeWindowHoursOptions = [24, 36, 48, 72];

export const ExamAuditAction = {
  ExamCreated: 'ExamCreated',
  ExamUpdated: 'ExamUpdated',
  ExamPublished: 'ExamPublished',
  ExamUnpublished: 'ExamUnpublished',
  ExamDeleted: 'ExamDeleted',
  CandidatesEnrolled: 'CandidatesEnrolled',
  CandidateRemoved: 'CandidateRemoved',
  AnnouncementSent: 'AnnouncementSent',
  TimeGranted: 'TimeGranted',
  GradingFinalized: 'GradingFinalized',
  ResultsPublished: 'ResultsPublished',
  ResultsRecalled: 'ResultsRecalled',
  DisputeAccepted: 'DisputeAccepted',
  DisputeRejected: 'DisputeRejected',
  QuestionVoided: 'QuestionVoided',
  QuestionsImported: 'QuestionsImported',
};

export const ParticipantState = {
  NotStarted: 'NotStarted',
  Online: 'Online',
  Offline: 'Offline',
  Submitted: 'Submitted',
  AutoSubmitted: 'AutoSubmitted',
};

export const GradingTab = {
  NeedsGrading: 'NeedsGrading',
  All: 'All',
  Disputed: 'Disputed',
};

export const GradingLayout = {
  SplitScreen: 'SplitScreen',
  StackedDrawer: 'StackedDrawer',
};

export const PreferencesDefaults = {
  theme: 'light',
  fontSize: 'md',
  layout: 'paletteRight',
  highContrast: false,
  gradingLayout: GradingLayout.SplitScreen,
  autoAdvance: true,
  blindGrading: false,
};

export const ThemeOptions = ['light', 'dark'];
export const FontSizeOptions = ['sm', 'md', 'lg', 'xl'];
export const LayoutOptions = ['paletteLeft', 'paletteRight', 'focus'];
