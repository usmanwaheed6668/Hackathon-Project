import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Search, Shield, ShieldCheck, XCircle } from 'lucide-react';
import { reportsApi } from '../../api/reportsApi';
import { formatPKTDateTime } from '../../utils/formatters';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';

function formatVerificationCode(raw) {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
  const parts = [];
  for (let i = 0; i < cleaned.length; i += 4) {
    parts.push(cleaned.slice(i, i + 4));
  }
  return parts.join('-');
}

export function VerifyReportPage() {
  const { code: routeCode } = useParams();
  const [code, setCode] = useState(routeCode ? formatVerificationCode(routeCode) : '');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const runVerify = useCallback(async (targetCode) => {
    const clean = (targetCode || '').trim();
    if (!clean) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const res = await reportsApi.verifyCode(clean);
      setResult(res);
    } catch (err) {
      if (err?.status === 429) {
        setError('Too many verification requests. Please wait a moment and try again.');
      } else {
        setError(err?.message || 'Unable to verify code right now.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (routeCode) {
      const formatted = formatVerificationCode(routeCode);
      setCode(formatted);
      runVerify(formatted);
    }
  }, [routeCode, runVerify]);

  const handleSubmit = (e) => {
    e.preventDefault();
    runVerify(code);
  };

  return (
    <div className="min-h-screen bg-surface flex flex-col">
      <header className="h-14 bg-surface-container-lowest border-b border-border-subtle px-8 flex items-center justify-between">
        <Link to="/login" className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center text-on-primary">
            <Shield className="w-4 h-4" strokeWidth={1.5} />
          </div>
          <span className="text-base font-bold text-on-surface">ExamShield</span>
        </Link>
        <Link to="/login" className="text-sm font-medium text-primary hover:underline">
          Sign in
        </Link>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center p-8">
        <div className="w-full max-w-lg space-y-6">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-xl bg-primary-tint text-primary flex items-center justify-center mx-auto">
              <ShieldCheck className="w-6 h-6" strokeWidth={1.5} />
            </div>
            <h1 className="text-2xl font-bold text-on-surface">Verify Result Report</h1>
            <p className="text-sm text-on-surface-variant">
              Enter the 12-character verification code printed on an ExamShield PDF report.
            </p>
          </div>

          <Card>
            <form onSubmit={handleSubmit} className="flex gap-3">
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(formatVerificationCode(e.target.value))}
                placeholder="XXXX-XXXX-XXXX"
                aria-label="Verification code"
                className="flex-1 rounded-lg bg-surface-container-lowest border border-border-subtle px-4 py-2.5 font-mono text-base tracking-widest text-on-surface placeholder:text-unanswered focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
              <Button type="submit" loading={loading} disabled={code.length < 14}>
                <Search className="w-4 h-4" strokeWidth={1.5} />
                Verify
              </Button>
            </form>
          </Card>

          {error && (
            <Card className="border-danger-border bg-danger-bg/40 flex items-center gap-3 text-sm text-danger">
              <AlertCircle className="w-5 h-5 shrink-0" strokeWidth={1.5} />
              <span>{error}</span>
            </Card>
          )}

          {result && result.valid && (
            <Card className="border-answered-border space-y-4">
              <div className="flex items-center gap-2.5 text-answered">
                <CheckCircle2 className="w-5 h-5" strokeWidth={1.5} />
                <span className="font-semibold text-base">Valid Report</span>
              </div>

              <div className="bg-surface-container-low rounded-lg p-4 space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">Assessment</span>
                  <span className="font-medium text-on-surface">{result.examTitle}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">Candidate Initials</span>
                  <span className="font-mono font-semibold text-on-surface">
                    {result.candidateInitials}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">Score Percentage</span>
                  <span className="font-mono font-bold text-primary">
                    {Number(result.percentage).toFixed(2)}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">Issued Date</span>
                  <span className="text-on-surface">{formatPKTDateTime(result.issuedAt)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">Issued By</span>
                  <span className="font-medium text-on-surface">{result.issuedBy}</span>
                </div>
              </div>

              <p className="text-xs text-on-surface-variant text-center">
                No other personal data is shown.
              </p>
            </Card>
          )}

          {result && !result.valid && (
            <Card className="border-danger-border bg-danger-bg/30 space-y-2">
              <div className="flex items-center gap-2.5 text-danger">
                <XCircle className="w-5 h-5" strokeWidth={1.5} />
                <span className="font-semibold text-base">
                  {result.reason === 'Revoked' ? 'Report Revoked' : 'Report Not Found'}
                </span>
              </div>
              <p className="text-sm text-on-surface-variant">
                {result.reason === 'Revoked'
                  ? 'This report was superseded by a subsequent score update and is no longer valid.'
                  : 'No report matches this verification code. Check the code and try again.'}
              </p>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
}
