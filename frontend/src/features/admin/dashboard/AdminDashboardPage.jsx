import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Clock,
  Database,
  FileCheck2,
  RefreshCw,
  Server,
  Users,
} from 'lucide-react';
import { adminDashboardApi } from '../../../api/adminDashboardApi';
import { healthApi } from '../../../api/healthApi';
import { useNetwork } from '../../../context/NetworkContext';
import { useServerClock } from '../../../hooks/useServerClock';
import { ExamStatus, Role } from '../../../utils/constants';
import {
  formatPKTDate,
  formatPKTDateTime,
  formatPKTTime,
  formatRelativeTime,
  getInitials,
} from '../../../utils/formatters';
import { AppShell } from '../../../components/layout/AppShell';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { SegmentedBar } from '../../../components/ui/SegmentedBar';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { StatTile } from '../../../components/ui/StatTile';

function roleBadgeVariant(role) {
  if (role === Role.Admin) return 'info';
  if (role === Role.Examiner) return 'primary';
  return 'unvisited';
}

function examStatusVariant(status) {
  if (status === ExamStatus.Ongoing) return 'answered';
  if (status === ExamStatus.Upcoming) return 'info';
  if (status === ExamStatus.Completed) return 'primary';
  return 'unvisited';
}

export function AdminDashboardPage() {
  const { isOnline, lastLatencyMs } = useNetwork();
  const { syncClock, getServerNowMs } = useServerClock();

  const [dashboard, setDashboard] = useState(null);
  const [dashLoading, setDashLoading] = useState(true);
  const [dashError, setDashError] = useState(null);

  const [health, setHealth] = useState(null);
  const [healthLoading, setHealthLoading] = useState(true);

  const [lastRefreshedIso, setLastRefreshedIso] = useState(null);
  const [serverTimeDisplay, setServerTimeDisplay] = useState('—');
  const [examFilter, setExamFilter] = useState('All');

  const fetchAll = useCallback(async (signal) => {
    setDashLoading(true);
    setDashError(null);
    setHealthLoading(true);

    const dashPromise = adminDashboardApi
      .getDashboard({ signal })
      .then((res) => {
        if (signal?.aborted) return;
        setDashboard(res);
        syncClock(res.serverNow);
        setLastRefreshedIso(res.serverNow || new Date().toISOString());
      })
      .catch((err) => {
        if (signal?.aborted) return;
        setDashError(err);
      })
      .finally(() => {
        if (!signal?.aborted) setDashLoading(false);
      });

    const healthPromise = healthApi
      .getHealth({ signal })
      .then((res) => {
        if (signal?.aborted) return;
        setHealth(res);
        syncClock(res.serverNow);
      })
      .catch(() => {
        if (!signal?.aborted) {
          setHealth({ status: 'Degraded', database: 'Down' });
        }
      })
      .finally(() => {
        if (!signal?.aborted) setHealthLoading(false);
      });

    await Promise.all([dashPromise, healthPromise]);
  }, [syncClock]);

  useEffect(() => {
    const controller = new AbortController();
    fetchAll(controller.signal);
    return () => controller.abort();
  }, [fetchAll]);

  useEffect(() => {
    const updateClock = () => {
      const ms = getServerNowMs();
      setServerTimeDisplay(formatPKTTime(new Date(ms).toISOString()));
    };
    updateClock();
    const id = setInterval(updateClock, 1000);
    return () => clearInterval(id);
  }, [getServerNowMs]);

  const recentExams = (dashboard?.recentExams || []).filter((e) =>
    examFilter === 'All' ? true : e.status === examFilter
  );

  return (
    <AppShell breadcrumbs={[{ label: 'Admin', to: '/admin' }, { label: 'Dashboard' }]}>
      <div className="space-y-6 pb-12">
        {/* Header */}
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="text-[32px] leading-[40px] font-bold text-on-surface tracking-tight">
              Platform overview
            </h1>
            <p className="text-sm text-on-surface-variant mt-1">
              Users, exams, attempts and open disputes at a glance.
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() => fetchAll()}
            disabled={dashLoading}
          >
            <RefreshCw className={`w-4 h-4 ${dashLoading ? 'animate-spin' : ''}`} strokeWidth={1.5} />
            Refresh
          </Button>
        </div>

        {/* Status Strip */}
        <Card padding="px-5 py-3" className="flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-primary" strokeWidth={1.5} />
              <span className="font-medium text-on-surface">
                {isOnline ? 'API reachable' : 'API unreachable'}
              </span>
              <span className="font-mono text-on-surface-variant">
                {lastLatencyMs !== null ? `${lastLatencyMs} ms` : '—'}
              </span>
            </div>

            <div className="h-4 w-px bg-border-subtle" />

            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-primary" strokeWidth={1.5} />
              <span className="text-on-surface-variant">Database</span>
              {healthLoading ? (
                <Skeleton className="h-4 w-10" />
              ) : (
                <Badge variant={health?.database === 'Up' ? 'answered' : 'danger'}>
                  {health?.database === 'Up' ? 'OK' : 'Down'}
                </Badge>
              )}
            </div>

            <div className="h-4 w-px bg-border-subtle" />

            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-primary" strokeWidth={1.5} />
              <span className="text-on-surface-variant">Server time</span>
              <span className="font-mono font-semibold text-on-surface">{serverTimeDisplay}</span>
            </div>
          </div>

          <div className="text-on-surface-variant font-mono">
            Last refreshed {lastRefreshedIso ? formatPKTTime(lastRefreshedIso) : '—'}
          </div>
        </Card>

        {/* Four Stat Cards */}
        {dashLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-4 gap-5">
            <Skeleton className="h-36" />
            <Skeleton className="h-36" />
            <Skeleton className="h-36" />
            <Skeleton className="h-36" />
          </div>
        ) : dashError ? (
          <ErrorState
            message={dashError.message || 'Unable to load platform overview.'}
            onRetry={() => fetchAll()}
          />
        ) : dashboard ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-4 gap-5">
              {/* 1. Total users */}
              <StatTile
                label="Total users"
                value={dashboard.totalUsers}
                icon={Users}
                helper={`${dashboard.activeUsers} active`}
              >
                <div className="text-xs text-on-surface-variant font-mono">
                  Admin {dashboard.usersByRole?.Admin || 0} · Examiner{' '}
                  {dashboard.usersByRole?.Examiner || 0} · Candidate{' '}
                  {dashboard.usersByRole?.Candidate || 0}
                </div>
              </StatTile>

              {/* 2. Exams by status */}
              <StatTile
                label="Exams by status"
                value={
                  (dashboard.examsByStatus?.Draft || 0) +
                  (dashboard.examsByStatus?.Upcoming || 0) +
                  (dashboard.examsByStatus?.Ongoing || 0) +
                  (dashboard.examsByStatus?.Completed || 0)
                }
                icon={BookOpen}
                helper={`${dashboard.activeExamWindows} exam ${
                  dashboard.activeExamWindows === 1 ? 'window' : 'windows'
                } open now`}
              >
                <SegmentedBar
                  segments={[
                    { key: 'draft', label: 'Draft', value: dashboard.examsByStatus?.Draft || 0, barClass: 'bg-unanswered' },
                    { key: 'upcoming', label: 'Upcoming', value: dashboard.examsByStatus?.Upcoming || 0, barClass: 'bg-info' },
                    { key: 'ongoing', label: 'Ongoing', value: dashboard.examsByStatus?.Ongoing || 0, barClass: 'bg-answered' },
                    { key: 'completed', label: 'Completed', value: dashboard.examsByStatus?.Completed || 0, barClass: 'bg-inverse-surface' },
                  ]}
                />
              </StatTile>

              {/* 3. Attempts today */}
              <StatTile
                label="Attempts today"
                value={dashboard.attemptsToday?.total || 0}
                icon={Activity}
              >
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="review">
                    {dashboard.attemptsToday?.inProgress || 0} in progress
                  </Badge>
                  <Badge variant="answered">
                    {dashboard.attemptsToday?.submitted || 0} submitted
                  </Badge>
                  <Badge variant="unvisited">
                    {dashboard.attemptsToday?.autoSubmitted || 0} auto-submitted
                  </Badge>
                </div>
              </StatTile>

              {/* 4. Open disputes */}
              <StatTile
                label="Open disputes"
                value={dashboard.openDisputes?.count || 0}
                icon={AlertTriangle}
                badge={
                  dashboard.openDisputes?.count > 0 ? (
                    <Badge variant="review">Action required</Badge>
                  ) : null
                }
                helper={
                  dashboard.openDisputes?.count > 0 && dashboard.openDisputes?.oldest
                    ? `${dashboard.openDisputes.oldest.examTitle} · oldest ${formatRelativeTime(
                        dashboard.openDisputes.oldest.createdAt,
                        getServerNowMs()
                      )}`
                    : 'No open disputes'
                }
              />
            </div>

            {/* Bottom Two Cards */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Recent users */}
              <Card className="lg:col-span-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-on-surface">Recent users</h2>
                  <Link
                    to="/admin/users"
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    View all users
                    <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                  </Link>
                </div>

                {(dashboard.recentUsers || []).length === 0 ? (
                  <EmptyState title="No users yet" />
                ) : (
                  <div className="divide-y divide-border-subtle">
                    {dashboard.recentUsers.map((u) => (
                      <div key={u.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-full bg-surface-container text-on-surface font-mono text-xs font-semibold flex items-center justify-center shrink-0">
                            {getInitials(u.fullName)}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-on-surface truncate">
                              {u.fullName}
                            </div>
                            <div className="text-xs text-on-surface-variant truncate">{u.email}</div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <Badge variant={roleBadgeVariant(u.role)}>{u.role}</Badge>
                          <span className="font-mono text-xs text-on-surface-variant">
                            {formatPKTDate(u.createdAt)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              {/* Recent exams */}
              <Card className="lg:col-span-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-base font-semibold text-on-surface">Recent exams</h2>
                  <div className="flex items-center gap-3">
                    <Select
                      aria-label="Filter recent exams by status"
                      value={examFilter}
                      onChange={(e) => setExamFilter(e.target.value)}
                      selectClassName="py-1 text-xs"
                      options={[
                        { value: 'All', label: 'All statuses' },
                        { value: ExamStatus.Ongoing, label: 'Ongoing' },
                        { value: ExamStatus.Upcoming, label: 'Upcoming' },
                        { value: ExamStatus.Completed, label: 'Completed' },
                        { value: ExamStatus.Draft, label: 'Draft' },
                      ]}
                    />
                    <Link
                      to="/admin/exams"
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline whitespace-nowrap"
                    >
                      View all exams
                      <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                    </Link>
                  </div>
                </div>

                {recentExams.length === 0 ? (
                  <EmptyState
                    icon={FileCheck2}
                    title="No exams match this status"
                    actionLabel="Show all"
                    onAction={() => setExamFilter('All')}
                  />
                ) : (
                  <div className="divide-y divide-border-subtle">
                    {recentExams.map((exam) => (
                      <div
                        key={exam.examId}
                        className="py-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-on-surface truncate">
                            {exam.title}
                          </div>
                          <div className="text-xs text-on-surface-variant truncate">
                            {exam.examinerName}
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <Badge variant={examStatusVariant(exam.status)}>{exam.status}</Badge>
                          <span className="font-mono text-xs text-on-surface-variant">
                            {formatPKTDateTime(exam.startAt)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
