import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { BookOpen, Plus, Search, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { examinerExamsApi } from '../../../api/examinerExamsApi';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import { usePagination } from '../../../hooks/usePagination';
import { ExamStatus } from '../../../utils/constants';
import { formatDurationMinutes, formatMarks, formatPKTDateTime, formatPKTWindow } from '../../../utils/formatters';
import { AppShell } from '../../../components/layout/AppShell';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { Input } from '../../../components/ui/Input';
import { Modal } from '../../../components/ui/Modal';
import { Pagination } from '../../../components/ui/Pagination';
import { Skeleton } from '../../../components/ui/Skeleton';
import { StatTile } from '../../../components/ui/StatTile';
import { Tabs } from '../../../components/ui/Tabs';
import { Table } from '../../../components/ui/Table';
import { StatusBadge } from '../../../components/examiner/StatusBadge';

const PAGE_SIZE = 10;

export function ExamsListPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const status = searchParams.get('status') || '';
  const search = searchParams.get('search') || '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const debouncedSearch = useDebouncedValue(search, 400);

  const [data, setData] = useState({ items: [], total: 0, counts: {}, tiles: {} });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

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

  const fetchExams = useCallback(
    async (signal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await examinerExamsApi.getExams(
          { status, search: debouncedSearch, page, pageSize: PAGE_SIZE },
          { signal }
        );
        if (!signal?.aborted) setData(res);
      } catch (err) {
        if (!signal?.aborted) setError(err);
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [status, debouncedSearch, page]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchExams(controller.signal);
    return () => controller.abort();
  }, [fetchExams]);

  const pagination = usePagination({
    total: data.total,
    page,
    pageSize: PAGE_SIZE,
  });

  const handleCreateExam = async (e) => {
    e.preventDefault();
    if (newTitle.trim().length < 3 || creating) return;
    setCreating(true);
    try {
      const { examId } = await examinerExamsApi.createExam({ title: newTitle.trim() });
      toast.success('Draft exam created');
      setCreateOpen(false);
      navigate(`/examiner/exams/${examId}/builder/details`);
    } catch (err) {
      toast.error(err?.message || 'Could not create exam');
    } finally {
      setCreating(false);
    }
  };

  const getRowAction = (exam) => {
    if (exam.status === ExamStatus.Draft) {
      return {
        label: 'Continue editing',
        variant: 'secondary',
        to: `/examiner/exams/${exam.examId}/builder/details`,
      };
    }
    if (exam.status === ExamStatus.Upcoming) {
      return {
        label: 'Review',
        variant: 'secondary',
        to: `/examiner/exams/${exam.examId}/builder/review`,
      };
    }
    if (exam.status === ExamStatus.Ongoing) {
      return {
        label: 'Monitor live',
        variant: 'primary',
        to: `/examiner/exams/${exam.examId}/monitor`,
      };
    }
    if (exam.pendingGradingCount > 0) {
      return {
        label: 'Grading',
        variant: 'primary',
        to: `/examiner/exams/${exam.examId}/grading`,
      };
    }
    return {
      label: 'Results',
      variant: 'secondary',
      to: `/examiner/exams/${exam.examId}/results`,
    };
  };

  const counts = data.counts || {};
  const countAll = counts.all ?? counts.All ?? 0;
  const countOngoing = counts.ongoing ?? counts.Ongoing ?? 0;
  const countUpcoming = counts.upcoming ?? counts.Upcoming ?? 0;
  const countCompleted = counts.completed ?? counts.Completed ?? 0;
  const countDraft = counts.draft ?? counts.Draft ?? 0;
  const tabs = [
    { key: '', label: 'All', count: countAll },
    { key: ExamStatus.Ongoing, label: 'Ongoing', count: countOngoing },
    { key: ExamStatus.Upcoming, label: 'Upcoming', count: countUpcoming },
    { key: ExamStatus.Completed, label: 'Completed', count: countCompleted },
    { key: ExamStatus.Draft, label: 'Draft', count: countDraft },
  ];

  const columns = [
    {
      key: 'title',
      header: 'Title',
      render: (e) => (
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-surface-container-low text-primary flex items-center justify-center shrink-0">
            <BookOpen className="w-4 h-4" strokeWidth={1.5} />
          </div>
          <span className="font-medium text-on-surface">{e.title}</span>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (e) => <StatusBadge status={e.status} />,
    },
    {
      key: 'schedule',
      header: 'Schedule window',
      render: (e) => (
        <span className="text-xs text-on-surface-variant">
          {e.startAt && e.endAt ? formatPKTWindow(e.startAt, e.endAt) : 'Unscheduled'}
        </span>
      ),
    },
    {
      key: 'duration',
      header: 'Duration',
      render: (e) => (
        <span className="font-mono text-xs text-on-surface">
          {formatDurationMinutes(e.durationMinutes)}
        </span>
      ),
    },
    {
      key: 'questions',
      header: 'Questions',
      render: (e) => (
        <span className="font-mono text-xs text-on-surface">
          {e.questionCount} questions · {formatMarks(e.totalMarks)} marks
        </span>
      ),
    },
    {
      key: 'candidates',
      header: 'Candidates',
      render: (e) => (
        <div className="text-xs font-mono text-on-surface">
          {e.enrolledCount} enrolled
          {e.pendingGradingCount > 0 && (
            <span className="text-review ml-1.5">· {e.pendingGradingCount} pending grading</span>
          )}
        </div>
      ),
    },
    {
      key: 'action',
      header: '',
      align: 'right',
      render: (e) => {
        const act = getRowAction(e);
        return (
          <div className="inline-flex items-center gap-2 justify-end">
            {e.status === ExamStatus.Ongoing && (e.pendingGradingCount > 0 || e.submittedCount > 0) && (
              <Button
                size="sm"
                variant="secondary"
                onClick={(ev) => {
                  ev.stopPropagation();
                  navigate(`/examiner/exams/${e.examId}/grading`);
                }}
              >
                Grade ({e.pendingGradingCount > 0 ? e.pendingGradingCount : e.submittedCount})
              </Button>
            )}
            <Button
              size="sm"
              variant={act.variant}
              onClick={(ev) => {
                ev.stopPropagation();
                navigate(act.to);
              }}
            >
              {act.label}
            </Button>
            {e.status === ExamStatus.Draft && (
              <button
                type="button"
                aria-label={`Delete draft ${e.title}`}
                onClick={(ev) => {
                  ev.stopPropagation();
                  setDeleteTarget(e);
                }}
                className="p-1.5 rounded-lg text-danger hover:bg-danger-bg cursor-pointer"
              >
                <Trash2 className="w-4 h-4" strokeWidth={1.5} />
              </button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <AppShell breadcrumbs={[{ label: 'Examiner', to: '/examiner' }, { label: 'Exams' }]}>
      <div className="space-y-6 pb-12">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="text-[32px] leading-[40px] font-bold text-on-surface tracking-tight">
              Exams
            </h1>
            <p className="text-sm text-on-surface-variant mt-1">
              Create, configure and supervise your exams.
            </p>
          </div>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="w-4 h-4" strokeWidth={1.5} />
            New exam
          </Button>
        </div>

        {/* Tiles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-4 gap-5">
          <StatTile
            label="Live now"
            value={data.tiles?.liveSessions ?? '—'}
            helper={`${data.tiles?.connectedNow ?? 0} connected`}
          />
          <StatTile
            label="Upcoming"
            value={countUpcoming}
            helper={
              data.tiles?.nextUpcomingAt
                ? `Next: ${formatPKTDateTime(data.tiles.nextUpcomingAt)}`
                : 'None scheduled'
            }
          />
          <StatTile label="Total submissions" value={data.tiles?.totalSubmissions ?? '—'} />
          <StatTile label="Drafts" value={data.tiles?.drafts ?? '—'} />
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <Tabs
            tabs={tabs}
            activeKey={status}
            onChange={(val) => updateParams({ status: val, page: 1 })}
          />
          <div className="w-full md:w-72">
            <Input
              aria-label="Search exams by title"
              placeholder="Search exams..."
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
          <ErrorState message={error.message} onRetry={() => fetchExams()} />
        ) : data.items.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No exams found"
            description="Create a new exam or clear your search filter."
            actionLabel="New exam"
            onAction={() => setCreateOpen(true)}
          />
        ) : (
          <>
            <Table
              columns={columns}
              rows={data.items}
              keyField="examId"
              caption="Examiner exams list"
              onRowClick={(e) => navigate(getRowAction(e).to)}
            />

            <div className="flex items-center justify-between pt-2">
              <div aria-live="polite" className="text-xs text-on-surface-variant font-mono">
                Showing {pagination.startItem}–{pagination.endItem} of {data.total} exams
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

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Draft Exam"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateExam} className="space-y-4">
          <Input
            label="Exam title"
            placeholder="e.g. Software Engineering Final"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            hint="You can configure schedule, questions, and candidates in the builder."
            disabled={creating}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)} disabled={creating}>
              Cancel
            </Button>
            <Button type="submit" loading={creating} disabled={newTitle.trim().length < 3}>
              Create & open builder
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        loading={deleting}
        variant="danger"
        title={`Delete draft "${deleteTarget?.title || ''}"?`}
        message="This draft exam and its configuration will be permanently removed."
        confirmLabel="Delete draft"
        onConfirm={async () => {
          if (!deleteTarget || deleting) return;
          setDeleting(true);
          try {
            await examinerExamsApi.deleteExam(deleteTarget.examId);
            toast.success('Draft exam deleted');
            setDeleteTarget(null);
            fetchExams();
          } catch (err) {
            toast.error(err?.message || 'Could not delete draft');
          } finally {
            setDeleting(false);
          }
        }}
      />
    </AppShell>
  );
}
