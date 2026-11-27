import React, { useEffect, useState } from 'react';
import { CheckCircle2, Copy } from 'lucide-react';
import toast from 'react-hot-toast';
import { adminUsersApi } from '../../../api/adminUsersApi';
import { useCopyToClipboard } from '../../../hooks/useCopyToClipboard';
import {
  evaluatePasswordStrength,
  generateTemporaryPassword,
} from '../../../hooks/usePasswordStrength';
import { Role } from '../../../utils/constants';
import { Button } from '../../../components/ui/Button';
import { Checkbox } from '../../../components/ui/Checkbox';
import { Drawer } from '../../../components/ui/Drawer';
import { Input } from '../../../components/ui/Input';
import { PasswordField } from '../../../components/ui/PasswordField';
import { Select } from '../../../components/ui/Select';
import { StrengthMeter } from '../../../components/ui/StrengthMeter';

const ROLE_HELPERS = {
  [Role.Candidate]: 'Can attempt assigned exams, view own results, and submit disputes.',
  [Role.Examiner]: 'Can author exams, manage question banks, and grade written responses.',
  [Role.Admin]: 'Full access to user management, read-only exam oversight, and audit logs.',
};

export function CreateUserDrawer({ open, onClose, onCreated }) {
  const { copy } = useCopyToClipboard();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState(Role.Candidate);
  const [temporaryPassword, setTemporaryPassword] = useState('');
  const [mustChangePassword, setMustChangePassword] = useState(true);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [createdResult, setCreatedResult] = useState(null);

  useEffect(() => {
    if (open) {
      setFullName('');
      setEmail('');
      setRole(Role.Candidate);
      setTemporaryPassword(generateTemporaryPassword(12));
      setMustChangePassword(true);
      setFieldErrors({});
      setCreatedResult(null);
    }
  }, [open]);

  const strength = evaluatePasswordStrength(temporaryPassword);

  const validate = () => {
    const errs = {};
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      errs.fullName = 'Full name must be between 2 and 100 characters.';
    }
    if (!trimmedEmail || trimmedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errs.email = 'Enter a valid email address.';
    }
    if (!strength.isValid) {
      errs.temporaryPassword = 'Password must be at least 8 characters with upper, lower, digit, and symbol.';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const isFormValid =
    fullName.trim().length >= 2 &&
    fullName.trim().length <= 100 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) &&
    strength.isValid;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting || !validate()) return;

    setSubmitting(true);
    try {
      const user = await adminUsersApi.createUser({
        fullName: fullName.trim(),
        email: email.trim(),
        role,
        temporaryPassword,
        mustChangePassword,
      });
      toast.success('User created');
      setCreatedResult({ user, temporaryPassword });
      onCreated?.();
    } catch (err) {
      if (err?.errors) {
        const mapped = {};
        for (const [k, msgs] of Object.entries(err.errors)) {
          mapped[k] = Array.isArray(msgs) ? msgs[0] : msgs;
        }
        setFieldErrors(mapped);
      } else if (err?.code === 'EmailTaken') {
        setFieldErrors({ email: err.message || 'This email is already taken.' });
      } else {
        toast.error(err?.message || 'Could not create user');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={createdResult ? 'User Created' : 'Create New User'}
      subtitle={createdResult ? undefined : 'Provision a new ExamShield account with a temporary password.'}
      width="w-[480px]"
    >
      {createdResult ? (
        <div className="space-y-5">
          <div className="rounded-xl bg-answered-bg border border-answered-border p-4 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-answered shrink-0 mt-0.5" strokeWidth={1.5} />
            <div className="text-sm text-answered">
              <div className="font-semibold">Account created for {createdResult.user.fullName}</div>
              <p className="mt-1 text-xs">
                Share the temporary password with {createdResult.user.fullName} securely. It will not be shown again.
              </p>
            </div>
          </div>

          <div className="bg-surface-container-low rounded-xl border border-border-subtle p-4 space-y-3">
            <div className="text-xs text-on-surface-variant">Temporary Password</div>
            <div className="flex items-center justify-between gap-2 bg-surface-container-lowest border border-border-subtle rounded-lg px-3 py-2.5">
              <code className="font-mono text-sm font-semibold text-on-surface">
                {createdResult.temporaryPassword}
              </code>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => copy(createdResult.temporaryPassword, 'Temporary password copied')}
              >
                <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />
                Copy
              </Button>
            </div>
          </div>

          <Button className="w-full" onClick={onClose}>
            Done
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Input
            label="Full name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            error={fieldErrors.fullName}
            placeholder="e.g. Dr. Ayesha Tariq"
            disabled={submitting}
          />

          <Input
            label="Email address"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={fieldErrors.email}
            placeholder="name@examshield.test"
            disabled={submitting}
          />

          <Select
            label="Role"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            hint={ROLE_HELPERS[role]}
            disabled={submitting}
            options={[
              { value: Role.Candidate, label: 'Candidate' },
              { value: Role.Examiner, label: 'Examiner' },
              { value: Role.Admin, label: 'Admin' },
            ]}
          />

          <div className="space-y-2">
            <PasswordField
              label="Temporary password"
              value={temporaryPassword}
              onChange={(e) => setTemporaryPassword(e.target.value)}
              error={fieldErrors.temporaryPassword}
              onGenerate={() => setTemporaryPassword(generateTemporaryPassword(12))}
              onCopy={(val) => copy(val, 'Temporary password copied')}
              disabled={submitting}
            />
            <StrengthMeter password={temporaryPassword} />
          </div>

          <Checkbox
            checked={mustChangePassword}
            onChange={setMustChangePassword}
            label="Require password change on first sign-in"
            disabled={submitting}
          />

          <div className="pt-4 border-t border-border-subtle flex items-center justify-end gap-3">
            <Button variant="secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting} disabled={!isFormValid}>
              Create user
            </Button>
          </div>
        </form>
      )}
    </Drawer>
  );
}
