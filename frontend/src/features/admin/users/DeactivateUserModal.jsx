import React, { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';
import { adminUsersApi } from '../../../api/adminUsersApi';
import { Button } from '../../../components/ui/Button';
import { Modal } from '../../../components/ui/Modal';
import { Skeleton } from '../../../components/ui/Skeleton';

export function DeactivateUserModal({ open, user, onClose, onDeactivated }) {
  const [impact, setImpact] = useState(null);
  const [loadingImpact, setLoadingImpact] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !user) return;
    const controller = new AbortController();
    setLoadingImpact(true);
    setError('');
    adminUsersApi
      .getUserDetail(user.id, { signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) setImpact(res.impact || {});
      })
      .catch(() => {
        if (!controller.signal.aborted) setImpact({ inProgressAttempts: 0, upcomingEnrollments: 0 });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingImpact(false);
      });
    return () => controller.abort();
  }, [open, user]);

  const handleDeactivate = async () => {
    if (!user || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await adminUsersApi.deactivateUser(user.id);
      toast.success(`${user.fullName} deactivated`);
      onDeactivated?.();
      onClose();
    } catch (err) {
      const msg = err?.message || 'Unable to deactivate user.';
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Deactivate ${user?.fullName || 'user'}?`}
      maxWidth="max-w-[420px]"
      closeOnBackdrop={!submitting}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleDeactivate} loading={submitting}>
            Deactivate user
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-on-surface-variant leading-relaxed">
          They will no longer be able to sign in, and their current sessions stop working.
        </p>

        {loadingImpact ? (
          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-surface-container-low border border-border-subtle p-3">
              <div className="text-xs text-on-surface-variant">In-progress attempts</div>
              <div className="font-mono text-xl font-bold text-on-surface mt-1">
                {impact?.inProgressAttempts || 0}
              </div>
            </div>
            <div className="rounded-lg bg-surface-container-low border border-border-subtle p-3">
              <div className="text-xs text-on-surface-variant">Upcoming exams</div>
              <div className="font-mono text-xl font-bold text-on-surface mt-1">
                {impact?.upcomingEnrollments || 0}
              </div>
            </div>
          </div>
        )}

        {(impact?.inProgressAttempts || 0) > 0 && (
          <div className="rounded-lg bg-review-bg border border-review-border p-3 flex items-start gap-2 text-xs text-review">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
            <span>
              Attempts already in progress end at their normal deadline; answers saved so far are kept.
            </span>
          </div>
        )}

        {error && (
          <div className="rounded-lg bg-danger-bg border border-danger-border p-3 text-xs text-danger">
            {error}
          </div>
        )}
      </div>
    </Modal>
  );
}
