import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Archive,
  CheckSquare,
  CircleDot,
  Copy,
  Edit2,
  FileQuestion,
  FileText,
  Plus,
  Search,
  Upload,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { examinerQuestionsApi } from '../../../api/examinerQuestionsApi';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import { usePagination } from '../../../hooks/usePagination';
import { Difficulty, QuestionType, QuestionTypeLabels } from '../../../utils/constants';
import { formatMarks } from '../../../utils/formatters';
import { AppShell } from '../../../components/layout/AppShell';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { DiffPill } from '../../../components/ui/DiffPill';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { Input } from '../../../components/ui/Input';
import { Pagination } from '../../../components/ui/Pagination';
import { SafeInlineCode } from '../../../components/ui/SafeInlineCode';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { StatTile } from '../../../components/ui/StatTile';
import { Switch } from '../../../components/ui/Switch';
import { Table } from '../../../components/ui/Table';
import { QuestionEditorDrawer } from './QuestionEditorDrawer';

const PAGE_SIZE = 8;

function TypeIcon({ type }) {
  if (type === QuestionType.SingleChoice) {
    return <CircleDot className="w-4 h-4 text-primary shrink-0" strokeWidth={1.5} />;
  }
  if (type === QuestionType.MultiSelect) {
    return <CheckSquare className="w-4 h-4 text-info shrink-0" strokeWidth={1.5} />;
  }
  return <FileText className="w-4 h-4 text-review shrink-0" strokeWidth={1.5} />;
}

