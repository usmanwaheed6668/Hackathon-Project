import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Search, Trash2, Upload, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { examinerExamsApi } from '../../../../api/examinerExamsApi';
import { useDebouncedValue } from '../../../../hooks/useDebouncedValue';
import { usePagination } from '../../../../hooks/usePagination';
import { getInitials } from '../../../../utils/formatters';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';
import { Card } from '../../../../components/ui/Card';
import { Checkbox } from '../../../../components/ui/Checkbox';
import { Drawer } from '../../../../components/ui/Drawer';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { ErrorState } from '../../../../components/ui/ErrorState';
import { Input } from '../../../../components/ui/Input';
import { Pagination } from '../../../../components/ui/Pagination';
import { Skeleton } from '../../../../components/ui/Skeleton';
import { Table } from '../../../../components/ui/Table';
import { Tooltip } from '../../../../components/ui/Tooltip';
import { useExamDraft } from './ExamDraftContext';

const PAGE_SIZE = 10;

export function CandidatesStep() {
  const navigate = useNavigate();
  const { exam, reloadExam } = useExamDraft();

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search, 350);

  const [data, setData] = useState({ items: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedIds, setSelectedIds] = useState(new Set());

  const [enrollOpen, setEnrollOpen] = useState(false);
  const [lookupQuery, setLookupQuery] = useState('');
  const debouncedLookup = useDebouncedValue(lookupQuery, 300);
  const [lookupResults, setLookupResults] = useState([]);
  const [pickedIds, setPickedIds] = useState(new Set());
  const [enrolling, setEnrolling] = useState(false);

  const fetchCandidates = useCallback(
    async (signal) => {
      if (!exam?.examId) return;
      setLoading(true);
      setError(null);
      try {
        const res = await examinerExamsApi.getCandidates(
          exam.examId,
          { search: debouncedSearch, page, pageSize: PAGE_SIZE },
          { signal }
        );
        if (!signal?.aborted) setData(res);
      } catch (err) {
        if (!signal?.aborted) setError(err);
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [exam?.examId, debouncedSearch, page]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchCandidates(controller.signal);
    return () => controller.abort();
  }, [fetchCandidates]);

  useEffect(() => {
    if (!enrollOpen || !exam?.examId) return;
    const controller = new AbortController();
    examinerExamsApi
      .lookupCandidates(exam.examId, debouncedLookup, { signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) setLookupResults(res || []);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [enrollOpen, exam?.examId, debouncedLookup]);

  const pagination = usePagination({
    total: data.total,
    page,
    pageSize: PAGE_SIZE,
  });

  const handleEnrollSelected = async () => {
    if (pickedIds.size === 0 || enrolling) return;
    setEnrolling(true);
    try {
      const res = await examinerExamsApi.enrollCandidates(exam.examId, {
        candidateIds: Array.from(pickedIds),
      });
      toast.success(`Enrolled ${res.enrolled} candidate(s)`);
      setEnrollOpen(false);
      setPickedIds(new Set());
      fetchCandidates();
      reloadExam();
    } catch (err) {
      toast.error(err?.message || 'Failed to enroll candidates');
    } finally {
      setEnrolling(false);
    }
  };

  const handleRemove = async (candidateId) => {
    try {
      await examinerExamsApi.removeCandidate(exam.examId, candidateId);
      toast.success('Candidate removed');
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(candidateId);
        return next;
      });
      fetchCandidates();
      reloadExam();
    } catch (err) {
      toast.error(err?.message || 'Cannot remove candidate');
    }
  };

  const handleBulkRemove = async () => {
    for (const cid of Array.from(selectedIds)) {
      await handleRemove(cid);
    }
  };

  const stateVariant = (st) => {
    if (st === 'Submitted') return 'answered';
    if (st === 'Started') return 'review';
    return 'unvisited';
  };

  const columns = [
    {
      key: 'select',
      header: '',
      headerClassName: 'w-10',
      render: (c) => (
        <Checkbox
          checked={selectedIds.has(c.candidateId)}
          disabled={c.state !== 'Enrolled'}
          onChange={(checked) => {
            setSelectedIds((prev) => {
              const next = new Set(prev);
              if (checked) next.add(c.candidateId);
              else next.delete(c.candidateId);
              return next;
            });
          }}
        />
      ),
    },
    {
      key: 'fullName',
      header: 'Name',
      render: (c) => (
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-surface-container text-on-surface font-mono text-xs font-semibold flex items-center justify-center">
            {getInitials(c.fullName)}
          </div>
          <span className="font-medium text-on-surface">{c.fullName}</span>
        </div>
      ),
    },
    {
      key: 'email',
      header: 'Email',
      render: (c) => <span className="text-on-surface-variant">{c.email}</span>,
    },
    {
      key: 'state',
      header: 'State',
      render: (c) => <Badge variant={stateVariant(c.state)}>{c.state}</Badge>,
    },
    {
      key: 'action',
      header: '',
      align: 'right',
      render: (c) =>
        c.state !== 'Enrolled' ? (
          <Tooltip text="Cannot remove after candidate has started">
            <span className="text-xs text-on-surface-variant opacity-50">Locked</span>
          </Tooltip>
        ) : (
          <button
            type="button"
            onClick={() => handleRemove(c.candidateId)}
            aria-label={`Remove ${c.fullName}`}
            className="p-1.5 rounded-lg text-danger hover:bg-danger-bg cursor-pointer"
          >
            <Trash2 className="w-4 h-4" strokeWidth={1.5} />
          </button>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-semibold text-on-surface">Enrolled candidates</h2>
          <Badge variant="primary" className="font-mono">
            {data.total}
          </Badge>
        </div>

        <div className="flex items-center gap-2.5">
          {selectedIds.size > 0 && (
            <Button variant="danger" size="sm" onClick={handleBulkRemove}>
              Remove selected ({selectedIds.size})
            </Button>
          )}
          <Link to={`/examiner/import?tab=candidates&examId=${exam?.examId}`}>
            <Button variant="secondary" size="sm">
              <Upload className="w-4 h-4" strokeWidth={1.5} />
              Import CSV roster
            </Button>
          </Link>
          <Button size="sm" onClick={() => setEnrollOpen(true)}>
            <Plus className="w-4 h-4" strokeWidth={1.5} />
            Enrol candidates
          </Button>
        </div>
      </div>

      <Card padding="p-4">
        <div className="w-72">
          <Input
            aria-label="Search enrolled candidates"
            placeholder="Search name or email..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            rightElement={
              <Search className="w-4 h-4 text-on-surface-variant" strokeWidth={1.5} />
            }
          />
        </div>
      </Card>

      {loading ? (
        <Skeleton className="h-56 w-full" />
      ) : error ? (
        <ErrorState message={error.message} onRetry={() => fetchCandidates()} />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No candidates enrolled yet"
          description="Enrol existing candidate accounts or import a CSV roster."
          actionLabel="Enrol candidates"
          onAction={() => setEnrollOpen(true)}
        />
      ) : (
        <>
          <Table
            columns={columns}
            rows={data.items}
            keyField="candidateId"
            caption="Enrolled candidates"
          />

          <div className="flex items-center justify-between">
            <span aria-live="polite" className="text-xs font-mono text-on-surface-variant">
              Showing {pagination.startItem}–{pagination.endItem} of {data.total}
            </span>
            <Pagination
              currentPage={pagination.currentPage}
              totalPages={pagination.totalPages}
              onPageChange={setPage}
            />
          </div>
        </>
      )}

      <div className="flex justify-end">
        <Button onClick={() => navigate(`/examiner/exams/${exam.examId}/builder/review`)}>
          Continue to Review & Publish
        </Button>
      </div>

      <Drawer
        open={enrollOpen}
        onClose={() => setEnrollOpen(false)}
        title="Enrol Candidates"
        subtitle="Select active candidate accounts to add to this exam"
        width="w-[460px]"
      >
        <div className="space-y-4">
          <Input
            placeholder="Search candidate name or email..."
            value={lookupQuery}
            onChange={(e) => setLookupQuery(e.target.value)}
            rightElement={
              <Search className="w-4 h-4 text-on-surface-variant" strokeWidth={1.5} />
            }
          />

          {lookupResults.length === 0 ? (
            <EmptyState icon={Users} title="No matching candidates available" />
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span>{lookupResults.length} candidate(s) available</span>
                <button
                  type="button"
                  className="text-primary font-medium hover:underline cursor-pointer"
                  onClick={() => {
                    const allIds = lookupResults.map((c) => c.candidateId || c.id);
                    const allPicked = allIds.every((id) => pickedIds.has(id));
                    setPickedIds(allPicked ? new Set() : new Set(allIds));
                  }}
                >
                  {lookupResults.every((c) => pickedIds.has(c.candidateId || c.id))
                    ? 'Deselect all'
                    : 'Select all'}
                </button>
              </div>
              <div className="divide-y divide-border-subtle border border-border-subtle rounded-xl overflow-hidden max-h-96 overflow-y-auto">
                {lookupResults.map((cand) => {
                  const cid = cand.candidateId || cand.id;
                  return (
                    <div key={cid} className="p-3 bg-surface-container-lowest">
                      <Checkbox
                        checked={pickedIds.has(cid)}
                        onChange={(checked) => {
                          setPickedIds((prev) => {
                            const next = new Set(prev);
                            if (checked) next.add(cid);
                            else next.delete(cid);
                            return next;
                          });
                        }}
                        label={
                          <div>
                            <div className="text-sm font-medium text-on-surface">{cand.fullName}</div>
                            <div className="text-xs text-on-surface-variant">{cand.email}</div>
                          </div>
                        }
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="pt-2 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEnrollOpen(false)} disabled={enrolling}>
              Cancel
            </Button>
            <Button
              onClick={handleEnrollSelected}
              loading={enrolling}
              disabled={pickedIds.size === 0}
            >
              Enrol selected ({pickedIds.size})
            </Button>
          </div>
        </div>
      </Drawer>
    </div>
  );
}
