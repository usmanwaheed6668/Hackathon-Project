# ExamShield Admin Frontend

## Routes
- `/admin` — Platform overview (`AdminDashboardPage`): stat tiles, live health/DB/server time strip, recent users, recent exams.
- `/admin/users` — User management (`UsersPage`): URL-synced search/role/active-only/page filters, CSV export, Create user drawer, Edit user drawer (`?user=<id>`), Reset password modal, Deactivate user modal, Activate confirmation.
- `/admin/exams` — Read-only exam oversight (`AdminExamsPage`): summary stat tiles, status tabs with counts, examiner filter, 30s auto-refresh while visible, Exam detail drawer (`?exam=<id>`).
- `/admin/question-bank` — Read-only question bank (`QuestionBankPage`): search, category, difficulty, type filters, Question detail drawer (`?question=<id>`).
- `/admin/audit-log` — Admin audit log (`AuditLogPage`): action and date-range filters.
- `/admin/settings` — Appearance settings (`SettingsPage`, layout card hidden for Admin).
- `/change-password` — Forced or voluntary password update (`ChangePasswordPage`).

## API Functions (`src/api/`)
- `healthApi.getHealth()` -> `GET /health`
- `authApi.changePassword(payload)` -> `POST /auth/change-password`
- `adminDashboardApi.getDashboard()` -> `GET /admin/dashboard`
- `adminUsersApi`: `getUsers`, `getUserDetail`, `createUser`, `updateUser`, `resetPassword`, `deactivateUser`, `activateUser`, `exportUsers`
- `adminExamsApi`: `getExams`, `getSummary`, `getExamDetail`
- `adminQuestionsApi`: `getQuestions`, `getFilters`, `getQuestionDetail`
- `adminAuditApi.getAuditLogs(params)` -> `GET /admin/audit-logs`

## Mock Rules (`src/mocks/`)
When `VITE_USE_MOCKS=true`, all admin endpoints delegate to `mockHandlers.js` (300–600ms delay) and enforce:
- `EmailTaken` (409) on duplicate user email creation
- `CannotModifySelf` (409) when attempting to deactivate or demote the signed-in admin
- `LastAdmin` (409) when attempting to deactivate or demote the last active admin
- `RoleChangeBlocked` (409) when changing role of a user with in-progress attempts or open exams
- `WeakPassword` (400) if password lacks 8+ chars, uppercase, lowercase, digit, and symbol
- `AdminAuditAction` entries recorded on every user mutation and CSV export
