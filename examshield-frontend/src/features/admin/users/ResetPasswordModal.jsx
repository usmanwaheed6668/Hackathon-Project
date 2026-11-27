import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { adminUsersApi } from '../../../api/adminUsersApi';
import { useCopyToClipboard } from '../../../hooks/useCopyToClipboard';
import {
  evaluatePasswordStrength,
  generateTemporaryPassword,
} from '../../../hooks/usePasswordStrength';
import { Button } from '../../../components/ui/Button';
import { Checkbox } from '../../../components/ui/Checkbox';
import { Modal } from '../../../components/ui/Modal';
import { PasswordField } from '../../../components/ui/PasswordField';
import { StrengthMeter } from '../../../components/ui/StrengthMeter';

export function ResetPasswordModal({ open, user, onClose, onResetDone }) {
  const { copy } = useCopyToClipboard();
  const [temporaryPassword, setTemporaryPassword] = useState('');
  const [mustChangePassword, setMustChangePassword] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setTemporaryPassword(generateTemporaryPassword(12));
      setMustChangePassword(true);
      setError('');
    }
  }, [open]);

  const strength = evaluatePasswordStrength(temporaryPassword);

  const handleConfirm = async (e) => {
    e.preventDefault();
    if (!user || !strength.isValid || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await adminUsersApi.resetPassword(user.id, {
        temporaryPassword,
        mustChangePassword,
      });
      toast.success(`Password reset. Share it with ${user.fullName} securely.`);
      onResetDone?.();
      onClose();
    } catch (err) {
      setError(err?.message || 'Unable to reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Reset password"
      maxWidth="max-w-[440px]"
      closeOnBackdrop={!submitting}
    >
      <form onSubmit={handleConfirm} className="space-y-4">
        <div className="bg-surface-container-low rounded-lg p-3 text-sm">
          <div className="font-semibold text-on-surface">{user?.fullName}</div>
          <div className="text-xs text-on-surface-variant">{user?.email}</div>
        </div>

        <div className="space-y-2">
          <PasswordField
            label="Temporary password"
            value={temporaryPassword}
            onChange={(e) => setTemporaryPassword(e.target.value)}
            onGenerate={() => setTemporaryPassword(generateTemporaryPassword(12))}
            onCopy={(val) => copy(val, 'Temporary password copied')}
            disabled={submitting}
          />
          <StrengthMeter password={temporaryPassword} />
        </div>

        <Checkbox
          checked={mustChangePassword}
          onChange={setMustChangePassword}
          label="Require password change on next sign-in"
          disabled={submitting}
        />

        {error && (
          <div className="rounded-lg bg-danger-bg border border-danger-border p-3 text-xs text-danger">
            {error}
          </div>
        )}

        <div className="pt-2 flex items-center justify-end gap-3">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting} disabled={!strength.isValid}>
            Confirm reset
          </Button>
        </div>
      </form>
    </Modal>
  );
}
