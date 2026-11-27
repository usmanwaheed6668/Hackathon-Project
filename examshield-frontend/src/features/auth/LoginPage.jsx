import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  EyeOff,
  Shield,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { authApi } from '../../api/authApi';
import { useAuth } from '../../context/AuthContext';
import { Role } from '../../utils/constants';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';

const DEMO_ACCOUNTS = [
  { label: 'Ali Raza (Fresh Available + Result)', email: 'ali.candidate@examshield.test', role: 'Candidate' },
  { label: 'Hamza Khan (Resume + Open Dispute)', email: 'hamza.candidate@examshield.test', role: 'Candidate' },
  { label: 'Fatima Noor (Accepted Dispute + Audit)', email: 'fatima.candidate@examshield.test', role: 'Candidate' },
  { label: 'Ayesha Siddiqui (Result Pending)', email: 'ayesha.candidate@examshield.test', role: 'Candidate' },
  { label: 'Bilal Ahmed (Empty State)', email: 'bilal.candidate@examshield.test', role: 'Candidate' },
  { label: 'Dr. Imran Qureshi', email: 'examiner@examshield.test', role: 'Examiner' },
  { label: 'Dr. Tariq Mahmood', email: 'admin@examshield.test', role: 'Admin' },
];

export function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [pending, setPending] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);

  const validate = () => {
    const errs = {};
    if (!email.trim()) {
      errs.email = 'Email is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errs.email = 'Enter a valid email address.';
    }
    if (!password) {
      errs.password = 'Password is required.';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!validate()) return;

    setPending(true);
    try {
      const data = await authApi.login({ email: email.trim(), password });
      login(data);
      toast.success(`Welcome back, ${data.user.fullName}`);
      if (data.mustChangePassword) {
        navigate('/change-password', { replace: true });
      } else if (data.user.role === Role.Candidate) {
        navigate('/candidate', { replace: true });
      } else if (data.user.role === Role.Examiner) {
        navigate('/examiner', { replace: true });
      } else {
        navigate('/admin', { replace: true });
      }
    } catch (err) {
      setFormError(err?.message || 'Invalid email or password');
    } finally {
      setPending(false);
    }
  };

  const fillDemo = (demoEmail) => {
    setEmail(demoEmail);
    setPassword('Demo@123');
    setFieldErrors({});
    setFormError('');
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-surface">
      {/* Left 40% Panel */}
      <div className="w-full lg:w-[40%] bg-inverse-surface text-inverse-on-surface p-6 sm:p-10 lg:p-14 flex flex-col justify-between select-none">
        <div className="space-y-10">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center text-white">
              <Shield className="w-5 h-5" strokeWidth={1.5} />
            </div>
            <span className="text-xl font-bold text-white tracking-tight">ExamShield</span>
          </div>

          <div className="space-y-4">
            <h1 className="text-[32px] leading-[40px] font-bold text-white tracking-tight">
              Fair exams, even when the network isn't.
            </h1>
            <p className="text-base text-surface-dim leading-relaxed max-w-md">
              Reliable online assessments designed for university classrooms and real-world connectivity conditions.
            </p>
          </div>
        </div>

        <div className="space-y-6 my-auto py-10">
          <div className="flex items-start gap-4">
            <div className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center shrink-0 text-primary-tint">
              <Clock className="w-5 h-5" strokeWidth={1.5} />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">Server-timed attempts</h2>
              <p className="text-xs text-surface-dim mt-0.5 leading-relaxed">
                Your countdown is anchored to the server clock so local clock drift never penalizes you.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-4">
            <div className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center shrink-0 text-primary-tint">
              <WifiOff className="w-5 h-5" strokeWidth={1.5} />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">Offline-safe answers</h2>
              <p className="text-xs text-surface-dim mt-0.5 leading-relaxed">
                Responses are saved continuously and queued locally on your device during brief disconnects.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-4">
            <div className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center shrink-0 text-primary-tint">
              <ShieldCheck className="w-5 h-5" strokeWidth={1.5} />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">Verifiable results</h2>
              <p className="text-xs text-surface-dim mt-0.5 leading-relaxed">
                Published score reports include a verification code and transparent question-level review.
              </p>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-white/10 flex items-center justify-between text-xs text-surface-dim">
          <span>ExamShield Candidate Portal</span>
          <Link to="/verify" className="text-primary-tint hover:underline">
            Verify a result report
          </Link>
        </div>
      </div>

      {/* Right 60% Panel */}
      <div className="w-full lg:w-[60%] bg-surface flex flex-col items-center justify-center p-6 sm:p-10 lg:p-12">
        <div className="w-full max-w-[420px] space-y-5">
          <div className="bg-surface-container-lowest rounded-xl border border-border-subtle shadow-[var(--shadow-card)] p-8">
            <div className="mb-6">
              <h2 className="text-2xl font-semibold text-on-surface tracking-tight">Sign in</h2>
              <p className="text-sm text-on-surface-variant mt-1">
                Enter your university ExamShield credentials to continue.
              </p>
            </div>

            {formError && (
              <div
                role="alert"
                className="mb-5 rounded-lg bg-danger-bg border border-danger-border px-3.5 py-2.5 flex items-center gap-2.5 text-sm text-danger"
              >
                <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <Input
                label="Email address"
                type="email"
                placeholder="name@examshield.test"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={fieldErrors.email}
                autoComplete="email"
                disabled={pending}
              />

              <Input
                label="Password"
                type={showPassword ? 'text' : 'password'}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={fieldErrors.password}
                autoComplete="current-password"
                disabled={pending}
                rightElement={
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="text-on-surface-variant hover:text-on-surface p-1 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" strokeWidth={1.5} />
                    ) : (
                      <Eye className="w-4 h-4" strokeWidth={1.5} />
                    )}
                  </button>
                }
              />

              <Button type="submit" loading={pending} className="w-full h-11 mt-2">
                Sign in
              </Button>
            </form>
          </div>

          {/* Demo Accounts Accordion */}
          <div className="bg-surface-container-lowest rounded-xl border border-border-subtle overflow-hidden">
            <button
              type="button"
              onClick={() => setDemoOpen((o) => !o)}
              className="w-full px-5 py-3 flex items-center justify-between text-xs font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low transition-colors cursor-pointer"
            >
              <span>Demo accounts (password: Demo@123)</span>
              {demoOpen ? (
                <ChevronUp className="w-4 h-4" strokeWidth={1.5} />
              ) : (
                <ChevronDown className="w-4 h-4" strokeWidth={1.5} />
              )}
            </button>

            {demoOpen && (
              <div className="border-t border-border-subtle divide-y divide-border-subtle max-h-60 overflow-y-auto">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => fillDemo(acc.email)}
                    className="w-full px-5 py-2.5 text-left hover:bg-surface-container-low flex items-center justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <div>
                      <div className="text-xs font-medium text-on-surface">{acc.label}</div>
                      <div className="font-mono text-[11px] text-on-surface-variant">{acc.email}</div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-surface-container text-on-surface-variant">
                      {acc.role}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
