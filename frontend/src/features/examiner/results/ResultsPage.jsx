import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ChevronDown,
  ChevronRight,
  Download,
  FileDown,
  RotateCcw,
  Search,
  Send,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { examinerResultsApi } from '../../../api/examinerResultsApi';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import { usePagination } from '../../../hooks/usePagination';
import { DisputeCategoryLabels, DisputeStatus } from '../../../utils/constants';
import { formatMarks, formatPercent, formatPKTDateTime } from '../../../utils/formatters';
import { AppShell } from '../../../components/layout/AppShell';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { ChipFilter } from '../../../components/ui/ChipFilter';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { DiffPill } from '../../../components/ui/DiffPill';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { Histogram } from '../../../components/ui/Histogram';
import { Input } from '../../../components/ui/Input';
import { Pagination } from '../../../components/ui/Pagination';
import { SafeInlineCode } from '../../../components/ui/SafeInlineCode';
import { Skeleton } from '../../../components/ui/Skeleton';
import { StatTile } from '../../../components/ui/StatTile';
import { Table } from '../../../components/ui/Table';
import { Tabs } from '../../../components/ui/Tabs';
import { Tooltip } from '../../../components/ui/Tooltip';
import { DisputeDrawer } from './DisputeDrawer';

const PAGE_SIZE = 10;

