import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { History } from 'lucide-react';
import { adminAuditApi } from '../../../api/adminAuditApi';
import { usePagination } from '../../../hooks/usePagination';
import { AdminAuditAction, AdminAuditActionLabels } from '../../../utils/constants';
import { formatPKTDateTime } from '../../../utils/formatters';
import { AppShell } from '../../../components/layout/AppShell';
import { Badge } from '../../../components/ui/Badge';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { Input } from '../../../components/ui/Input';
import { Pagination } from '../../../components/ui/Pagination';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Table } from '../../../components/ui/Table';

const PAGE_SIZE = 10;

function actionVariant(action) {
  if (action === AdminAuditAction.UserDeactivated) return 'danger';
  if (action === AdminAuditAction.PasswordReset || action === AdminAuditAction.RoleChanged) {
    return 'review';
  }
  if (action === AdminAuditAction.UserCreated || action === AdminAuditAction.UserActivated) {
    return 'answered';
  }
  return 'info';
}

export function AuditLogPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const action = searchParams.get('action') || '';
  const from = searchParams.get('from') || '';
  const to = searchParams.get('to') || '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);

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

  const fetchLogs = useCallback(
    async (signal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await adminAuditApi.getAuditLogs(
          { action, from, to, page, pageSize: PAGE_SIZE },
          { signal }
        );
        if (!signal?.aborted) setData(res);
      } catch (err) {
        if (!signal?.aborted) setError(err);
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [action, from, to, page]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchLogs(controller.signal);
    return () => controller.abort();
  }, [fetchLogs]);

  const pagination = usePagination({
    total: data.total,
    page,
    pageSize: PAGE_SIZE,
  });

  const columns = [
    {
      key: 'at',
      header: 'When',
      render: (row) => (
        <span className="font-mono text-xs text-on-surface-variant whitespace-nowrap">
          {formatPKTDateTime(row.at)}
        </span>
      ),
    },
    {
      key: 'actorName',
      header: 'Admin',
      render: (row) => <span className="font-medium text-on-surface">{row.actorName}</span>,
    },
    {
      key: 'action',
      header: 'Action',
      render: (row) => (
        <Badge variant={actionVariant(row.action)}>
          {AdminAuditActionLabels[row.action] || row.action}
        </Badge>
      ),
    },
    {
      key: 'targetName',
      header: 'Target',
      render: (row) => <span className="text-on-surface font-medium">{row.targetName}</span>,
    },
    {
      key: 'details',
      header: 'Details',
      render: (row) => <span className="text-xs text-on-surface-variant">{row.details}</span>,
    },
  ];

  return (
    <AppShell breadcrumbs={[{ label: 'Admin', to: '/admin' }, { label: 'Audit Log' }]}>
      <div className="space-y-6 pb-12">
        <div>
          <h1 className="text-2xl font-bold text-on-surface tracking-tight">Admin audit log</h1>
          <p className="text-sm text-on-surface-variant mt-1">Who changed what, and when.</p>
        </div>

        <Card padding="p-4" className="flex items-end gap-4">
          <div className="w-56">
            <Select
              label="Action"
              value={action}
              onChange={(e) => updateParams({ action: e.target.value, page: 1 })}
              options={[
                { value: '', label: 'All actions' },
                ...Object.values(AdminAuditAction).map((act) => ({
                  value: act,
                  label: AdminAuditActionLabels[act],
                })),
              ]}
            />
          </div>

          <div className="w-44">
            <Input
              label="From"
              type="date"
              value={from}
              onChange={(e) => updateParams({ from: e.target.value, page: 1 })}
            />
          </div>

          <div className="w-44">
            <Input
              label="To"
              type="date"
              value={to}
              onChange={(e) => updateParams({ to: e.target.value, page: 1 })}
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
            message={error.message || 'Could not load audit log.'}
            onRetry={() => fetchLogs()}
          />
        ) : data.items.length === 0 ? (
          <EmptyState
            icon={History}
            title="No audit events match your filters"
            actionLabel="Clear filters"
            onAction={() => updateParams({ action: '', from: '', to: '', page: 1 })}
          />
        ) : (
          <>
            <Table columns={columns} rows={data.items} keyField="id" caption="Admin audit log" />

            <div className="flex items-center justify-between pt-2">
              <div aria-live="polite" className="text-xs text-on-surface-variant font-mono">
                Showing {pagination.startItem}–{pagination.endItem} of {data.total} entries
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
