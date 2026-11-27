import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext';
import { NetworkProvider } from './context/NetworkContext';
import { PreferencesProvider } from './context/PreferencesContext';
import { Role } from './utils/constants';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { RoleRoute } from './components/layout/RoleRoute';
import { ChangePasswordPage } from './features/auth/ChangePasswordPage';
import { LoginPage } from './features/auth/LoginPage';
import { UnauthorizedPage } from './features/auth/UnauthorizedPage';
import { MyExamsPage } from './features/candidate/MyExamsPage';
import { ExamLobbyPage } from './features/candidate/ExamLobbyPage';
import { ExamWorkspacePage } from './features/workspace/ExamWorkspacePage';
import { SubmissionConfirmationPage } from './features/workspace/SubmissionConfirmationPage';
import { MyResultsPage } from './features/results/MyResultsPage';
import { ResultDetailPage } from './features/results/ResultDetailPage';
import { VerifyReportPage } from './features/verify/VerifyReportPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { AdminDashboardPage } from './features/admin/dashboard/AdminDashboardPage';
import { UsersPage } from './features/admin/users/UsersPage';
import { AdminExamsPage } from './features/admin/exams/AdminExamsPage';
import { QuestionBankPage as AdminQuestionBankPage } from './features/admin/questions/QuestionBankPage';
import { AuditLogPage } from './features/admin/audit/AuditLogPage';
import { ExaminerDashboardPage } from './features/examiner/dashboard/ExaminerDashboardPage';
import { ExamsListPage } from './features/examiner/exams/ExamsListPage';
import { NewExamPage } from './features/examiner/exams/NewExamPage';
import { ExamBuilderLayout } from './features/examiner/exams/builder/ExamBuilderLayout';
import { DetailsStep } from './features/examiner/exams/builder/DetailsStep';
import { QuestionsStep } from './features/examiner/exams/builder/QuestionsStep';
import { CandidatesStep } from './features/examiner/exams/builder/CandidatesStep';
import { ReviewStep } from './features/examiner/exams/builder/ReviewStep';
import { LiveMonitorPage } from './features/examiner/monitor/LiveMonitorPage';
import { GradingQueuePage } from './features/examiner/grading/GradingQueuePage';
import { ScriptEvaluatorPage } from './features/examiner/grading/ScriptEvaluatorPage';
import { ResultsPage } from './features/examiner/results/ResultsPage';
import { ExaminerQuestionBankPage } from './features/examiner/questions/QuestionBankPage';
import { ImportPage } from './features/examiner/import/ImportPage';
import { ExaminerSettingsPage } from './features/examiner/settings/ExaminerSettingsPage';

