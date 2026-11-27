import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Clock, Flag, Search } from 'lucide-react';
import { examinerMonitorApi } from '../../../api/examinerMonitorApi';
import { usePolling } from '../../../hooks/usePolling';
import { useServerClock } from '../../../hooks/useServerClock';
import { ExamStatus, ParticipantState } from '../../../utils/constants';
import {
  formatCountdown,
  formatPKTTime,
  formatRelativeTime,
} from '../../../utils/formatters';
import { AppShell } from '../../../components/layout/AppShell';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { Input } from '../../../components/ui/Input';
import { Modal } from '../../../components/ui/Modal';
import { ProgressBar } from '../../../components/ui/ProgressBar';
import { Skeleton } from '../../../components/ui/Skeleton';
import { StatTile } from '../../../components/ui/StatTile';
import { Table } from '../../../components/ui/Table';
import { Tabs } from '../../../components/ui/Tabs';
import { IncidentFeed } from '../../../components/examiner/IncidentFeed';
import { StatusBadge } from '../../../components/examiner/StatusBadge';
import { AnnouncementBox } from './AnnouncementBox';
import { GrantTimeModal } from './GrantTimeModal';

export function LiveMonitorPage() {
  const { examId } = useParams();
  const { syncClock, getServerNowMs } = useServerClock();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [tab, setTab] = useState('All');
  const [search, setSearch] = useState('');
  const [serverTimeDisplay, setServerTimeDisplay] = useState('—');
  const [grantAttemptId, setGrantAttemptId] = useState(null);
  const [flagCandidate, setFlagCandidate] = useState(null);

  const fetchMonitor = useCallback(
    async (signal) => {
      try {
        const res = await examinerMonitorApi.getMonitor(examId, { signal });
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
    [examId, syncClock]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchMonitor(controller.signal);
    return () => controller.abort();
  }, [fetchMonitor]);

  const isOngoing = data?.status === ExamStatus.Ongoing;
  const { pollingError } = usePolling(fetchMonitor, 5000, {
    enabled: isOngoing,
    pauseWhenHidden: true,
  });

  useEffect(() => {
    const id = setInterval(() => {
      setServerTimeDisplay(formatPKTTime(new Date(getServerNowMs()).toISOString()));
    }, 1000);
    return () => clearInterval(id);
  }, [getServerNowMs]);

  const participants = data?.participants || [];
  const filteredParticipants = useMemo(() => {
    const q = search.trim().toLowerCase();
    return participants.filter((p) => {
      if (tab === 'Online' && p.state !== ParticipantState.Online) return false;
      if (tab === 'Offline' && p.state !== ParticipantState.Offline) return false;
      if (
        tab === 'Submitted' &&
        p.state !== ParticipantState.Submitted &&
        p.state !== ParticipantState.AutoSubmitted
      ) {
        return false;
      }
      if (q && !p.fullName.toLowerCase().includes(q) && !p.email.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [participants, tab, search]);

  const nowMs = getServerNowMs();

  const columns = [
    {
      key: 'candidate',
      header: 'Candidate',
      render: (p) => (
        <div>
          <div className="font-medium text-on-surface">{p.fullName}</div>
          <div className="text-xs text-on-surface-variant">{p.email}</div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (p) => {
        if (p.state === ParticipantState.Online) {
          return (
            <Badge variant="answered">
              Online · {formatRelativeTime(p.lastSeenAt, nowMs)}
            </Badge>
          );
        }
        if (p.state === ParticipantState.Offline) {
          return (
            <Badge variant="danger">
              Offline · last seen {formatRelativeTime(p.lastSeenAt, nowMs)}
            </Badge>
          );
        }
        if (
          p.state === ParticipantState.Submitted ||
          p.state === ParticipantState.AutoSubmitted
        ) {
          return (
            <Badge variant="primary">
              <CheckCircle2 className="w-3 h-3" strokeWidth={2} />
              Submitted {p.submittedAt ? formatPKTTime(p.submittedAt) : ''}
            </Badge>
          );
        }
        return <Badge variant="unvisited">Not started</Badge>;
      },
    },
    {
      key: 'progress',
      header: 'Progress',
      render: (p) => (
        <div className="w-32 space-y-1">
          <div className="font-mono text-xs text-on-surface">
            {p.answered} / {p.questionCount}
          </div>
          <ProgressBar value={p.answered} max={Math.max(1, p.questionCount)} />
        </div>
      ),
    },
    {
      key: 'deadline',
      header: 'Time left',
      render: (p) => {
        if (!p.deadline || p.state === ParticipantState.Submitted || p.state === ParticipantState.AutoSubmitted) {
          return <span className="font-mono text-xs text-on-surface-variant">—</span>;
        }
        const remSec = Math.max(0, Math.floor((Date.parse(p.deadline) - nowMs) / 1000));
        return (
          <span
            className={`font-mono text-xs font-semibold ${
              remSec < 300 ? 'text-danger' : 'text-on-surface'
            }`}
          >
            {formatCountdown(remSec)}
          </span>
        );
      },
    },
    {
      key: 'flags',
      header: 'Flags',
      render: (p) =>
        p.flagCount > 0 ? (
          <button
            type="button"
            onClick={() => setFlagCandidate(p)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-review-bg text-review border border-review-border text-xs font-mono font-semibold cursor-pointer"
          >
            <Flag className="w-3 h-3" strokeWidth={1.5} />
            {p.flagCount}
          </button>
        ) : (
          <span className="font-mono text-xs text-on-surface-variant">0</span>
        ),
    },
    {
      key: 'action',
      header: '',
      align: 'right',
      render: (p) =>
        p.attemptId &&
        p.state !== ParticipantState.Submitted &&
        p.state !== ParticipantState.AutoSubmitted &&
        p.maxGrantableMinutes > 0 ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setGrantAttemptId(p.attemptId)}
          >
            <Clock className="w-3.5 h-3.5" strokeWidth={1.5} />
            Grant time
          </Button>
        ) : null,
    },
  ];

  return (
    <AppShell
      breadcrumbs={[
        { label: 'Exams', to: '/examiner/exams' },
        { label: data?.examTitle || 'Exam' },
        { label: 'Live Monitor' },
      ]}
    >
      <div className="space-y-6 pb-12">
        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-80 w-full" />
          </div>
        ) : error ? (
          <ErrorState message={error.message} onRetry={() => fetchMonitor()} />
        ) : data ? (
          <>
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <h1 className="text-2xl font-bold text-on-surface tracking-tight">
                  {data.examTitle}
                </h1>
                <StatusBadge status={data.status} />
                {pollingError && <Badge variant="review">Connection problem, retrying</Badge>}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {data.tiles?.submitted > 0 && (
                  <>
                    <Link to={`/examiner/exams/${examId}/grading`}>
                      <Button size="sm">Grade submitted ({data.tiles.submitted})</Button>
                    </Link>
                    <Link to={`/examiner/exams/${examId}/results`}>
                      <Button size="sm" variant="secondary">Results</Button>
                    </Link>
                  </>
                )}
                <Card padding="px-4 py-2.5" className="flex items-center gap-4 text-xs">
                  <div>
                    <span className="text-on-surface-variant mr-2">Server time</span>
                    <span className="font-mono font-bold text-on-surface">{serverTimeDisplay}</span>
                  </div>
                  <div className="h-4 w-px bg-border-subtle" />
                  <div className="font-mono text-on-surface-variant">
                    Window closes {formatPKTTime(data.endAt)}
                  </div>
                </Card>
              </div>
            </div>

            {data.status === ExamStatus.Upcoming ? (
              <EmptyState
                icon={Clock}
                title="This exam hasn't started"
                description="Live monitoring opens once the scheduled exam window begins."
              />
            ) : data.status === ExamStatus.Completed ? (
              <Card className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-on-surface">
                    This exam has concluded
                  </h2>
                  <p className="text-sm text-on-surface-variant">
                    Proceed to grading or results analytics.
                  </p>
                </div>
                <div className="flex gap-2">
                  <Link to={`/examiner/exams/${examId}/grading`}>
                    <Button>Go to Grading</Button>
                  </Link>
                  <Link to={`/examiner/exams/${examId}/results`}>
                    <Button variant="secondary">View Results</Button>
                  </Link>
                </div>
              </Card>
            ) : (
              <>
                {/* 5 Tiles */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-5 gap-4">
                  <StatTile label="Enrolled" value={data.tiles?.enrolled ?? 0} />
                  <StatTile
                    label="Started"
                    value={data.tiles?.started ?? 0}
                    helper={
                      data.tiles?.enrolled
                        ? `${Math.round((data.tiles.started / data.tiles.enrolled) * 100)}% of enrolled`
                        : '0%'
                    }
                  />
                  <StatTile
                    label="Submitted"
                    value={data.tiles?.submitted ?? 0}
                    helper={
                      data.tiles?.enrolled
                        ? `${Math.round((data.tiles.submitted / data.tiles.enrolled) * 100)}% of enrolled`
                        : '0%'
                    }
                  />
                  <StatTile label="Online" value={data.tiles?.online ?? 0} />
                  <StatTile label="Offline" value={data.tiles?.offline ?? 0} />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Left 8 cols: Participants */}
                  <div className="lg:col-span-8 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <Tabs
                        activeKey={tab}
                        onChange={setTab}
                        tabs={[
                          { key: 'All', label: 'All', count: participants.length },
                          { key: 'Online', label: 'Online', count: data.tiles?.online ?? 0 },
                          { key: 'Offline', label: 'Offline', count: data.tiles?.offline ?? 0 },
                          { key: 'Submitted', label: 'Submitted', count: data.tiles?.submitted ?? 0 },
                        ]}
                      />
                      <div className="w-60">
                        <Input
                          aria-label="Search participants"
                          placeholder="Search candidate..."
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          rightElement={
                            <Search className="w-4 h-4 text-on-surface-variant" strokeWidth={1.5} />
                          }
                        />
                      </div>
                    </div>

                    <Table
                      columns={columns}
                      rows={filteredParticipants}
                      keyField="candidateId"
                      caption="Live exam participants"
                    />

                    <p aria-live="polite" className="text-xs text-on-surface-variant font-mono">
                      Refreshes every 5 seconds
                    </p>
                  </div>

                  {/* Right 4 cols: Announcements & Signals */}
                  <div className="lg:col-span-4 space-y-5">
                    <AnnouncementBox examId={examId} onSent={() => fetchMonitor()} />

                    <Card className="space-y-3">
                      <h2 className="text-sm font-semibold text-on-surface">Sent announcements</h2>
                      {(data.announcements || []).length === 0 ? (
                        <p className="text-xs text-on-surface-variant">
                          No announcements broadcast yet.
                        </p>
                      ) : (
                        <div className="space-y-2.5 max-h-52 overflow-y-auto">
                          {data.announcements.map((ann) => (
                            <div
                              key={ann.id}
                              className="p-3 rounded-lg bg-surface-container-low border border-border-subtle space-y-1 text-xs"
                            >
                              <div className="flex justify-between text-on-surface-variant font-mono">
                                <span>{formatPKTTime(ann.createdAt)}</span>
                                <span>
                                  Received by {ann.receivedCount} of {ann.recipientCount} active candidates
                                </span>
                              </div>
                              <p className="text-on-surface">{ann.message}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </Card>

                    <Card className="space-y-3">
                      <h2 className="text-sm font-semibold text-on-surface">Incident signals</h2>
                      <IncidentFeed incidents={data.incidents || []} />
                    </Card>
                  </div>
                </div>
              </>
            )}
          </>
        ) : null}
      </div>

      <GrantTimeModal
        open={Boolean(grantAttemptId)}
        attemptId={grantAttemptId}
        onClose={() => setGrantAttemptId(null)}
        onGranted={() => fetchMonitor()}
      />

      <Modal
        open={Boolean(flagCandidate)}
        onClose={() => setFlagCandidate(null)}
        title={`Incident signals · ${flagCandidate?.fullName || ''}`}
        maxWidth="max-w-md"
      >
        <IncidentFeed incidents={flagCandidate?.incidents || []} />
      </Modal>
    </AppShell>
  );
}
