import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock, HardDrive, Shield } from 'lucide-react';
import { attemptsApi } from '../../api/attemptsApi';
import { useApi } from '../../hooks/useApi';
import { getQueuedCountForAttempt } from '../../hooks/useOfflineQueue';
import { useAuth } from '../../context/AuthContext';
import { Role } from '../../utils/constants';
import { formatDurationMinutes, formatPKTTime } from '../../utils/formatters';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ErrorState } from '../../components/ui/ErrorState';
import { Skeleton } from '../../components/ui/Skeleton';

export function SubmissionConfirmationPage() {
  const { attemptId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const { data: attempt, loading, error, refetch } = useApi(
    () => attemptsApi.getAttempt(attemptId),
    { immediate: true, deps: [attemptId] }
  );

  const pendingQueue = getQueuedCountForAttempt(attemptId);

  const answeredCount = (attempt?.questions || []).filter((q) => {
    const a = q.answer;
    return (
      (a?.selectedOptionIds && a.selectedOptionIds.length > 0) ||
      (a?.writtenText && a.writtenText.trim().length > 0)
    );
  }).length;
  const totalQuestions = attempt?.questions?.length || 0;

  let utilizedText = '—';
  if (attempt?.startedAt && attempt?.submittedAt) {
    const mins = Math.max(
      1,
      Math.round((Date.parse(attempt.submittedAt) - Date.parse(attempt.startedAt)) / 60000)
    );
    utilizedText = `${formatDurationMinutes(mins)} / ${formatDurationMinutes(attempt.durationMinutes)}`;
  }

  return (
    <div className="min-h-screen bg-surface flex flex-col">
      <header className="h-14 bg-surface-container-lowest border-b border-border-subtle px-8 flex items-center gap-3">
        <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center text-on-primary">
          <Shield className="w-4 h-4" strokeWidth={1.5} />
        </div>
        <span className="text-base font-bold text-on-surface">ExamShield</span>
      </header>

      <main className="flex-1 flex items-center justify-center p-8">
        {loading ? (
          <Card className="max-w-lg w-full space-y-4">
            <Skeleton className="h-12 w-12 rounded-xl mx-auto" />
            <Skeleton className="h-8 w-2/3 mx-auto" />
            <Skeleton className="h-32 w-full" />
          </Card>
        ) : error ? (
          <ErrorState className="max-w-md w-full" message={error.message} onRetry={refetch} />
        ) : attempt ? (
          <Card className="max-w-lg w-full text-center space-y-6" padding="p-8">
            <div className="w-14 h-14 rounded-xl bg-answered-bg text-answered flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" strokeWidth={1.5} />
            </div>

            <div className="space-y-2">
              <h1 className="text-2xl font-bold text-on-surface">Exam Submitted Successfully</h1>
              <p className="font-mono text-sm text-on-surface-variant">
                Submitted at {formatPKTTime(attempt.submittedAt || new Date().toISOString())}
              </p>
              <p className="text-base font-medium text-primary pt-1">{attempt.examTitle}</p>
              <p className="text-sm text-on-surface-variant leading-relaxed pt-1">
                Your responses have been recorded. Results will appear in My Results after the examiner publishes them.
              </p>
            </div>

            <div className="bg-surface-container-low rounded-xl border border-border-subtle p-5 space-y-3 text-sm text-left">
              <div className="flex items-center justify-between">
                <span className="text-on-surface-variant">Completion</span>
                <span className="font-mono font-semibold text-on-surface">
                  {answeredCount} of {totalQuestions} answered
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-on-surface-variant flex items-center gap-1.5">
                  <Clock className="w-4 h-4" strokeWidth={1.5} />
                  Time utilized
                </span>
                <span className="font-mono font-semibold text-on-surface">{utilizedText}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-on-surface-variant flex items-center gap-1.5">
                  <HardDrive className="w-4 h-4" strokeWidth={1.5} />
                  Offline buffer
                </span>
                <span className="font-mono font-semibold text-answered">
                  {pendingQueue} pending
                </span>
              </div>
            </div>

            <Button
              className="w-full h-11"
              onClick={() =>
                navigate(
                  attempt.isSandbox && user?.role === Role.Examiner
                    ? `/examiner/exams/${attempt.examId}/builder/review`
                    : '/candidate'
                )
              }
            >
              {attempt.isSandbox && user?.role === Role.Examiner
                ? 'Back to exam builder'
                : 'Back to My Exams'}
              <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
            </Button>
          </Card>
        ) : null}
      </main>
    </div>
  );
}