export function ExaminerQuestionBankPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const search = searchParams.get('search') || '';
  const categoryId = searchParams.get('categoryId') || '';
  const difficulty = searchParams.get('difficulty') || '';
  const type = searchParams.get('type') || '';
  const mine = searchParams.get('mine') === 'true';
  const unused = searchParams.get('unused') === 'true';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);

  const editQuestionId = searchParams.get('question') || null;
  const isNewOpen = searchParams.get('new') === '1';

  const debouncedSearch = useDebouncedValue(search, 400);

  const [categories, setCategories] = useState([]);
  const [data, setData] = useState({ items: [], total: 0, stats: {} });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [archiving, setArchiving] = useState(false);

  const updateParams = useCallback(
    (updates) => {
      const next = new URLSearchParams(searchParams);
      for (const [k, v] of Object.entries(updates)) {
        if (v === '' || v === null || v === undefined || v === false) next.delete(k);
        else next.set(k, String(v));
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  useEffect(() => {
    const controller = new AbortController();
    examinerQuestionsApi
      .getCategories({ signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) setCategories(res || []);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const fetchQuestions = useCallback(
    async (signal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await examinerQuestionsApi.getQuestions(
          {
            search: debouncedSearch,
            categoryId,
            difficulty,
            type,
            mine,
            unused,
            page,
            pageSize: PAGE_SIZE,
          },
          { signal }
        );
        if (!signal?.aborted) setData(res);
      } catch (err) {
        if (!signal?.aborted) setError(err);
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [debouncedSearch, categoryId, difficulty, type, mine, unused, page]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchQuestions(controller.signal);
    return () => controller.abort();
  }, [fetchQuestions]);

  const pagination = usePagination({
    total: data.total,
    page,
    pageSize: PAGE_SIZE,
  });

  const handleDuplicate = async (q) => {
    try {
      await examinerQuestionsApi.duplicateQuestion(q.id);
      toast.success('Question duplicated');
      fetchQuestions();
    } catch (err) {
      toast.error(err?.message || 'Could not duplicate question');
    }
  };

  const handleArchiveConfirm = async () => {
    if (!archiveTarget || archiving) return;
    setArchiving(true);
    try {
      await examinerQuestionsApi.archiveQuestion(archiveTarget.id);
      toast.success('Question archived');
      setArchiveTarget(null);
      fetchQuestions();
    } catch (err) {
      toast.error(err?.message || 'Could not archive question');
    } finally {
      setArchiving(false);
    }
  };

  const columns = [
    {
      key: 'type',
      header: 'Type',
      headerClassName: 'w-[160px]',
      render: (q) => (
        <div className="flex items-center gap-2">
          <TypeIcon type={q.type} />
          <div>
            <div className="text-xs font-medium text-on-surface">
              {QuestionTypeLabels[q.type] || q.type}
            </div>
            <div className="font-mono text-[11px] text-on-surface-variant">{q.id}</div>
          </div>
        </div>
      ),
    },
    {
      key: 'text',
      header: 'Question prompt',
      render: (q) => (
        <div className="max-w-[360px]">
          <p className="text-sm text-on-surface line-clamp-2">
            <SafeInlineCode text={q.text} />
          </p>
          <span className="text-[11px] text-on-surface-variant">
            {q.type === QuestionType.Written
              ? 'Manual marking'
              : `${q.optionsCount} options · ${q.correctCount} correct`}
          </span>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (q) => <Badge variant="unvisited">{q.category}</Badge>,
    },
    {
      key: 'difficulty',
      header: 'Difficulty',
      render: (q) => <DiffPill difficulty={q.difficulty} />,
    },
    {
      key: 'marks',
      header: 'Marks',
      render: (q) => (
        <span className="font-mono text-xs font-semibold text-on-surface">
          {formatMarks(q.marks)}
        </span>
      ),
    },
    {
      key: 'usedInExams',
      header: 'Usage',
      render: (q) => (
        <span className="text-xs text-on-surface-variant whitespace-nowrap">
          {q.usedInExams > 0
            ? `Used in ${q.usedInExams} ${q.usedInExams === 1 ? 'exam' : 'exams'}`
            : 'Unused'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (q) => (
        <div className="inline-flex items-center gap-1.5">
          {q.canEdit && (
            <button
              type="button"
              onClick={() => updateParams({ question: q.id })}
              aria-label={`Edit ${q.id}`}
              className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface cursor-pointer"
            >
              <Edit2 className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          )}
          <button
            type="button"
            onClick={() => handleDuplicate(q)}
            aria-label={`Duplicate ${q.id}`}
            className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />
          </button>
          {q.canEdit && (
            <button
              type="button"
              onClick={() => setArchiveTarget(q)}
              aria-label={`Archive ${q.id}`}
              className="p-1.5 rounded-lg text-danger hover:bg-danger-bg cursor-pointer"
            >
              <Archive className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <AppShell breadcrumbs={[{ label: 'Examiner', to: '/examiner' }, { label: 'Question Bank' }]}>
      <div className="space-y-6 pb-12">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="text-[32px] leading-[40px] font-bold text-on-surface tracking-tight">
              Question Bank
            </h1>
            <p className="text-sm text-on-surface-variant mt-1">
              Reusable questions with categories, difficulty and marks.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <Button variant="secondary" onClick={() => navigate('/examiner/import')}>
              <Upload className="w-4 h-4" strokeWidth={1.5} />
              Bulk import
            </Button>
            <Button onClick={() => updateParams({ new: '1' })}>
              <Plus className="w-4 h-4" strokeWidth={1.5} />
              Add question
            </Button>
          </div>
        </div>

        {/* 4 Tiles */}
        <div className="grid grid-cols-4 gap-5">
          <StatTile label="Total questions" value={data.stats?.total ?? '—'} />
          <StatTile
            label="Written"
            value={data.stats?.written ?? '—'}
            helper="Need manual marking"
          />
          <StatTile label="Used in exams" value={data.stats?.usedInExams ?? '—'} />
          <StatTile label="Unused" value={data.stats?.unused ?? '—'} />
        </div>

        {/* Filter Bar */}
        <Card padding="p-4" className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="w-64">
              <Input
                aria-label="Search questions"
                placeholder="Search prompt or ID..."
                value={search}
                onChange={(e) => updateParams({ search: e.target.value, page: 1 })}
                rightElement={
                  <Search className="w-4 h-4 text-on-surface-variant" strokeWidth={1.5} />
                }
              />
            </div>

            <div className="w-48">
              <Select
                aria-label="Filter by category"
                value={categoryId}
                onChange={(e) => updateParams({ categoryId: e.target.value, page: 1 })}
                options={[
                  { value: '', label: 'All categories' },
                  ...categories.map((c) => ({ value: c.id, label: c.name })),
                ]}
              />
            </div>

            <div className="w-36">
              <Select
                aria-label="Filter by difficulty"
                value={difficulty}
                onChange={(e) => updateParams({ difficulty: e.target.value, page: 1 })}
                options={[
                  { value: '', label: 'All difficulties' },
                  { value: Difficulty.Easy, label: 'Easy' },
                  { value: Difficulty.Medium, label: 'Medium' },
                  { value: Difficulty.Hard, label: 'Hard' },
                ]}
              />
            </div>

            <div className="w-40">
              <Select
                aria-label="Filter by type"
                value={type}
                onChange={(e) => updateParams({ type: e.target.value, page: 1 })}
                options={[
                  { value: '', label: 'All types' },
                  { value: QuestionType.SingleChoice, label: QuestionTypeLabels.SingleChoice },
                  { value: QuestionType.MultiSelect, label: QuestionTypeLabels.MultiSelect },
                  { value: QuestionType.Written, label: QuestionTypeLabels.Written },
                ]}
              />
            </div>

            <Switch
              checked={mine}
              onChange={(val) => updateParams({ mine: val ? 'true' : '', page: 1 })}
              label="Only mine"
            />
            <Switch
              checked={unused}
              onChange={(val) => updateParams({ unused: val ? 'true' : '', page: 1 })}
              label="Unused"
            />
          </div>

          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              updateParams({
                search: '',
                categoryId: '',
                difficulty: '',
                type: '',
                mine: '',
                unused: '',
                page: 1,
              })
            }
          >
            Reset
          </Button>
        </Card>

        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : error ? (
          <ErrorState message={error.message} onRetry={() => fetchQuestions()} />
        ) : data.items.length === 0 ? (
          <EmptyState
            icon={FileQuestion}
            title="No questions match your filters"
            actionLabel="Reset filters"
            onAction={() =>
              updateParams({
                search: '',
                categoryId: '',
                difficulty: '',
                type: '',
                mine: '',
                unused: '',
                page: 1,
              })
            }
          />
        ) : (
          <>
            <Table
              columns={columns}
              rows={data.items}
              keyField="id"
              caption="Examiner question bank"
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

      <QuestionEditorDrawer
        open={Boolean(editQuestionId) || isNewOpen}
        questionId={isNewOpen ? null : editQuestionId}
        categories={categories}
        onCategoryCreated={(cat) => setCategories((prev) => [...prev, cat])}
        onClose={() => updateParams({ question: null, new: null })}
        onSaved={() => fetchQuestions()}
      />

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={handleArchiveConfirm}
        loading={archiving}
        title={`Archive ${archiveTarget?.id}?`}
        message="Archived questions are removed from the active bank but preserved in existing exams."
        confirmLabel="Archive"
        variant="danger"
      />
    </AppShell>
  );
}
