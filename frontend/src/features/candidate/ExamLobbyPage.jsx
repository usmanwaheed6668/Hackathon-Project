import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Clock,
  Eye,
  Flag,
  HardDrive,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { candidateApi } from '../../api/candidateApi';
import { useApi } from '../../hooks/useApi';
import { useServerClock } from '../../hooks/useServerClock';
import { MultiSelectScoringLabels } from '../../utils/constants';
import { formatCountdown, formatDurationMinutes, formatPKTWindow } from '../../utils/formatters';
import { AppShell } from '../../components/layout/AppShell';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Checkbox } from '../../components/ui/Checkbox';
import { ErrorState } from '../../components/ui/ErrorState';
import { Skeleton } from '../../components/ui/Skeleton';

export function ExamLobbyPage() {
  const { examId } = useParams();
  const navigate = useNavigate();
  const { syncClock, getServerNowMs } = useServerClock();

  const [agreed, setAgreed] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState('');
  const [opensInSec, setOpensInSec] = useState(0);

  const { data: exam, loading, error, refetch } = useApi(
    async () => {
      const res = await candidateApi.getExamDetail(examId);
      syncClock(res.serverNow);
      return res;
    },
    { immediate: true, deps: [examId] }
  );

  useEffect(() => {
    if (!exam?.startAt) return;
    const tick = () => {
      const rem = Math.max(0, Math.floor((Date.parse(exam.startAt) - getServerNowMs()) / 1000));
      setOpensInSec(rem);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [exam, getServerNowMs]);

  const handleStart = async () => {
    if (!agreed || starting) return;
    setStarting(true);
    setStartError('');
    try {
      const res = await candidateApi.startExam(examId);
      navigate(`/attempt/${res.attemptId}`);
    } catch (err) {
      const msg = err?.message || 'Unable to start this exam.';
      setStartError(msg);
      toast.error(msg);
    } finally {
      setStarting(false);
    }
  };

  return (
    <AppShell
      breadcrumbs={[
        { label: 'My Exams', to: '/candidate' },
        { label: exam?.title || 'Exam Lobby' },
      ]}
    >
      <div className="space-y-6 pb-12">
        <button
          type="button"
          onClick={() => navigate('/candidate')}
          className="inline-flex items-center gap-1.5 text-sm text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
          Back to My Exams
        </button>

        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 space-y-4">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-64 w-full" />
            </div>
            <div className="lg:col-span-4">
              <Skeleton className="h-80 w-full" />
            </div>
          </div>
        ) : error ? (
          <ErrorState message={error.message} onRetry={refetch} />
        ) : exam ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left 8 cols */}
            <div className="lg:col-span-8 space-y-6">
              <Card>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h1 className="text-2xl font-bold text-on-surface tracking-tight">
                      {exam.title}
                    </h1>
                    <p className="text-sm text-on-surface-variant mt-1">{exam.examinerName}</p>
                  </div>
                  <Badge variant="primary" className="font-mono">
                    <Clock className="w-3.5 h-3.5" strokeWidth={1.5} />
                    {formatDurationMinutes(exam.durationMinutes)}
                  </Badge>
                </div>
              </Card>

              <Card className="space-y-4">
                <h2 className="text-base font-semibold text-on-surface">Candidate Instructions</h2>
                <ol className="space-y-3 list-decimal list-inside text-sm text-on-surface leading-relaxed">
                  {(Array.isArray(exam.instructions)
                    ? exam.instructions
                    : exam.instructions
                      ? String(exam.instructions).split(/\r?\n/).filter(Boolean)
                      : []
                  ).map((inst, idx) => (
                    <li key={idx} className="pl-1">
                      {inst}
                    </li>
                  ))}
                </ol>
              </Card>

              {/* Four Rule Tiles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Card padding="p-4" className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-primary-tint text-primary flex items-center justify-center shrink-0">
                    <Clock className="w-4 h-4" strokeWidth={1.5} />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-on-surface">Server Timer</h3>
                    <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
                      Time is enforced by the server and automatically submits when the deadline expires.
                    </p>
                  </div>
                </Card>

                <Card padding="p-4" className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-answered-bg text-answered flex items-center justify-center shrink-0">
                    <HardDrive className="w-4 h-4" strokeWidth={1.5} />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-on-surface">Auto-save & Offline Queue</h3>
                    <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
                      Answers save automatically and queue locally if your connection drops.
                    </p>
                  </div>
                </Card>

                <Card padding="p-4" className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-info-bg text-info flex items-center justify-center shrink-0">
                    <Eye className="w-4 h-4" strokeWidth={1.5} />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-on-surface">Focus Signals</h3>
                    <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
                      Tab switches or fullscreen exits are logged as a signal for review, not proof of misconduct.
                    </p>
                  </div>
                </Card>

                <Card padding="p-4" className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-review-bg text-review flex items-center justify-center shrink-0">
                    <Flag className="w-4 h-4" strokeWidth={1.5} />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-on-surface">
                      {exam.multiSelectScoring ? 'Multi-select scoring' : 'Mark for Review'}
                    </h3>
                    <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
                      {exam.multiSelectScoring
                        ? MultiSelectScoringLabels[exam.multiSelectScoring] || exam.multiSelectScoring
                        : 'Flag uncertain questions to revisit them quickly from the question navigator.'}
                    </p>
                  </div>
                </Card>
              </div>
            </div>

            {/* Right 4 cols: Metadata & Start */}
            <div className="lg:col-span-4 space-y-4">
              <Card className="space-y-5">
                <h2 className="text-base font-semibold text-on-surface">Exam Summary</h2>

                <div className="space-y-3 bg-surface-container-low rounded-lg p-4 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-on-surface-variant">Duration</span>
                    <span className="font-mono font-medium text-on-surface">
                      {formatDurationMinutes(exam.durationMinutes)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-on-surface-variant">Questions</span>
                    <span className="font-mono font-medium text-on-surface">
                      {exam.questionCount}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-on-surface-variant">Total Marks</span>
                    <span className="font-mono font-medium text-on-surface">
                      {exam.totalMarks}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-on-surface-variant">Pass Mark</span>
                    <span className="font-mono font-medium text-on-surface">
                      {exam.passPercentage}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-on-surface-variant shrink-0">Window</span>
                    <span className="text-xs font-medium text-on-surface text-right">
                      {formatPKTWindow(exam.startAt, exam.endAt)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-on-surface-variant">Status</span>
                    <Badge variant={opensInSec > 0 ? 'info' : 'answered'}>
                      {opensInSec > 0 ? 'Not Yet Open' : 'Open Now'}
                    </Badge>
                  </div>
                </div>

                {opensInSec > 0 ? (
                  <Button variant="secondary" disabled className="w-full font-mono">
                    Opens in {formatCountdown(opensInSec)}
                  </Button>
                ) : (
                  <div className="space-y-4">
                    <Checkbox
                      checked={agreed}
                      onChange={setAgreed}
                      label="I have read the instructions and agree to complete this assessment honestly."
                    />

                    {startError && (
                      <div
                        role="alert"
                        className="rounded-lg bg-danger-bg border border-danger-border p-3 flex items-start gap-2 text-xs text-danger"
                      >
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                        <span>{startError}</span>
                      </div>
                    )}

                    <Button
                      variant="primary"
                      className="w-full h-11"
                      disabled={!agreed}
                      loading={starting}
                      onClick={handleStart}
                    >
                      Start Exam
                      <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                    </Button>
                  </div>
                )}
              </Card>
            </div>
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}
