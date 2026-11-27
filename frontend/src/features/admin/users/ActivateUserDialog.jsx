import React from 'react';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';

export function ActivateUserDialog({
  open,
  user,
  onClose,
  onConfirm,
  loading = false,
}) {
  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      onConfirm={onConfirm}
      loading={loading}
      title={`Activate ${user?.fullName || 'user'}?`}
      message={`Re-enabling ${user?.email || 'this account'} will allow them to sign in to ExamShield again.`}
      confirmLabel="Activate user"
      variant="primary"
    />
  );
}
