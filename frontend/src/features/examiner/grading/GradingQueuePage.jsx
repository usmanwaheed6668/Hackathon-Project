import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowRight, ClipboardCheck, Search } from 'lucide-react';
import { examinerGradingApi } from '../../../api/examinerGradingApi';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import { usePagination } from '../../../hooks/usePagination';
import { GradingTab } from '../../../utils/constants';
import { formatMarks, formatPKTDateTime } from '../../../utils/formatters';
import { AppShell } from '../../../components/layout/AppShell';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { Input } from '../../../components/ui/Input';
import { Pagination } from '../../../components/ui/Pagination';
import { Skeleton } from '../../../components/ui/Skeleton';
import { StatTile } from '../../../components/ui/StatTile';
import { Table } from '../../../components/ui/Table';
import { Tabs } from '../../../components/ui/Tabs';

const PAGE_SIZE = 10;

export function GradingQueuePage() {
  const { examId } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const tab = searchParams.get('tab') || GradingTab.NeedsGrading;
  const search = searchParams.get('search') || '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const debouncedSearch = useDebouncedValue(search, 350);

  const [data, setData] = useState({ items: [], total: 0, counts: {}, tiles: {} });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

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

  const fetchQueue = useCallback(
    async (signal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await examinerGradingApi.getGradingQueue(
          examId,
          { tab, search: debouncedSearch, page, pageSize: PAGE_SIZE },
          { signal }
        );
        if (!signal?.aborted) setData(res);
      } catch (err) {
        if (!signal?.aborted) setError(err);
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [examId, tab, debouncedSearch, page]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchQueue(controller.signal);
    return () => controller.abort();
  }, [fetchQueue]);

  const pagination = usePagination({
    total: data.total,
    page,
    pageSize: PAGE_SIZE,
  });

  const counts = data.counts || {};
  const tiles = data.tiles || {};
  const gradedPct =
    tiles.totalSubmissions > 0
      ? Math.round((tiles.fullyGraded / tiles.totalSubmissions) * 100)
      : 0;

  const columns = [
    {
      key: 'candidate',
      header: 'Candidate',
      render: (row) => (
        <div>
          <div className="font-medium text-on-surface">{row.candidateLabel}</div>
          <div className="text-xs text-on-surface-variant">
            {row.email} · {formatPKTDateTime(row.submittedAt)}
          </div>
        </div>
      ),
    },
    {
      key: 'autoScore',
      header: 'Objective auto-score',
      render: (row) => (
        <span className="font-mono text-xs text-on-surface">
          {formatMarks(row.autoScore)} / {formatMarks(row.autoMax)} ({row.mcqCorrect}/{row.mcqTotal} MCQs)
        </span>
      ),
    },
    {
      key: 'written',
      header: 'Written status',
      render: (row) =>
        row.writtenPending > 0 ? (
          <Badge variant="review">{row.writtenPending} pending</Badge>
        ) : (
          <Badge variant="answered">Graded ({row.writtenGraded}/{row.writtenTotal})</Badge>
        ),
    },
    {
      key: 'totalScore',
      header: 'Total score',
      render: (row) => (
        <span className="font-mono text-xs font-semibold text-on-surface">
          {formatMarks(row.totalScore)} / {formatMarks(row.totalMarks)}
        </span>
      ),
    },
    {
      key: 'action',
      header: '',
      align: 'right',
      render: (row) => (
        <Button
          size="sm"
          variant={row.isGraded ? 'secondary' : 'primary'}
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/examiner/exams/${examId}/grading/${row.attemptId}`);
          }}
        >
          {row.isGraded ? 'Review marks' : 'Grade script'}
          <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
        </Button>
      ),
    },
  ];

  return (
    <AppShell
      breadcrumbs={[
        { label: 'Exams', to: '/examiner/exams' },
        { label: data.examTitle || 'Exam' },
        { label: 'Grading' },
      ]}
    >
      <div className="space-y-6 pb-12">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="text-[32px] leading-[40px] font-bold text-on-surface tracking-tight">
              Grading
            </h1>
            <p className="text-sm text-on-surface-variant mt-1">
              Evaluate written responses and finalize candidate scripts.
            </p>
          </div>
          {data.nextUngradedAttemptId && (
            <Button
              onClick={() =>
                navigate(`/examiner/exams/${examId}/grading/${data.nextUngradedAttemptId}`)
              }
            >
              Resume grading
              <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
            </Button>
          )}
        </div>

        {/* 4 Tiles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-4 gap-5">
          <StatTile label="Total submissions" value={tiles.totalSubmissions ?? '—'} />
          <StatTile
            label="Fully graded"
            value={tiles.fullyGraded ?? '—'}
            helper={`${gradedPct}% complete`}
          />
          <StatTile
            label="Pending written review"
            value={tiles.pendingWritten ?? '—'}
            helper={`${tiles.pendingWritten ?? 0} candidates waiting`}
          />
          <StatTile
            label="Average auto-score"
            value={
              tiles.avgAutoScore !== undefined
                ? `${formatMarks(tiles.avgAutoScore)} / ${formatMarks(tiles.autoMax)}`
                : '—'
            }
          />
        </div>

        <div className="flex items-center justify-between gap-4">
          <Tabs
            activeKey={tab}
            onChange={(val) => updateParams({ tab: val, page: 1 })}
            tabs={[
              { key: GradingTab.NeedsGrading, label: 'Needs grading', count: counts.NeedsGrading ?? 0 },
              { key: GradingTab.All, label: 'All submissions', count: counts.All ?? 0 },
              { key: GradingTab.Disputed, label: 'Disputed', count: counts.Disputed ?? 0 },
            ]}
          />
          <div className="w-64">
            <Input
              aria-label="Search submissions"
              placeholder="Search candidate..."
              value={search}
              onChange={(e) => updateParams({ search: e.target.value, page: 1 })}
              rightElement={
                <Search className="w-4 h-4 text-on-surface-variant" strokeWidth={1.5} />
              }
            />
          </div>
        </div>

        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : error ? (
          <ErrorState message={error.message} onRetry={() => fetchQueue()} />
        ) : data.items.length === 0 ? (
          <EmptyState
            icon={ClipboardCheck}
            title="No scripts in this queue"
            description="Switch to All submissions or clear your search filter."
            actionLabel="Show all submissions"
            onAction={() => updateParams({ tab: GradingTab.All, search: '', page: 1 })}
          />
        ) : (
          <>
            <Table
              columns={columns}
              rows={data.items}
              keyField="attemptId"
              caption="Grading queue"
              onRowClick={(row) => navigate(`/examiner/exams/${examId}/grading/${row.attemptId}`)}
            />

            <div className="flex items-center justify-between pt-2">
              <div aria-live="polite" className="text-xs text-on-surface-variant font-mono">
                Showing {pagination.startItem}–{pagination.endItem} of {data.total}
              </div>
              <Pagination
                currentPage={pagination.currentPage}
                totalPages={pagination.totalPages}
                onPageChange={(p) => updateParams({ page: p })}
              />
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
