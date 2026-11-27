import React, { useEffect, useState } from 'react';
import { AlertTriangle, Lock } from 'lucide-react';
import toast from 'react-hot-toast';
import { adminUsersApi } from '../../../api/adminUsersApi';
import { Role } from '../../../utils/constants';
import { formatPKTDate, getInitials } from '../../../utils/formatters';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Drawer } from '../../../components/ui/Drawer';
import { ErrorState } from '../../../components/ui/ErrorState';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Switch } from '../../../components/ui/Switch';

export function EditUserDrawer({ open, userId, currentUserId, onClose, onSaved }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState(Role.Candidate);
  const [isActive, setIsActive] = useState(true);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadDetail = async (signal) => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    setServerError('');
    setFieldErrors({});
    try {
      const res = await adminUsersApi.getUserDetail(userId, { signal });
      if (signal?.aborted) return;
      setDetail(res);
      setFullName(res.fullName);
      setRole(res.role);
      setIsActive(res.isActive);
    } catch (err) {
      if (signal?.aborted) return;
      setError(err);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    if (!open || !userId) return;
    const controller = new AbortController();
    loadDetail(controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, userId]);

  const isSelf = detail?.id === currentUserId;
  const isDirty =
    detail &&
    (fullName.trim() !== detail.fullName ||
      role !== detail.role ||
      isActive !== detail.isActive);
  const roleChanged = detail && role !== detail.role;
  const isValid = fullName.trim().length >= 2 && fullName.trim().length <= 100;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isDirty || !isValid || saving) return;

    setSaving(true);
    setServerError('');
    setFieldErrors({});
    try {
      await adminUsersApi.updateUser(detail.id, {
        fullName: fullName.trim(),
        role,
        isActive,
      });
      toast.success('User updated');
      onSaved?.();
      onClose();
    } catch (err) {
      if (err?.errors) {
        const mapped = {};
        for (const [k, msgs] of Object.entries(err.errors)) {
          mapped[k] = Array.isArray(msgs) ? msgs[0] : msgs;
        }
        setFieldErrors(mapped);
      } else {
        setServerError(err?.message || 'Unable to save changes.');
        toast.error(err?.message || 'Unable to save changes.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={detail ? `Edit user: ${detail.fullName}` : 'Edit user'}
      width="w-[480px]"
    >
      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : error ? (
        <ErrorState message={error.message} onRetry={() => loadDetail()} />
      ) : detail ? (
        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <div className="flex items-center gap-3 pb-4 border-b border-border-subtle">
            <div className="w-11 h-11 rounded-full bg-surface-container text-on-surface font-mono text-sm font-semibold flex items-center justify-center shrink-0">
              {getInitials(detail.fullName)}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-on-surface">{detail.fullName}</span>
                <Badge variant="primary">{detail.role}</Badge>
              </div>
              <div className="text-xs text-on-surface-variant mt-0.5">
                Joined {formatPKTDate(detail.createdAt)}
              </div>
            </div>
          </div>

          <Input
            label="Email address"
            value={detail.email}
            disabled
            hint="Email can't be changed."
            rightElement={<Lock className="w-4 h-4 text-on-surface-variant" strokeWidth={1.5} />}
          />

          <Input
            label="Full name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            error={fieldErrors.fullName}
            disabled={saving}
          />

          <Select
            label="Role"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            disabled={saving || isSelf}
            hint={isSelf ? 'You cannot change your own role.' : undefined}
            options={[
              { value: Role.Candidate, label: 'Candidate' },
              { value: Role.Examiner, label: 'Examiner' },
              { value: Role.Admin, label: 'Admin' },
            ]}
          />

          <div className="flex items-center justify-between p-3.5 rounded-lg bg-surface-container-low border border-border-subtle">
            <div>
              <div className="text-sm font-medium text-on-surface">Account status</div>
              <div className="text-xs text-on-surface-variant">
                {isActive ? 'Active (enabled)' : 'Disabled'}
              </div>
            </div>
            <Switch
              checked={isActive}
              onChange={setIsActive}
              disabled={saving || isSelf}
              ariaLabel="Account active status"
            />
          </div>

          {isSelf && (
            <p className="text-xs text-on-surface-variant">
              Role and status controls are locked for your own account to prevent accidental lockout.
            </p>
          )}

          {roleChanged && (
            <div className="rounded-lg bg-review-bg border border-review-border p-3.5 flex items-start gap-2.5 text-xs text-review">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
              <div>
                <div className="font-semibold">Privilege modification notice</div>
                <p className="mt-0.5">
                  This user has {detail.impact?.inProgressAttempts || 0} in-progress attempts and owns{' '}
                  {detail.impact?.ownedOpenExams || 0} open exams.
                </p>
              </div>
            </div>
          )}

          {serverError && (
            <div
              role="alert"
              className="rounded-lg bg-danger-bg border border-danger-border p-3 text-xs text-danger"
            >
              {serverError}
            </div>
          )}

          <div className="pt-4 border-t border-border-subtle flex items-center justify-end gap-3">
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" loading={saving} disabled={!isDirty || !isValid}>
              Save changes
            </Button>
          </div>
        </form>
      ) : null}
    </Drawer>
  );
}
