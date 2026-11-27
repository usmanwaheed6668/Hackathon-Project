import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FileQuestion, Lock, Search } from 'lucide-react';
import { adminQuestionsApi } from '../../../api/adminQuestionsApi';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import { usePagination } from '../../../hooks/usePagination';
import { Difficulty, QuestionType, QuestionTypeLabels } from '../../../utils/constants';
import { AppShell } from '../../../components/layout/AppShell';
import { Badge } from '../../../components/ui/Badge';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { Input } from '../../../components/ui/Input';
import { Pagination } from '../../../components/ui/Pagination';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { QuestionDetailDrawer } from './QuestionDetailDrawer';
import { QuestionTable } from './QuestionTable';

const PAGE_SIZE = 10;

export function QuestionBankPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const search = searchParams.get('search') || '';
  const category = searchParams.get('category') || '';
  const difficulty = searchParams.get('difficulty') || '';
  const type = searchParams.get('type') || '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const selectedQuestionId = searchParams.get('question') || null;

  const debouncedSearch = useDebouncedValue(search, 400);

  const [categories, setCategories] = useState([]);
  const [data, setData] = useState({ items: [], total: 0 });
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

  useEffect(() => {
    const controller = new AbortController();
    adminQuestionsApi
      .getFilters({ signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) setCategories(res.categories || []);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const fetchQuestions = useCallback(
    async (signal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await adminQuestionsApi.getQuestions(
          {
            search: debouncedSearch,
            category,
            difficulty,
            type,
            page,
            pageSize: PAGE_SIZE,
          },
          { signal }
        );
        if (signal?.aborted) return;
        setData(res);
      } catch (err) {
        if (signal?.aborted) return;
        setError(err);
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [debouncedSearch, category, difficulty, type, page]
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

  return (
    <AppShell breadcrumbs={[{ label: 'Admin', to: '/admin' }, { label: 'Question Bank' }]}>
      <div className="space-y-6 pb-12">
        <div className="flex items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-on-surface tracking-tight">Question Bank</h1>
              <Badge variant="unvisited">
                <Lock className="w-3 h-3" strokeWidth={1.5} />
                Read-only for admins
              </Badge>
              <Badge variant="primary" className="font-mono">
                {data.total} questions
              </Badge>
            </div>
            <p className="text-sm text-on-surface-variant mt-1">
              Questions created by examiners, with their categories, difficulty and marks.
            </p>
          </div>
        </div>

        <Card padding="p-4" className="flex items-center gap-3">
          <div className="w-72">
            <Input
              aria-label="Search question text"
              placeholder="Search question text or ID..."
              value={search}
              onChange={(e) => updateParams({ search: e.target.value, page: 1 })}
              rightElement={
                <Search className="w-4 h-4 text-on-surface-variant" strokeWidth={1.5} />
              }
            />
          </div>

          <div className="w-52">
            <Select
              aria-label="Filter by category"
              value={category}
              onChange={(e) => updateParams({ category: e.target.value, page: 1 })}
              options={[
                { value: '', label: 'All categories' },
                ...categories.map((c) => ({ value: c, label: c })),
              ]}
            />
          </div>

          <div className="w-40">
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

          <div className="w-44">
            <Select
              aria-label="Filter by question type"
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
        </Card>

        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : error ? (
          <ErrorState
            message={error.message || 'Could not load question bank.'}
            onRetry={() => fetchQuestions()}
          />
        ) : data.items.length === 0 ? (
          <EmptyState
            icon={FileQuestion}
            title="No questions match your filters"
            actionLabel="Clear filters"
            onAction={() =>
              updateParams({ search: '', category: '', difficulty: '', type: '', page: 1 })
            }
          />
        ) : (
          <>
            <QuestionTable
              questions={data.items}
              onViewQuestion={(q) => updateParams({ question: q.id })}
            />

            <div className="flex items-center justify-between pt-2">
              <div aria-live="polite" className="text-xs text-on-surface-variant font-mono">
                Showing {pagination.startItem}–{pagination.endItem} of {data.total} questions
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

      <QuestionDetailDrawer
        open={Boolean(selectedQuestionId)}
        questionId={selectedQuestionId}
        onClose={() => updateParams({ question: null })}
      />
    </AppShell>
  );
}
