import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Award,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  History,
  Plus,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { examinerDashboardApi } from '../../../api/examinerDashboardApi';
import { useAuth } from '../../../context/AuthContext';
import { usePolling } from '../../../hooks/usePolling';
import { useServerClock } from '../../../hooks/useServerClock';
import { IncidentTypeLabels } from '../../../utils/constants';
import {
  formatCountdown,
  formatPKTDateTime,
  formatRelativeTime,
  getPKTGreeting,
} from '../../../utils/formatters';
import { AppShell } from '../../../components/layout/AppShell';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Drawer } from '../../../components/ui/Drawer';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { ProgressBar } from '../../../components/ui/ProgressBar';
import { Skeleton } from '../../../components/ui/Skeleton';

export function ExaminerDashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { syncClock, getServerNowMs } = useServerClock();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [auditOpen, setAuditOpen] = useState(false);
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditLoading, setAuditLoading] = useState(false);

  const fetchDashboard = useCallback(
    async (signal) => {
      try {
        const res = await examinerDashboardApi.getDashboard({ signal });
        if (signal?.aborted) return;
        setData(res);
        setError(null);
        syncClock(res.serverNow);
      } catch (err) {
        if (signal?.aborted) return;
        if (!data) setError(err);
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [syncClock]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchDashboard(controller.signal);
    return () => controller.abort();
  }, [fetchDashboard]);

  const { pollingError } = usePolling(fetchDashboard, 30000, {
    enabled: true,
    pauseWhenHidden: true,
  });

  const openAuditDrawer = async () => {
    setAuditOpen(true);
    setAuditLoading(true);
    try {
      const res = await examinerDashboardApi.getAllAudit({ page: 1 });
      setAuditLogs(res.items || []);
    } catch {
      setAuditLogs([]);
    } finally {
      setAuditLoading(false);
    }
  };

  const greeting = getPKTGreeting(getServerNowMs());
  const firstName = user?.fullName?.split(' ').slice(0, 2).join(' ') || 'Examiner';

  return (
    <AppShell breadcrumbs={[{ label: 'Examiner', to: '/examiner' }, { label: 'Dashboard' }]}>
      <div className="space-y-6 pb-12">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-[32px] leading-[40px] font-bold text-on-surface tracking-tight">
                {greeting}, {firstName}
              </h1>
              {pollingError && <Badge variant="review">Connection problem, retrying</Badge>}
            </div>
            <p className="text-sm text-on-surface-variant mt-1">
              Here is what needs your attention.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button variant="secondary" onClick={() => navigate('/examiner/import')}>
              <Upload className="w-4 h-4" strokeWidth={1.5} />
              Bulk import
            </Button>
            <Button variant="secondary" onClick={() => navigate('/examiner/question-bank?new=1')}>
              <Plus className="w-4 h-4" strokeWidth={1.5} />
              Add question
            </Button>
            <Button variant="primary" onClick={() => navigate('/examiner/exams/new')}>
              <Plus className="w-4 h-4" strokeWidth={1.5} />
              New exam
            </Button>
          </div>
        </div>

        {loading ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-4 gap-5">
              <Skeleton className="h-44" />
              <Skeleton className="h-44" />
              <Skeleton className="h-44" />
              <Skeleton className="h-44" />
            </div>
            <Skeleton className="h-64" />
          </div>
        ) : error ? (
          <ErrorState
            message={error.message || 'Could not load dashboard.'}
            onRetry={() => fetchDashboard()}
          />
        ) : data ? (
          <>
            {/* Four Action Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-4 gap-5">
              {/* 1. Live Assessment */}
              <Card className="flex flex-col justify-between gap-4">
                {data.live ? (
                  <>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Badge variant="answered">Live assessment</Badge>
                        {data.live.count > 1 && (
                          <Link
                            to="/examiner/exams?status=Ongoing"
                            className="text-xs font-medium text-primary hover:underline"
                          >
                            +{data.live.count - 1} more
                          </Link>
                        )}
                      </div>
                      <h2 className="text-base font-semibold text-on-surface leading-snug">
                        {data.live.title}
                      </h2>
                      <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                        <div>
                          <div className="text-on-surface-variant">Enrolled</div>
                          <div className="font-mono font-bold text-on-surface">
                            {data.live.enrolled}
                          </div>
                        </div>
                        <div>
                          <div className="text-on-surface-variant">Online</div>
                          <div className="font-mono font-bold text-answered">
                            {data.live.online}
                          </div>
                        </div>
                        <div>
                          <div className="text-on-surface-variant">Elapsed</div>
                          <div className="font-mono font-bold text-on-surface">
                            {formatCountdown(data.live.elapsedSeconds)}
                          </div>
                        </div>
                      </div>
                    </div>
                    <Button
                      className="w-full"
                      onClick={() => navigate(`/examiner/exams/${data.live.examId}/monitor`)}
                    >
                      Monitor exam live
                      <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                    </Button>
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center text-center py-6 space-y-2">
                    <Activity className="w-6 h-6 text-on-surface-variant" strokeWidth={1.5} />
                    <div className="text-sm font-medium text-on-surface">No live exam right now</div>
                    <Link
                      to="/examiner/exams"
                      className="text-xs text-primary hover:underline"
                    >
                      View all exams
                    </Link>
                  </div>
                )}
              </Card>

              {/* 2. Upcoming */}
              <Card className="flex flex-col justify-between gap-4">
                {data.upcoming ? (
                  <>
                    <div className="space-y-2">
                      <Badge variant="info">Upcoming</Badge>
                      <h2 className="text-base font-semibold text-on-surface leading-snug">
                        {data.upcoming.title}
                      </h2>
                      <p className="text-xs text-on-surface-variant">
                        {formatPKTDateTime(data.upcoming.startAt)}
                      </p>
                      <div className="font-mono text-xs font-medium text-on-surface">
                        {data.upcoming.enrolled} candidates enrolled
                      </div>
                    </div>
                    <Button
                      variant="secondary"
                      className="w-full"
                      onClick={() =>
                        navigate(`/examiner/exams/${data.upcoming.examId}/builder/review`)
                      }
                    >
                      Review setup
                      <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                    </Button>
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center text-center py-6 space-y-2">
                    <CalendarClock className="w-6 h-6 text-on-surface-variant" strokeWidth={1.5} />
                    <div className="text-sm font-medium text-on-surface">No upcoming exams</div>
                  </div>
                )}
              </Card>

              {/* 3. Written Answer Grading */}
              <Card className="flex flex-col justify-between gap-4">
                {data.grading && data.grading.totalScripts > 0 ? (
                  <>
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <Badge variant={data.grading.pendingScripts > 0 ? 'review' : 'answered'}>
                          Written grading
                        </Badge>
                        <span className="font-mono text-xs font-semibold text-on-surface">
                          {data.grading.pendingScripts} pending
                        </span>
                      </div>
                      <div className="text-xs text-on-surface-variant">
                        {data.grading.gradedScripts} of {data.grading.totalScripts} scripts evaluated
                      </div>
                      <ProgressBar
                        value={data.grading.gradedScripts}
                        max={data.grading.totalScripts}
                      />
                    </div>
                    {data.grading.exams?.length > 0 ? (
                      <Button
                        variant="primary"
                        className="w-full"
                        onClick={() =>
                          navigate(`/examiner/exams/${data.grading.exams[0].examId}/grading`)
                        }
                      >
                        Start grading
                        <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                      </Button>
                    ) : (
                      <Button
                        variant="secondary"
                        className="w-full"
                        onClick={() => navigate('/examiner/exams?status=Completed')}
                      >
                        View graded exams
                      </Button>
                    )}
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center text-center py-6 space-y-2">
                    <ClipboardCheck className="w-6 h-6 text-on-surface-variant" strokeWidth={1.5} />
                    <div className="text-sm font-medium text-on-surface">No scripts waiting</div>
                  </div>
                )}
              </Card>

              {/* 4. Ready to Publish */}
              <Card className="flex flex-col justify-between gap-4">
                {data.readyToPublish && data.readyToPublish.length > 0 ? (
                  <>
                    <div className="space-y-2">
                      <Badge variant="answered">Ready to publish</Badge>
                      <h2 className="text-base font-semibold text-on-surface leading-snug">
                        {data.readyToPublish[0].title}
                      </h2>
                      <p className="text-xs text-on-surface-variant">
                        All {data.readyToPublish[0].gradedCount} scripts graded
                      </p>
                    </div>
                    <Button
                      variant="primary"
                      className="w-full"
                      onClick={() =>
                        navigate(`/examiner/exams/${data.readyToPublish[0].examId}/results`)
                      }
                    >
                      Publish results
                      <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                    </Button>
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center text-center py-6 space-y-2">
                    <Award className="w-6 h-6 text-on-surface-variant" strokeWidth={1.5} />
                    <div className="text-sm font-medium text-on-surface">
                      Nothing ready to publish
                    </div>
                  </div>
                )}
              </Card>
            </div>

            {/* Bottom 12-col Split: Recent Activity + Exam Health */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <Card className="lg:col-span-8 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-on-surface">Recent activity</h2>
                  <button
                    type="button"
                    onClick={openAuditDrawer}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline cursor-pointer"
                  >
                    <History className="w-3.5 h-3.5" strokeWidth={1.5} />
                    View full audit log
                  </button>
                </div>

                {(data.activity || []).length === 0 ? (
                  <EmptyState icon={BookOpen} title="No recent activity" />
                ) : (
                  <div className="divide-y divide-border-subtle">
                    {data.activity.map((act, idx) => (
                      <div key={idx} className="py-3 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <CheckCircle2 className="w-4 h-4 text-primary shrink-0" strokeWidth={1.5} />
                          <span className="text-sm text-on-surface truncate">{act.text}</span>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="font-mono text-xs text-on-surface-variant">
                            {formatRelativeTime(act.at, getServerNowMs())}
                          </span>
                          <Link
                            to={`/examiner/exams/${act.examId}/builder/details`}
                            className="text-xs font-medium text-primary hover:underline"
                          >
                            Open
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card className="lg:col-span-4 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-on-surface">Exam health</h2>
                  <button
                    type="button"
                    onClick={() => fetchDashboard()}
                    aria-label="Refresh dashboard"
                    className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container-low cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                </div>

                <div className="bg-surface-container-low rounded-lg p-3.5 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-on-surface-variant">Candidates online now</span>
                    <span className="font-mono font-bold text-answered">
                      {data.health?.onlineNow || 0} / {data.health?.activeAttempts || 0}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-on-surface-variant">Open disputes</span>
                    <Link
                      to="/examiner/exams/ex-os-mid/results?tab=disputes"
                      className="font-mono font-bold text-review hover:underline"
                    >
                      {data.health?.openDisputes || 0}
                    </Link>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                    Signals, not proof
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(data.health?.incidentSignalsToday || {}).map(([type, count]) => (
                      <Badge key={type} variant={count > 0 ? 'review' : 'unvisited'}>
                        {IncidentTypeLabels[type] || type}: {count}
                      </Badge>
                    ))}
                  </div>
                </div>
              </Card>
            </div>
          </>
        ) : null}
      </div>

      <Drawer
        open={auditOpen}
        onClose={() => setAuditOpen(false)}
        title="Exam Audit Log"
        subtitle="Recent actions across your exams"
        width="w-[460px]"
      >
        {auditLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : auditLogs.length === 0 ? (
          <EmptyState icon={History} title="No audit events" />
        ) : (
          <div className="divide-y divide-border-subtle">
            {auditLogs.map((item) => (
              <div key={item.id} className="py-3 space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <Badge variant="info">{item.action}</Badge>
                  <span className="font-mono text-on-surface-variant">
                    {formatPKTDateTime(item.at)}
                  </span>
                </div>
                <p className="text-sm text-on-surface">{item.details}</p>
              </div>
            ))}
          </div>
        )}
      </Drawer>
    </AppShell>
  );
}
