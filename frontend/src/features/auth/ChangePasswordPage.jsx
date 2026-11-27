import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Shield } from 'lucide-react';
import toast from 'react-hot-toast';
import { authApi } from '../../api/authApi';
import { useAuth } from '../../context/AuthContext';
import { evaluatePasswordStrength } from '../../hooks/usePasswordStrength';
import { Role } from '../../utils/constants';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { PasswordField } from '../../components/ui/PasswordField';
import { StrengthMeter } from '../../components/ui/StrengthMeter';

export function ChangePasswordPage() {
  const navigate = useNavigate();
  const { user, clearMustChangePassword } = useAuth();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const strength = evaluatePasswordStrength(newPassword);
  const matches = newPassword && newPassword === confirmPassword;
  const canSubmit = currentPassword.length > 0 && strength.isValid && matches && !submitting;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError('');
    try {
      await authApi.changePassword({ currentPassword, newPassword });
      clearMustChangePassword();
      toast.success('Password updated');
      if (user?.role === Role.Admin) {
        navigate('/admin', { replace: true });
      } else if (user?.role === Role.Examiner) {
        navigate('/examiner', { replace: true });
      } else {
        navigate('/candidate', { replace: true });
      }
    } catch (err) {
      setError(err?.message || 'Unable to change password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface flex items-center justify-center p-8">
      <Card className="w-full max-w-[440px] space-y-6" padding="p-8">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center text-on-primary">
            <Shield className="w-5 h-5" strokeWidth={1.5} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-on-surface">Change password</h1>
            <p className="text-xs text-on-surface-variant">
              Set a new password for {user?.email}
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg bg-danger-bg border border-danger-border px-3.5 py-2.5 flex items-center gap-2 text-xs text-danger"
          >
            <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <PasswordField
            label="Current password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            disabled={submitting}
          />

          <div className="space-y-2">
            <PasswordField
              label="New password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={submitting}
            />
            <StrengthMeter password={newPassword} />
          </div>

          <PasswordField
            label="Confirm new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            error={
              confirmPassword && !matches ? 'Passwords do not match.' : undefined
            }
            disabled={submitting}
          />

          <Button type="submit" className="w-full h-11" loading={submitting} disabled={!canSubmit}>
            Update password
          </Button>
        </form>
      </Card>
    </div>
  );
}