export default function App() {
  return (
    <BrowserRouter>
      <NetworkProvider>
        <AuthProvider>
          <PreferencesProvider>
            <Routes>
              <Route path="/" element={<Navigate to="/login" replace />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/verify" element={<VerifyReportPage />} />
              <Route path="/verify/:code" element={<VerifyReportPage />} />
              <Route path="/unauthorized" element={<UnauthorizedPage mode="unauthorized" />} />

              <Route
                path="/change-password"
                element={
                  <ProtectedRoute>
                    <ChangePasswordPage />
                  </ProtectedRoute>
                }
              />

              {/* Candidate Routes */}
              <Route
                path="/candidate"
                element={
                  <RoleRoute allowedRoles={[Role.Candidate]}>
                    <MyExamsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/candidate/exams/:examId"
                element={
                  <RoleRoute allowedRoles={[Role.Candidate]}>
                    <ExamLobbyPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/candidate/results"
                element={
                  <RoleRoute allowedRoles={[Role.Candidate]}>
                    <MyResultsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/candidate/results/:attemptId"
                element={
                  <RoleRoute allowedRoles={[Role.Candidate]}>
                    <ResultDetailPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/candidate/settings"
                element={
                  <RoleRoute allowedRoles={[Role.Candidate]}>
                    <SettingsPage />
                  </RoleRoute>
                }
              />

              {/* Workspace Routes (Candidate + Examiner Sandbox Preview) */}
              <Route
                path="/attempt/:attemptId"
                element={
                  <RoleRoute allowedRoles={[Role.Candidate, Role.Examiner]}>
                    <ExamWorkspacePage />
                  </RoleRoute>
                }
              />
              <Route
                path="/attempt/:attemptId/submitted"
                element={
                  <RoleRoute allowedRoles={[Role.Candidate, Role.Examiner]}>
                    <SubmissionConfirmationPage />
                  </RoleRoute>
                }
              />

              {/* Admin Routes */}
              <Route
                path="/admin"
                element={
                  <RoleRoute allowedRoles={[Role.Admin]}>
                    <AdminDashboardPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/admin/users"
                element={
                  <RoleRoute allowedRoles={[Role.Admin]}>
                    <UsersPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/admin/exams"
                element={
                  <RoleRoute allowedRoles={[Role.Admin]}>
                    <AdminExamsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/admin/question-bank"
                element={
                  <RoleRoute allowedRoles={[Role.Admin]}>
                    <AdminQuestionBankPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/admin/audit-log"
                element={
                  <RoleRoute allowedRoles={[Role.Admin]}>
                    <AuditLogPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/admin/settings"
                element={
                  <RoleRoute allowedRoles={[Role.Admin]}>
                    <SettingsPage />
                  </RoleRoute>
                }
              />

              {/* Examiner Routes */}
              <Route
                path="/examiner"
                element={
                  <RoleRoute allowedRoles={[Role.Examiner]}>
                    <ExaminerDashboardPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/examiner/exams"
                element={
                  <RoleRoute allowedRoles={[Role.Examiner]}>
                    <ExamsListPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/examiner/exams/new"
                element={
                  <RoleRoute allowedRoles={[Role.Examiner]}>
                    <NewExamPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/examiner/exams/:examId/builder/details"
                element={
                  <RoleRoute allowedRoles={[Role.Examiner]}>
                    <ExamBuilderLayout currentStep="details" />
                  </RoleRoute>
                }
              >
                <Route index element={<DetailsStep />} />
              </Route>
              <Route
                path="/examiner/exams/:examId/builder/questions"
                element={
                  <RoleRoute allowedRoles={[Role.Examiner]}>
                    <ExamBuilderLayout currentStep="questions" />
                  </RoleRoute>
                }
              >
                <Route index element={<QuestionsStep />} />
              </Route>
              <Route
                path="/examiner/exams/:examId/builder/candidates"
                element={
                  <RoleRoute allowedRoles={[Role.Examiner]}>
                    <ExamBuilderLayout currentStep="candidates" />
                  </RoleRoute>
                }
              >
                <Route index element={<CandidatesStep />} />
              </Route>
              <Route
                path="/examiner/exams/:examId/builder/review"
                element={
                  <RoleRoute allowedRoles={[Role.Examiner]}>
                    <ExamBuilderLayout currentStep="review" />
                  </RoleRoute>
                }
              >
                <Route index element={<ReviewStep />} />
              </Route>
              <Route
                path="/examiner/exams/:examId/monitor"
                element={
                  <RoleRoute allowedRoles={[Role.Examiner]}>
                    <LiveMonitorPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/examiner/exams/:examId/grading"
                element={
                  <RoleRoute allowedRoles={[Role.Examiner]}>
                    <GradingQueuePage />
                  </RoleRoute>
                }
              />
              <Route
                path="/examiner/exams/:examId/grading/:attemptId"
                element={
                  <RoleRoute allowedRoles={[Role.Examiner]}>
                    <ScriptEvaluatorPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/examiner/exams/:examId/results"
                element={
                  <RoleRoute allowedRoles={[Role.Examiner]}>
                    <ResultsPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/examiner/question-bank"
                element={
                  <RoleRoute allowedRoles={[Role.Examiner]}>
                    <ExaminerQuestionBankPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/examiner/import"
                element={
                  <RoleRoute allowedRoles={[Role.Examiner]}>
                    <ImportPage />
                  </RoleRoute>
                }
              />
              <Route
                path="/examiner/settings"
                element={
                  <RoleRoute allowedRoles={[Role.Examiner]}>
                    <ExaminerSettingsPage />
                  </RoleRoute>
                }
              />

              <Route path="*" element={<UnauthorizedPage mode="notfound" />} />
            </Routes>

            <Toaster
              position="bottom-right"
              toastOptions={{
                duration: 3000,
                style: {
                  background: 'var(--surface-container-lowest)',
                  color: 'var(--on-surface)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '8px',
                  fontSize: '13px',
                },
              }}
            />
          </PreferencesProvider>
        </AuthProvider>
      </NetworkProvider>
    </BrowserRouter>
  );
}
