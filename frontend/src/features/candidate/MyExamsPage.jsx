import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  HardDrive,
  Info,
  Play,
  RefreshCw,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { candidateApi } from '../../api/candidateApi';
import { useNetwork } from '../../context/NetworkContext';
import { useApi } from '../../hooks/useApi';
import { useServerClock } from '../../hooks/useServerClock';
import { getTotalQueuedAnswersCount } from '../../hooks/useOfflineQueue';
import { AttemptStatus } from '../../utils/constants';
import { formatCountdown, formatDurationMinutes, formatPKTWindow } from '../../utils/formatters';
import { AppShell } from '../../components/layout/AppShell';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { CardSkeleton } from '../../components/ui/Skeleton';
import { Tabs } from '../../components/ui/Tabs';

function UpcomingCountdown({ startAt, getServerNowMs, onReachZero }) {
  const [secondsLeft, setSecondsLeft] = useState(() =>
    Math.max(0, Math.floor((Date.parse(startAt) - getServerNowMs()) / 1000))
  );

  useEffect(() => {
    let triggered = false;
    const tick = () => {
      const rem = Math.max(0, Math.floor((Date.parse(startAt) - getServerNowMs()) / 1000));
      setSecondsLeft(rem);
      if (rem === 0 && !triggered) {
        triggered = true;
        onReachZero?.();
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [startAt, getServerNowMs, onReachZero]);

  return (
    <Button variant="secondary" disabled className="w-full font-mono text-xs">
      <Clock className="w-4 h-4" strokeWidth={1.5} />
      Opens in {formatCountdown(secondsLeft)}
    </Button>
  );
}

export function MyExamsPage() {
  const navigate = useNavigate();
  const { status: netStatus, lastLatencyMs } = useNetwork();
  const { syncClock, getServerNowMs } = useServerClock();
  const [activeTab, setActiveTab] = useState('available');
  const [queuedCount, setQueuedCount] = useState(() => getTotalQueuedAnswersCount());

  const { data, loading, error, refetch } = useApi(
    async () => {
      const res = await candidateApi.getMyExams();
      syncClock(res.serverNow);
      setQueuedCount(getTotalQueuedAnswersCount());
      return res;
    },
    { immediate: true }
  );

  const available = data?.available || [];
  const upcoming = data?.upcoming || [];
  const completed = data?.completed || [];

  const tabs = [
    { key: 'available', label: 'Available now', count: available.length },
    { key: 'upcoming', label: 'Upcoming', count: upcoming.length },
    { key: 'completed', label: 'Completed', count: completed.length },
  ];

  const currentList =
    activeTab === 'available' ? available : activeTab === 'upcoming' ? upcoming : completed;

  const emptyCopy = {
    available: {
      title: 'No exams available right now',
      description: 'You do not have any open assessments at the moment. Check Upcoming or refresh.',
    },
    upcoming: {
      title: 'No upcoming exams scheduled',
      description: 'Upcoming exams assigned to you will appear here with their opening countdown.',
    },
    completed: {
      title: 'No completed exams yet',
      description: 'Submitted exams and published results will be listed here.',
    },
  }[activeTab];

  return (
    <AppShell breadcrumbs={[{ label: 'My Exams' }]}>
      <div className="space-y-6 pb-12">
        {/* Top Operational Banner */}
        <div className="rounded-xl bg-surface-container-low border border-border-subtle px-5 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-sm text-on-surface">
            <Info className="w-5 h-5 text-primary shrink-0" strokeWidth={1.5} />
            <span>Your timer runs on the server, not your device.</span>
          </div>
          <Button variant="ghost" size="sm" onClick={() => refetch()} disabled={loading}>
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.5} />
            Refresh
          </Button>
        </div>

        {/* Header */}
        <div className="flex items-end justify-between gap-6">
          <div>
            <h1 className="text-[32px] leading-[40px] font-bold text-on-surface tracking-tight">
              My Exams
            </h1>
            <p className="text-sm text-on-surface-variant mt-1">
              View your active, upcoming, and completed assessments.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 8 columns: Tabs & Exam Cards */}
          <div className="lg:col-span-8 space-y-6">
            <Tabs tabs={tabs} activeKey={activeTab} onChange={setActiveTab} />

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <CardSkeleton />
                <CardSkeleton />
              </div>
            ) : error ? (
              <ErrorState
                message={error.message || 'Could not load your exams.'}
                onRetry={refetch}
              />
            ) : currentList.length === 0 ? (
              <EmptyState
                icon={ClipboardList}
                title={emptyCopy.title}
                description={emptyCopy.description}
                actionLabel="Refresh"
                onAction={refetch}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {currentList.map((exam) => {
                  const isResume = exam.attemptStatus === AttemptStatus.InProgress;
                  const isCompleted =
                    exam.attemptStatus === AttemptStatus.Submitted ||
                    exam.attemptStatus === AttemptStatus.AutoSubmitted ||
                    activeTab === 'completed';

                  return (
                    <Card key={exam.examId} className="flex flex-col justify-between gap-5">
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <span className="font-mono text-xs text-on-surface-variant">
                            {exam.questionCount} questions
                          </span>
                          {isResume ? (
                            <Badge variant="review">In Progress</Badge>
                          ) : activeTab === 'available' ? (
                            <Badge variant="answered">Open Now</Badge>
                          ) : activeTab === 'upcoming' ? (
                            <Badge variant="info">Upcoming</Badge>
                          ) : exam.resultsPublished ? (
                            <Badge variant="primary">Results Published</Badge>
                          ) : (
                            <Badge variant="unvisited">Submitted</Badge>
                          )}
                        </div>

                        <h2 className="text-xl font-semibold text-on-surface leading-snug">
                          {exam.title}
                        </h2>
                        <p className="text-sm text-on-surface-variant mt-1">{exam.examinerName}</p>

                        <div className="mt-4 bg-surface-container-low rounded-lg p-3.5 space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-on-surface-variant flex items-center gap-1.5">
                              <CalendarClock className="w-3.5 h-3.5" strokeWidth={1.5} />
                              Window
                            </span>
                            <span className="font-medium text-on-surface text-right">
                              {formatPKTWindow(exam.startAt, exam.endAt)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-on-surface-variant flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5" strokeWidth={1.5} />
                              Duration
                            </span>
                            <span className="font-mono font-medium text-on-surface">
                              {formatDurationMinutes(exam.durationMinutes)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-on-surface-variant flex items-center gap-1.5">
                              <Award className="w-3.5 h-3.5" strokeWidth={1.5} />
                              Total Marks
                            </span>
                            <span className="font-mono font-medium text-on-surface">
                              {exam.totalMarks}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2">
                        {isResume && (
                          <>
                            <Button
                              variant="review"
                              className="w-full"
                              onClick={() => navigate(`/attempt/${exam.attemptId}`)}
                            >
                              <Play className="w-4 h-4" strokeWidth={1.5} />
                              Resume ({formatCountdown(exam.remainingSeconds ?? 0)} left)
                            </Button>
                            <p className="text-xs text-center text-on-surface-variant font-mono">
                              {exam.answeredCount} of {exam.questionCount} answered
                            </p>
                          </>
                        )}

                        {!isResume && activeTab === 'available' && (
                          <Button
                            variant="primary"
                            className="w-full"
                            onClick={() => navigate(`/candidate/exams/${exam.examId}`)}
                          >
                            Start
                            <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                          </Button>
                        )}

                        {activeTab === 'upcoming' && (
                          <UpcomingCountdown
                            startAt={exam.startAt}
                            getServerNowMs={getServerNowMs}
                            onReachZero={refetch}
                          />
                        )}

                        {isCompleted && activeTab === 'completed' && (
                          exam.resultsPublished && exam.attemptId ? (
                            <Button
                              variant="secondary"
                              className="w-full"
                              onClick={() => navigate(`/candidate/results/${exam.attemptId}`)}
                            >
                              View result
                              <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                            </Button>
                          ) : (
                            <Button variant="secondary" disabled className="w-full">
                              Result pending
                            </Button>
                          )
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right 4 columns: Connection and sync card */}
          <div className="lg:col-span-4">
            <Card className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-on-surface">Connection and sync</h2>
                {netStatus === 'offline' ? (
                  <WifiOff className="w-5 h-5 text-danger" strokeWidth={1.5} />
                ) : (
                  <Wifi className="w-5 h-5 text-answered" strokeWidth={1.5} />
                )}
              </div>

              <div className="space-y-3 bg-surface-container-low rounded-lg p-4 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-on-surface-variant">Connection</span>
                  <span
                    className={`font-medium capitalize ${
                      netStatus === 'online'
                        ? 'text-answered'
                        : netStatus === 'unstable'
                        ? 'text-review'
                        : 'text-danger'
                    }`}
                  >
                    {netStatus}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-on-surface-variant">Last latency</span>
                  <span className="font-mono font-medium text-on-surface">
                    {lastLatencyMs !== null ? `${lastLatencyMs} ms` : '—'}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-on-surface-variant flex items-center gap-1.5">
                    <HardDrive className="w-4 h-4" strokeWidth={1.5} />
                    Queued on device
                  </span>
                  <span className="font-mono font-semibold text-on-surface">
                    {queuedCount} {queuedCount === 1 ? 'answer' : 'answers'}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2.5 text-xs text-on-surface-variant pt-1">
                <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5" strokeWidth={1.5} />
                <span>Your timer runs on the server.</span>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
