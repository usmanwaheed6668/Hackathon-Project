import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Upload, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { adminUsersApi } from '../../../api/adminUsersApi';
import { useAuth } from '../../../context/AuthContext';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import { usePagination } from '../../../hooks/usePagination';
import { AppShell } from '../../../components/layout/AppShell';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { Pagination } from '../../../components/ui/Pagination';
import { Skeleton } from '../../../components/ui/Skeleton';
import { ActivateUserDialog } from './ActivateUserDialog';
import { CreateUserDrawer } from './CreateUserDrawer';
import { DeactivateUserModal } from './DeactivateUserModal';
import { EditUserDrawer } from './EditUserDrawer';
import { ImportUsersDrawer } from './ImportUsersDrawer';
import { ResetPasswordModal } from './ResetPasswordModal';
import { UserFilters } from './UserFilters';
import { UserTable } from './UserTable';

const PAGE_SIZE = 10;

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const search = searchParams.get('search') || '';
  const role = searchParams.get('role') || '';
  const activeOnly = searchParams.get('activeOnly') === 'true';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const editUserId = searchParams.get('user') || null;

  const debouncedSearch = useDebouncedValue(search, 400);

  const [data, setData] = useState({ items: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [exporting, setExporting] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [resetUser, setResetUser] = useState(null);
  const [deactivateUser, setDeactivateUser] = useState(null);
  const [activateUser, setActivateUser] = useState(null);
  const [activating, setActivating] = useState(false);

  const updateParams = useCallback(
    (updates) => {
      const next = new URLSearchParams(searchParams);
      for (const [k, v] of Object.entries(updates)) {
        if (v === '' || v === null || v === undefined || v === false) {
          next.delete(k);
        } else {
          next.set(k, String(v));
        }
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const fetchUsers = useCallback(
    async (signal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await adminUsersApi.getUsers(
          {
            search: debouncedSearch,
            role,
            activeOnly,
            page,
            pageSize: PAGE_SIZE,
          },
          { signal }
        );
        if (signal?.aborted) return;
        if (res.items.length === 0 && page > 1 && res.total > 0) {
          updateParams({ page: page - 1 });
          return;
        }
        setData(res);
      } catch (err) {
        if (signal?.aborted) return;
        setError(err);
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [debouncedSearch, role, activeOnly, page, updateParams]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchUsers(controller.signal);
    return () => controller.abort();
  }, [fetchUsers]);

  const pagination = usePagination({
    total: data.total,
    page,
    pageSize: PAGE_SIZE,
  });

  const handleExportCsv = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const { blob, filename } = await adminUsersApi.exportUsers({
        search: debouncedSearch,
        role,
        activeOnly,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('Users exported');
    } catch (err) {
      toast.error(err?.message || 'Failed to export CSV');
    } finally {
      setExporting(false);
    }
  };

  const handleActivateConfirm = async () => {
    if (!activateUser || activating) return;
    setActivating(true);
    try {
      await adminUsersApi.activateUser(activateUser.id);
      toast.success(`${activateUser.fullName} activated`);
      setActivateUser(null);
      fetchUsers();
    } catch (err) {
      toast.error(err?.message || 'Failed to activate user');
    } finally {
      setActivating(false);
    }
  };

  return (
    <AppShell breadcrumbs={[{ label: 'Admin', to: '/admin' }, { label: 'Users' }]}>
      <div className="space-y-6 pb-12">
        {/* Header */}
        <div className="flex items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-on-surface tracking-tight">Users</h1>
              <Badge variant="primary" className="font-mono">
                {data.total}
              </Badge>
            </div>
            <p className="text-sm text-on-surface-variant mt-1">
              Manage roles, registrations and sign-in access.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <Button variant="secondary" onClick={() => setImportOpen(true)}>
              <Upload className="w-4 h-4" strokeWidth={1.5} />
              Import users
            </Button>
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="w-4 h-4" strokeWidth={1.5} />
              New user
            </Button>
          </div>
        </div>

        <UserFilters
          search={search}
          onSearchChange={(val) => updateParams({ search: val, page: 1 })}
          role={role}
          onRoleChange={(val) => updateParams({ role: val, page: 1 })}
          activeOnly={activeOnly}
          onActiveOnlyChange={(val) => updateParams({ activeOnly: val ? 'true' : '', page: 1 })}
          onExportCsv={handleExportCsv}
          exporting={exporting}
        />

        {loading ? (
          <div className="bg-surface-container-lowest rounded-xl border border-border-subtle p-4 space-y-3">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="grid grid-cols-12 gap-4 items-center py-2">
                <Skeleton className="col-span-3 h-5" />
                <Skeleton className="col-span-3 h-5" />
                <Skeleton className="col-span-2 h-5" />
                <Skeleton className="col-span-2 h-5" />
                <Skeleton className="col-span-2 h-5" />
              </div>
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error.message || 'Could not load users.'} onRetry={() => fetchUsers()} />
        ) : data.items.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No users match your filters"
            description="Try adjusting your search query, role filter, or active status toggle."
            actionLabel="Clear filters"
            onAction={() => updateParams({ search: '', role: '', activeOnly: '', page: 1 })}
          />
        ) : (
          <>
            <UserTable
              users={data.items}
              currentUserId={currentUser?.id}
              onEdit={(u) => updateParams({ user: u.id })}
              onResetPassword={(u) => setResetUser(u)}
              onToggleStatus={(u) => (u.isActive ? setDeactivateUser(u) : setActivateUser(u))}
            />

            <div className="flex items-center justify-between pt-2">
              <div aria-live="polite" className="text-xs text-on-surface-variant font-mono">
                Showing {pagination.startItem}–{pagination.endItem} of {data.total} users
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

      <CreateUserDrawer
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => fetchUsers()}
      />

      <ImportUsersDrawer
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={() => fetchUsers()}
      />

      <EditUserDrawer
        open={Boolean(editUserId)}
        userId={editUserId}
        currentUserId={currentUser?.id}
        onClose={() => updateParams({ user: null })}
        onSaved={() => fetchUsers()}
      />

      <ResetPasswordModal
        open={Boolean(resetUser)}
        user={resetUser}
        onClose={() => setResetUser(null)}
        onResetDone={() => fetchUsers()}
      />

      <DeactivateUserModal
        open={Boolean(deactivateUser)}
        user={deactivateUser}
        onClose={() => setDeactivateUser(null)}
        onDeactivated={() => fetchUsers()}
      />

      <ActivateUserDialog
        open={Boolean(activateUser)}
        user={activateUser}
        onClose={() => setActivateUser(null)}
        onConfirm={handleActivateConfirm}
        loading={activating}
      />
    </AppShell>
  );
}
