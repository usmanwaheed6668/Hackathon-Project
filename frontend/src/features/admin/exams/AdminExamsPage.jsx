import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  History,
  RefreshCw,
  Search,
} from 'lucide-react';
import { adminExamsApi } from '../../../api/adminExamsApi';
import { adminUsersApi } from '../../../api/adminUsersApi';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import { usePagination } from '../../../hooks/usePagination';
import { ExamStatus, Role } from '../../../utils/constants';
import { formatPKTTime } from '../../../utils/formatters';
import { AppShell } from '../../../components/layout/AppShell';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { Input } from '../../../components/ui/Input';
import { Pagination } from '../../../components/ui/Pagination';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { StatTile } from '../../../components/ui/StatTile';
import { Tabs } from '../../../components/ui/Tabs';
import { ExamDetailDrawer } from './ExamDetailDrawer';
import { ExamTable } from './ExamTable';

const PAGE_SIZE = 10;

export function AdminExamsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const status = searchParams.get('status') || '';
  const search = searchParams.get('search') || '';
  const examinerId = searchParams.get('examinerId') || '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const selectedExamId = searchParams.get('exam') || null;

  const debouncedSearch = useDebouncedValue(search, 400);

  const [summary, setSummary] = useState(null);
  const [examsData, setExamsData] = useState({ items: [], total: 0, counts: {} });
  const [examiners, setExaminers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastRefreshed, setLastRefreshed] = useState(null);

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

  const fetchAll = useCallback(
    async (signal) => {
      setLoading(true);
      setError(null);
      try {
        const [sumRes, listRes] = await Promise.all([
          adminExamsApi.getSummary({ signal }),
          adminExamsApi.getExams(
            { status, search: debouncedSearch, examinerId, page, pageSize: PAGE_SIZE },
            { signal }
          ),
        ]);
        if (signal?.aborted) return;
        setSummary(sumRes);
        setExamsData(listRes);
        setLastRefreshed(sumRes.serverNow || new Date().toISOString());
      } catch (err) {
        if (signal?.aborted) return;
        setError(err);
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [status, debouncedSearch, examinerId, page]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchAll(controller.signal);
    return () => controller.abort();
  }, [fetchAll]);

  useEffect(() => {
    const controller = new AbortController();
    adminUsersApi
      .getUsers({ role: Role.Examiner, pageSize: 50 }, { signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) setExaminers(res.items || []);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  // Refresh ongoing counts every 30s while tab is visible
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchAll();
      }
    }, 30000);
    return () => clearInterval(id);
  }, [fetchAll]);

  const pagination = usePagination({
    total: examsData.total,
    page,
    pageSize: PAGE_SIZE,
  });

  const counts = examsData.counts || {};
  const tabs = [
    { key: '', label: 'All', count: counts.All ?? 0 },
    { key: ExamStatus.Ongoing, label: 'Ongoing', count: counts.Ongoing ?? 0 },
    { key: ExamStatus.Upcoming, label: 'Upcoming', count: counts.Upcoming ?? 0 },
    { key: ExamStatus.Completed, label: 'Completed', count: counts.Completed ?? 0 },
    { key: ExamStatus.Draft, label: 'Draft', count: counts.Draft ?? 0 },
  ];

  return (
    <AppShell breadcrumbs={[{ label: 'Admin', to: '/admin' }, { label: 'Exams' }]}>
      <div className="space-y-6 pb-12">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="text-[32px] leading-[40px] font-bold text-on-surface tracking-tight">
              All exams
            </h1>
            <p className="text-sm text-on-surface-variant mt-1">
              Read-only overview of every exam, its schedule and attempt progress.
            </p>
          </div>
          <Link to="/admin/audit-log">
            <Button variant="secondary">
              <History className="w-4 h-4" strokeWidth={1.5} />
              Audit log
            </Button>
          </Link>
        </div>

        {/* Summary StatTiles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-4 gap-5">
          <StatTile
            label="Ongoing exams"
            value={summary?.ongoingExams ?? '—'}
            icon={BookOpen}
          />
          <StatTile
            label="Attempts in progress"
            value={summary?.attemptsInProgress ?? '—'}
            icon={Activity}
          />
          <StatTile
            label="Submissions today"
            value={summary?.submissionsToday ?? '—'}
            icon={CheckCircle2}
          />
          <StatTile
            label="Incident signals today"
            value={summary?.incidentSignalsToday ?? '—'}
            icon={AlertTriangle}
            helper="Signals, not proof of misconduct"
          />
        </div>

        <Tabs
          tabs={tabs}
          activeKey={status}
          onChange={(val) => updateParams({ status: val, page: 1 })}
        />

        {/* Filter Bar */}
        <Card padding="p-4" className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-full sm:w-72">
              <Input
                aria-label="Search exams by title or examiner"
                placeholder="Search exam title or examiner..."
                value={search}
                onChange={(e) => updateParams({ search: e.target.value, page: 1 })}
                rightElement={
                  <Search className="w-4 h-4 text-on-surface-variant" strokeWidth={1.5} />
                }
              />
            </div>

            <div className="w-56">
              <Select
                aria-label="Filter by examiner"
                value={examinerId}
                onChange={(e) => updateParams({ examinerId: e.target.value, page: 1 })}
                options={[
                  { value: '', label: 'All examiners' },
                  ...examiners.map((ex) => ({ value: ex.id, label: ex.fullName })),
                ]}
              />
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs text-on-surface-variant">
            <span className="font-mono">
              Last refreshed {lastRefreshed ? formatPKTTime(lastRefreshed) : '—'}
            </span>
            <Button variant="secondary" size="sm" onClick={() => fetchAll()} disabled={loading}>
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.5} />
              Refresh
            </Button>
          </div>
        </Card>

        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : error ? (
          <ErrorState message={error.message || 'Could not load exams.'} onRetry={() => fetchAll()} />
        ) : examsData.items.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No exams match your filters"
            actionLabel="Clear filters"
            onAction={() => updateParams({ status: '', search: '', examinerId: '', page: 1 })}
          />
        ) : (
          <>
            <ExamTable
              exams={examsData.items}
              onSelectExam={(e) => updateParams({ exam: e.examId })}
            />

            <div className="flex items-center justify-between pt-2">
              <div aria-live="polite" className="text-xs text-on-surface-variant font-mono">
                Showing {pagination.startItem}–{pagination.endItem} of {examsData.total} exams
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

      <ExamDetailDrawer
        open={Boolean(selectedExamId)}
        examId={selectedExamId}
        onClose={() => updateParams({ exam: null })}
      />
    </AppShell>
  );
}
