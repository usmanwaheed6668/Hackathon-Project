import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Award, FileCheck2, Search, ShieldCheck } from 'lucide-react';
import { resultsApi } from '../../api/resultsApi';
import { disputesApi } from '../../api/disputesApi';
import { useApi } from '../../hooks/useApi';
import { formatPKTDate } from '../../utils/formatters';
import { AppShell } from '../../components/layout/AppShell';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { Input } from '../../components/ui/Input';
import { Skeleton } from '../../components/ui/Skeleton';
import { Table } from '../../components/ui/Table';

export function MyResultsPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');

  const { data, loading, error, refetch } = useApi(
    async () => {
      const [results, disputes] = await Promise.all([
        resultsApi.getMyResults(),
        disputesApi.getMyDisputes().catch(() => []),
      ]);
      return { results: results || [], disputes: disputes || [] };
    },
    { immediate: true }
  );

  const results = data?.results || [];
  const disputes = data?.disputes || [];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return results;
    return results.filter((r) => r.examTitle.toLowerCase().includes(q));
  }, [results, search]);

  const avgPct = useMemo(() => {
    if (results.length === 0) return 0;
    const sum = results.reduce((acc, r) => acc + (Number(r.percentage) || 0), 0);
    return (sum / results.length).toFixed(1);
  }, [results]);

  const columns = [
    {
      key: 'examTitle',
      header: 'Assessment',
      render: (r) => <span className="font-medium text-on-surface">{r.examTitle}</span>,
    },
    {
      key: 'submittedAt',
      header: 'Date',
      render: (r) => <span className="text-on-surface-variant">{formatPKTDate(r.submittedAt)}</span>,
    },
    {
      key: 'score',
      header: 'Score',
      render: (r) => (
        <span className="font-mono font-semibold text-on-surface">
          {r.score} / {r.totalMarks}
        </span>
      ),
    },
    {
      key: 'percentage',
      header: 'Percentage',
      render: (r) => (
        <span className="font-mono font-semibold text-on-surface">{Number(r.percentage).toFixed(1)}%</span>
      ),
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
      key: 'action',
      header: '',
      align: 'right',
      render: (r) => (
        <Button
          size="sm"
          variant="secondary"
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/candidate/results/${r.attemptId}`);
          }}
        >
          View
          <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
        </Button>
      ),
    },
  ];

  return (
    <AppShell breadcrumbs={[{ label: 'My Results' }]}>
      <div className="space-y-6 pb-12">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="text-[32px] leading-[40px] font-bold text-on-surface tracking-tight">
              My Results
            </h1>
            <p className="text-sm text-on-surface-variant mt-1">
              Published assessment scores, breakdowns, and grade appeals.
            </p>
          </div>
          <Link to="/verify">
            <Button variant="secondary">
              <ShieldCheck className="w-4 h-4" strokeWidth={1.5} />
              Verify a report
            </Button>
          </Link>
        </div>

        {loading ? (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-5">
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
            </div>
            <Skeleton className="h-64" />
          </div>
        ) : error ? (
          <ErrorState message={error.message || 'Failed to load results.'} onRetry={refetch} />
        ) : (
          <>
            {/* Summary Tiles */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              <Card>
                <div className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                  Assessments Completed
                </div>
                <div className="font-mono text-3xl font-bold text-on-surface mt-2">
                  {results.length}
                </div>
              </Card>
              <Card>
                <div className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                  Average Percentage
                </div>
                <div className="font-mono text-3xl font-bold text-primary mt-2">
                  {results.length > 0 ? `${avgPct}%` : '—'}
                </div>
              </Card>
              <Card>
                <div className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                  Appeals Submitted
                </div>
                <div className="font-mono text-3xl font-bold text-on-surface mt-2">
                  {disputes.length}
                </div>
              </Card>
            </div>

            {results.length === 0 ? (
              <EmptyState
                icon={Award}
                title="No published results yet"
                description="Results appear here once your examiner grades and publishes an assessment."
                actionLabel="Refresh"
                onAction={refetch}
              />
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-8 space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <div className="w-72 relative">
                      <Input
                        placeholder="Search by exam title..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        rightElement={
                          <Search className="w-4 h-4 text-on-surface-variant" strokeWidth={1.5} />
                        }
                      />
                    </div>
                  </div>

                  {filtered.length === 0 ? (
                    <EmptyState
                      icon={FileCheck2}
                      title="No matching results"
                      description="Try clearing your search filter."
                      actionLabel="Clear search"
                      onAction={() => setSearch('')}
                    />
                  ) : (
                    <Table
                      columns={columns}
                      rows={filtered}
                      keyField="attemptId"
                      onRowClick={(r) => navigate(`/candidate/results/${r.attemptId}`)}
                    />
                  )}
                </div>

                {/* Score Trajectory */}
                <div className="lg:col-span-4">
                  <Card className="space-y-4">
                    <h2 className="text-base font-semibold text-on-surface">Score Trajectory</h2>
                    <div className="space-y-3">
                      {results.map((r) => (
                        <div key={r.attemptId} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-on-surface truncate max-w-[190px]">
                              {r.examTitle}
                            </span>
                            <span className="font-mono font-semibold text-on-surface">
                              {Number(r.percentage).toFixed(1)}%
                            </span>
                          </div>
                          <div className="w-full h-2.5 rounded-full bg-surface-container-high overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                r.passed ? 'bg-answered' : 'bg-danger'
                              }`}
                              style={{ width: `${Math.min(100, Math.max(0, r.percentage))}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </Card>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