export function ResultsPage() {
  const { examId } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const tab = searchParams.get('tab') || 'summary';
  const disputeParam = searchParams.get('dispute') || null;

  const [summary, setSummary] = useState(null);
  const [candidates, setCandidates] = useState({ items: [], total: 0 });
  const [analytics, setAnalytics] = useState([]);
  const [disputes, setDisputes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [candSearch, setCandSearch] = useState('');
  const [candFilter, setCandFilter] = useState('All');
  const [candPage, setCandPage] = useState(1);
  const debouncedCandSearch = useDebouncedValue(candSearch, 350);

  const [expandedQ, setExpandedQ] = useState(new Set());
  const [publishOpen, setPublishOpen] = useState(false);
  const [recallOpen, setRecallOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const updateParams = useCallback(
    (updates) => {
      const next = new URLSearchParams(searchParams);
      for (const [k, v] of Object.entries(updates)) {
        if (v === '' || v === null || v === undefined) next.delete(k);
        else next.set(k, String(v));
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const loadAll = useCallback(
    async (signal) => {
      setLoading(true);
      setError(null);
      try {
        const [sumRes, candRes, anaRes, dispRes] = await Promise.all([
          examinerResultsApi.getSummary(examId, { signal }),
          examinerResultsApi.getCandidates(
            examId,
            { search: debouncedCandSearch, filter: candFilter, page: candPage, pageSize: PAGE_SIZE },
            { signal }
          ),
          examinerResultsApi.getQuestionAnalytics(examId, { signal }),
          examinerResultsApi.getDisputes(examId, {}, { signal }),
        ]);
        if (signal?.aborted) return;
        setSummary(sumRes);
        setCandidates(candRes);
        setAnalytics(anaRes || []);
        setDisputes(dispRes || []);
      } catch (err) {
        if (!signal?.aborted) setError(err);
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [examId, debouncedCandSearch, candFilter, candPage]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadAll(controller.signal);
    return () => controller.abort();
  }, [loadAll]);

  const pagination = usePagination({
    total: candidates.total,
    page: candPage,
    pageSize: PAGE_SIZE,
  });

  const downloadBlob = ({ blob, filename }) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handlePublish = async () => {
    if (actionLoading) return;
    setActionLoading(true);
    try {
      await examinerResultsApi.publishResults(examId);
      toast.success('Results published to candidates');
      setPublishOpen(false);
      loadAll();
    } catch (err) {
      toast.error(err?.message || 'Cannot publish results');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRecall = async () => {
    if (actionLoading) return;
    setActionLoading(true);
    try {
      await examinerResultsApi.recallResults(examId);
      toast.success('Results recalled');
      setRecallOpen(false);
      loadAll();
    } catch (err) {
      toast.error(err?.message || 'Cannot recall results');
    } finally {
      setActionLoading(false);
    }
  };

  const activeDisputesCount = disputes.filter((d) => d.status === DisputeStatus.Open).length;
  const selectedDispute = disputes.find((d) => d.id === disputeParam) || null;

  const candidateColumns = [
    {
      key: 'rank',
      header: 'Rank',
      render: (r) => <span className="font-mono text-xs font-bold">#{r.rank}</span>,
    },
    {
      key: 'fullName',
      header: 'Candidate',
      render: (r) => (
        <div>
          <div className="font-medium text-on-surface">{r.fullName}</div>
          <div className="text-xs text-on-surface-variant">{r.email}</div>
        </div>
      ),
    },
    {
      key: 'score',
      header: 'Score',
      render: (r) => (
        <span className="font-mono text-xs font-semibold text-on-surface">
          {formatMarks(r.score)} / {formatMarks(r.totalMarks)}
        </span>
      ),
    },
    {
      key: 'percentile',
      header: 'Percentile',
      render: (r) => <span className="font-mono text-xs">{r.percentile}th</span>,
    },
    {
      key: 'passed',
      header: 'Outcome',
      render: (r) => (
        <Badge variant={r.passed ? 'answered' : 'danger'}>
          {r.passed ? 'Passed' : 'Failed'}
        </Badge>
      ),
    },
    {
      key: 'flagCount',
      header: 'Flags',
      render: (r) => (
        <Badge variant={r.flagCount > 0 ? 'review' : 'unvisited'}>{r.flagCount}</Badge>
      ),
    },
    {
      key: 'action',
      header: '',
      align: 'right',
      render: (r) => (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => navigate(`/examiner/exams/${examId}/grading/${r.attemptId}`)}
        >
          View script
        </Button>
      ),
    },
  ];

  const disputeColumns = [
    {
      key: 'candidateName',
      header: 'Candidate',
      render: (d) => <span className="font-medium text-on-surface">{d.candidateName}</span>,
    },
    {
      key: 'questionOrder',
      header: 'Question',
      render: (d) => <span className="font-mono text-xs font-semibold">Q{d.questionOrder}</span>,
    },
    {
      key: 'category',
      header: 'Category',
      render: (d) => (
        <Badge variant="unvisited">{DisputeCategoryLabels[d.category] || d.category}</Badge>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (d) => (
        <Badge
          variant={
            d.status === DisputeStatus.Accepted
              ? 'answered'
              : d.status === DisputeStatus.Rejected
              ? 'danger'
              : 'review'
          }
        >
          {d.status}
        </Badge>
      ),
    },
    {
      key: 'createdAt',
      header: 'Filed',
      render: (d) => (
        <span className="font-mono text-xs text-on-surface-variant">
          {formatPKTDateTime(d.createdAt)}
        </span>
      ),
    },
  ];

  return (
    <AppShell
      breadcrumbs={[
        { label: 'Exams', to: '/examiner/exams' },
        { label: summary?.title || 'Exam' },
        { label: 'Results' },
      ]}
    >
      <div className="space-y-6 pb-12">
        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        ) : error ? (
          <ErrorState message={error.message} onRetry={() => loadAll()} />
        ) : summary ? (
          <>
            {/* Header */}
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-3">
                  <h1 className="text-2xl font-bold text-on-surface tracking-tight">
                    {summary.title}
                  </h1>
                  <Badge
                    variant={
                      summary.resultsPublished
                        ? 'answered'
                        : summary.publishBlockReason
                        ? 'review'
                        : 'primary'
                    }
                  >
                    {summary.resultsPublished
                      ? 'Results published'
                      : summary.publishBlockReason
                      ? 'Grading in progress'
                      : 'Evaluation complete · Ready to publish'}
                  </Badge>
                </div>
                <p className="text-xs text-on-surface-variant">
                  Concluded {formatPKTDateTime(summary.concludedAt)}
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                <Button
                  variant="secondary"
                  onClick={async () => {
                    const res = await examinerResultsApi.exportPdf(examId);
                    downloadBlob(res);
                  }}
                >
                  <FileDown className="w-4 h-4" strokeWidth={1.5} />
                  Download exam PDF
                </Button>

                {summary.canRecall && (
                  <Button variant="secondary" onClick={() => setRecallOpen(true)}>
                    <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
                    Recall results
                  </Button>
                )}

                {!summary.resultsPublished && (
                  <Tooltip text={summary.publishBlockReason || ''}>
                    <Button
                      disabled={!summary.canPublish}
                      onClick={() => setPublishOpen(true)}
                    >
                      <Send className="w-4 h-4" strokeWidth={1.5} />
                      Publish results to candidates
                    </Button>
                  </Tooltip>
                )}
              </div>
            </div>

            <Tabs
              activeKey={tab}
              onChange={(val) => updateParams({ tab: val })}
              tabs={[
                { key: 'summary', label: 'Summary' },
                { key: 'candidates', label: 'Candidates', count: candidates.total },
                { key: 'analytics', label: 'Question analytics' },
                { key: 'disputes', label: 'Disputes', count: activeDisputesCount },
              ]}
            />

            {tab === 'summary' && (
              <div className="space-y-6">
                {/* 5 Tiles */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-5 gap-4">
                  <StatTile
                    label="Attempts"
                    value={`${summary.tiles.attempts} / ${summary.tiles.enrolled}`}
                    helper={
                      summary.tiles.enrolled
                        ? `${Math.round((summary.tiles.attempts / summary.tiles.enrolled) * 100)}% submission rate`
                        : '0%'
                    }
                  />
                  <StatTile
                    label="Class average"
                    value={formatPercent(summary.tiles.averagePercent)}
                    helper={`${formatMarks(summary.tiles.averageMarks)} / ${formatMarks(summary.tiles.totalMarks)} · Median ${formatPercent(summary.tiles.medianPercent)}`}
                  />
                  <StatTile
                    label="Highest"
                    value={
                      summary.tiles.highest
                        ? formatPercent(summary.tiles.highest.percent)
                        : '—'
                    }
                    helper={summary.tiles.highest?.label || ''}
                  />
                  <StatTile
                    label="Lowest"
                    value={
                      summary.tiles.lowest ? formatPercent(summary.tiles.lowest.percent) : '—'
                    }
                    helper={summary.tiles.lowest?.label || ''}
                  />
                  <StatTile
                    label="Pass rate"
                    value={formatPercent(summary.tiles.passRate)}
                    helper={`${summary.tiles.passCount} pass · ${summary.tiles.failCount} fail (≥${summary.tiles.passPercentage}%)`}
                  />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <Card className="lg:col-span-7 space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-semibold text-on-surface">
                        Score Distribution
                      </h2>
                      <span className="font-mono text-xs text-on-surface-variant">
                        Standard deviation {summary.stdDevMarks} marks
                      </span>
                    </div>
                    <Histogram
                      bands={summary.histogram}
                      passPercentage={summary.tiles.passPercentage}
                    />
                  </Card>

                  <Card className="lg:col-span-5 space-y-4">
                    <h2 className="text-base font-semibold text-on-surface">Grading status</h2>
                    <div className="bg-surface-container-low rounded-lg p-4 space-y-2.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-on-surface-variant">Objective auto-graded</span>
                        <span className="font-mono font-semibold text-on-surface">
                          {summary.grading.objectiveAutoGraded}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-on-surface-variant">Written graded</span>
                        <span className="font-mono font-semibold text-on-surface">
                          {summary.grading.writtenGraded} / {summary.grading.writtenTotal}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-on-surface-variant">Incident signals</span>
                        <span className="font-mono text-on-surface">
                          {summary.signals.total} across {summary.signals.attemptsWithSignals} attempts
                        </span>
                      </div>
                      <div className="text-[11px] text-on-surface-variant">
                        Signals, not proof
                      </div>
                      <div className="flex justify-between pt-1 border-t border-border-subtle">
                        <span className="text-on-surface-variant">Open disputes</span>
                        <button
                          type="button"
                          onClick={() => updateParams({ tab: 'disputes' })}
                          className="font-mono font-semibold text-primary hover:underline cursor-pointer"
                        >
                          {summary.openDisputes}
                        </button>
                      </div>
                    </div>
                  </Card>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold text-on-surface">Ranked Roster</h2>
                    <button
                      type="button"
                      onClick={() => updateParams({ tab: 'candidates' })}
                      className="text-xs font-medium text-primary hover:underline cursor-pointer"
                    >
                      View all
                    </button>
                  </div>
                  <Table
                    columns={candidateColumns}
                    rows={(candidates.items || []).slice(0, 6)}
                    keyField="attemptId"
                    caption="Top candidates roster"
                  />
                </div>
              </div>
            )}

            {tab === 'candidates' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-64">
                      <Input
                        placeholder="Search candidate..."
                        value={candSearch}
                        onChange={(e) => {
                          setCandSearch(e.target.value);
                          setCandPage(1);
                        }}
                        rightElement={
                          <Search className="w-4 h-4 text-on-surface-variant" strokeWidth={1.5} />
                        }
                      />
                    </div>
                    <ChipFilter
                      value={candFilter}
                      onChange={(val) => {
                        setCandFilter(val);
                        setCandPage(1);
                      }}
                      options={[
                        { value: 'All', label: 'All' },
                        { value: 'Passed', label: 'Passed' },
                        { value: 'Failed', label: 'Failed' },
                        { value: 'Flagged', label: 'Flagged' },
                      ]}
                    />
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      const res = await examinerResultsApi.exportCsv(examId);
                      downloadBlob(res);
                    }}
                  >
                    <Download className="w-4 h-4" strokeWidth={1.5} />
                    Export CSV
                  </Button>
                </div>

                <Table
                  columns={candidateColumns}
                  rows={candidates.items || []}
                  keyField="attemptId"
                  caption="Candidate results roster"
                />

                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-on-surface-variant">
                    Showing {pagination.startItem}–{pagination.endItem} of {candidates.total}
                  </span>
                  <Pagination
                    currentPage={pagination.currentPage}
                    totalPages={pagination.totalPages}
                    onPageChange={setCandPage}
                  />
                </div>
              </div>
            )}

            {tab === 'analytics' && (
              <div className="space-y-4">
                <p className="text-xs text-on-surface-variant">
                  Based on submitted attempts only (sandbox excluded).
                </p>
                <div className="space-y-3">
                  {analytics.map((q) => {
                    const isExpanded = expandedQ.has(q.order);
                    return (
                      <Card key={q.order} padding="p-4" className="space-y-3">
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex items-center gap-3 min-w-0">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedQ((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(q.order)) next.delete(q.order);
                                  else next.add(q.order);
                                  return next;
                                })
                              }
                              aria-label={`Toggle option breakdown for Q${q.order}`}
                              className="p-1 rounded hover:bg-surface-container-low cursor-pointer"
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-4 h-4" strokeWidth={1.5} />
                              ) : (
                                <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
                              )}
                            </button>
                            <span className="font-mono text-xs font-bold text-primary">
                              Q{q.order}
                            </span>
                            <p className="text-sm text-on-surface line-clamp-1">
                              <SafeInlineCode text={q.text} />
                            </p>
                          </div>

                          <div className="flex items-center gap-4 shrink-0 text-xs">
                            <span className="font-mono text-on-surface-variant">
                              Attempted: {q.attempted} · Skipped: {q.skipped}
                            </span>
                            <span className="font-mono font-semibold text-on-surface">
                              Avg {formatMarks(q.averageMarks)} / {formatMarks(q.marks)} (
                              {formatPercent(q.correctPercent)})
                            </span>
                            <DiffPill difficulty={q.observedDifficulty} />
                          </div>
                        </div>

                        {isExpanded && q.options?.length > 0 && (
                          <div className="pl-9 space-y-2 pt-2 border-t border-border-subtle">
                            {q.options.map((opt, idx) => (
                              <div key={idx} className="space-y-1 text-xs">
                                <div className="flex justify-between">
                                  <span
                                    className={
                                      opt.isCorrect ? 'text-answered font-semibold' : 'text-on-surface'
                                    }
                                  >
                                    {opt.text} {opt.isCorrect && '(Correct)'}
                                  </span>
                                  <span className="font-mono">{opt.chosenPercent}%</span>
                                </div>
                                <div className="w-full h-1.5 rounded-full bg-surface-container-high overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${
                                      opt.isCorrect ? 'bg-answered' : 'bg-unanswered'
                                    }`}
                                    style={{ width: `${opt.chosenPercent}%` }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </Card>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === 'disputes' && (
              disputes.length === 0 ? (
                <EmptyState title="No disputes filed for this exam" />
              ) : (
                <Table
                  columns={disputeColumns}
                  rows={disputes}
                  keyField="id"
                  caption="Exam disputes"
                  onRowClick={(d) => updateParams({ dispute: d.id })}
                />
              )
            )}
          </>
        ) : null}
      </div>

      <DisputeDrawer
        open={Boolean(selectedDispute)}
        dispute={selectedDispute}
        onClose={() => updateParams({ dispute: null })}
        onResolved={() => loadAll()}
      />

      <ConfirmDialog
        open={publishOpen}
        onClose={() => setPublishOpen(false)}
        onConfirm={handlePublish}
        loading={actionLoading}
        title="Publish results to candidates?"
        message={`Candidates will immediately see their scores and feedback. The dispute window will open for ${summary?.disputeWindowHours || 48} hours.`}
        confirmLabel="Publish results"
      />

      <ConfirmDialog
        open={recallOpen}
        onClose={() => setRecallOpen(false)}
        onConfirm={handleRecall}
        loading={actionLoading}
        title="Recall published results?"
        message="Results will be hidden from candidates until you publish them again."
        confirmLabel="Recall results"
        variant="danger"
      />
    </AppShell>
  );
}
