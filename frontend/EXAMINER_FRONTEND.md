# ExamShield Examiner Frontend

## Routes
- `/examiner` — Examiner dashboard (`ExaminerDashboardPage`): PKT greeting, live assessment, upcoming, written grading progress, ready-to-publish cards, recent activity feed, exam health signals, and audit drawer.
- `/examiner/exams` — Exams list (`ExamsListPage`): summary tiles, status tabs, search, status-driven row actions, and draft creation modal.
- `/examiner/exams/new` — Creates a draft exam and redirects to the builder.
- `/examiner/exams/:examId/builder/details|questions|candidates|review` — 4-step Exam Builder (`ExamBuilderLayout`, `DetailsStep`, `QuestionsStep`, `CandidatesStep`, `ReviewStep`) with `ExamDraftProvider`, unsaved-changes guard, drag-and-drop/keyboard question ordering, balanced-marks validation bar, candidate lookup/enrol, pre-publish checklist, publish/unpublish, and sandbox preview.
- `/examiner/exams/:examId/monitor` — Live Monitor (`LiveMonitorPage`): 5s polling (paused when hidden), server clock, participant status/progress/deadline, flag popover, broadcast announcements, incident signals feed, and `GrantTimeModal` capped by server-verified offline duration.
- `/examiner/exams/:examId/grading` — Grading queue (`GradingQueuePage`): Needs grading / All / Disputed tabs, blind-grading support, and Resume grading.
- `/examiner/exams/:examId/grading/:attemptId` — Script evaluator (`ScriptEvaluatorPage`): SplitScreen or StackedDrawer layout, 0.5-step grade validation, quick-select chips, rubric/model answer panel, PaperNavigator, and auto-advance on finalize.
- `/examiner/exams/:examId/results` — Results & analytics (`ResultsPage`): Summary (5 tiles, stacked passing/failing histogram, std dev), Candidates roster (CSV/PDF export), Question analytics (expandable option distribution), Disputes tab (`DisputeDrawer` with Accept/Reject and AmbiguousQuestion void-for-all), Publish/Recall results.
- `/examiner/question-bank` — Question bank (`ExaminerQuestionBankPage`, `QuestionEditorDrawer` with live candidate preview).
- `/examiner/import` — Bulk import (`ImportPage`) for Questions (CSV/JSON) and Candidates (CSV) with dry-run validation and `error_log.csv`.
- `/examiner/settings` — Examiner preferences (`ExaminerSettingsPage`): theme, script text size, high contrast, grading layout, auto-advance, blind grading.

## API Functions (`src/api/`)
- `examinerDashboardApi`: `getDashboard`, `getAllAudit`
- `examinerQuestionsApi`: `getQuestions`, `getQuestion`, `createQuestion`, `updateQuestion`, `duplicateQuestion`, `archiveQuestion`, `getCategories`, `createCategory`
- `examinerExamsApi`: `getExams`, `createExam`, `getExam`, `updateExam`, `updateExamQuestions`, `getCandidates`, `lookupCandidates`, `enrollCandidates`, `removeCandidate`, `getReview`, `publishExam`, `unpublishExam`, `createSandbox`, `getAudit`
- `examinerMonitorApi`: `getMonitor`, `sendAnnouncement`, `getTimeGrantInfo`, `extendTime`
- `examinerGradingApi`: `getGradingQueue`, `getScript`, `gradeQuestion`, `finalizeScript`
- `examinerResultsApi`: `getSummary`, `getCandidates`, `exportCsv`, `exportPdf`, `publishResults`, `recallResults`, `getQuestionAnalytics`, `getDisputes`, `resolveDispute`
- `examinerImportApi`: `downloadTemplate`, `importQuestions`, `importCandidates`

## Mock Rules (`src/mocks/examinerMockHandlers.js`)
- Examiner isolation: `examiner@examshield.test` sees only their 4 exams (`noor.examiner@examshield.test` has separate exams).
- Enforces `ExamLocked`, `QuestionInUse`, `CategoryExists`, `AttemptStarted`, `ChecksFailed`, `AttemptsExist`, `ExceedsVerifiedOffline`, `WrittenPending`, `ResultsPublished`, `NotFullyGraded`, `DisputesFiled`, `AlreadyPublished`, and `AlreadyResolved`.

## Cross-Module Changes
- `Sidebar.jsx` and `Topbar.jsx` support Examiner navigation and footer (full name + email).
- `/attempt/:attemptId` and `/attempt/:attemptId/submitted` allow `Role.Examiner` for sandbox previews, with `"Back to exam builder"` on confirmation.
- `PreferencesContext` carries `gradingLayout`, `autoAdvance`, `blindGrading`.
- `ExamLobbyPage.jsx` displays `multiSelectScoring` when provided.
