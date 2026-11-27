import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Clock,
  Download,
  History,
  MessageSquareWarning,
  Send,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { disputesApi } from '../../api/disputesApi';
import { reportsApi } from '../../api/reportsApi';
import { resultsApi } from '../../api/resultsApi';
import { useApi } from '../../hooks/useApi';
import {
  DisputeCategory,
  DisputeCategoryLabels,
  DisputeStatus,
  QuestionType,
} from '../../utils/constants';
import { formatCountdown, formatPKTDateTime } from '../../utils/formatters';
import { AppShell } from '../../components/layout/AppShell';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ErrorState } from '../../components/ui/ErrorState';
import { SafeInlineCode } from '../../components/ui/SafeInlineCode';
import { Skeleton } from '../../components/ui/Skeleton';

export function ResultDetailPage() {
  const { attemptId } = useParams();
  const navigate = useNavigate();

  const [downloading, setDownloading] = useState(false);
  const [selectedQuestionId, setSelectedQuestionId] = useState('');
  const [category, setCategory] = useState(DisputeCategory.GradingError);
  const [reason, setReason] = useState('');
  const [submittingDispute, setSubmittingDispute] = useState(false);
  const [windowLeftSec, setWindowLeftSec] = useState(0);

  const { data, loading, error, refetch } = useApi(
    async () => {
      const [detail, audit] = await Promise.all([
        resultsApi.getResultDetail(attemptId),
        resultsApi.getAttemptAudit(attemptId).catch(() => []),
      ]);
      return { detail, audit: audit || [] };
    },
    { immediate: true, deps: [attemptId] }
  );

  const detail = data?.detail;
  const audit = data?.audit || [];

  useEffect(() => {
    if (detail?.breakdown?.length && !selectedQuestionId) {
      setSelectedQuestionId(detail.breakdown[0].attemptQuestionId);
    }
  }, [detail, selectedQuestionId]);

  useEffect(() => {
    if (!detail?.disputeWindowEndsAt) return;
    const tick = () => {
      const rem = Math.max(0, Math.floor((Date.parse(detail.disputeWindowEndsAt) - Date.now()) / 1000));
      setWindowLeftSec(rem);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [detail?.disputeWindowEndsAt]);

  const handleDownloadPdf = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const { blob, filename } = await reportsApi.downloadReportPdf(attemptId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('Report downloaded');
    } catch (err) {
      toast.error(err?.message || 'Could not download report');
    } finally {
      setDownloading(false);
    }
  };

  const handleDisputeSubmit = async (e) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < 20 || trimmed.length > 1000) {
      toast.error('Reason must be between 20 and 1000 characters.');
      return;
    }
    setSubmittingDispute(true);
    try {
      await disputesApi.createDispute(attemptId, {
        attemptQuestionId: selectedQuestionId,
        category,
        reason: trimmed,
      });
      toast.success('Dispute submitted for examiner review');
      setReason('');
      refetch();
    } catch (err) {
      toast.error(err?.message || 'Could not submit dispute');
    } finally {
      setSubmittingDispute(false);
    }
  };

  const disputeBadgeVariant = (status) => {
    if (status === DisputeStatus.Accepted) return 'answered';
    if (status === DisputeStatus.Rejected) return 'danger';
    return 'review';
  };

  const windowOpen = detail?.disputeWindowEndsAt && windowLeftSec > 0;

  return (
    <AppShell
      breadcrumbs={[
        { label: 'My Results', to: '/candidate/results' },
        { label: detail?.examTitle || 'Result Detail' },
      ]}
    >
      <div className="space-y-6 pb-12">
        <button
          type="button"
          onClick={() => navigate('/candidate/results')}
          className="inline-flex items-center gap-1.5 text-sm text-on-surface-variant hover:text-on-surface cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
          Back to My Results
        </button>

        {loading ? (
          <div className="space-y-5">
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-72 w-full" />
          </div>
        ) : error ? (
          <ErrorState message={error.message || 'Result not found.'} onRetry={refetch} />
        ) : detail ? (
          <>
            {/* Header Card */}
            <Card>
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2.5">
                    <h1 className="text-2xl font-bold text-on-surface">{detail.examTitle}</h1>
                    <Badge variant={detail.passed ? 'answered' : 'danger'}>
                      {detail.passed ? 'Passed' : 'Failed'} (Pass: {detail.passPercentage}%)
                    </Badge>
                  </div>
                  <p className="text-sm text-on-surface-variant">
                    Examiner: {detail.examinerName} · Submitted {formatPKTDateTime(detail.submittedAt)}
                  </p>
                  {detail.disputeWindowEndsAt && (
                    <div className="pt-1 flex items-center gap-2 text-xs text-on-surface-variant">
                      <Clock className="w-3.5 h-3.5" strokeWidth={1.5} />
                      {windowOpen ? (
                        <span>
                          Dispute window closes in{' '}
                          <span className="font-mono font-semibold text-on-surface">
                            {formatCountdown(windowLeftSec)}
                          </span>
                        </span>
                      ) : (
                        <span>Dispute window closed</span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-6">
                  <div className="text-right">
                    <div className="font-mono text-3xl font-bold text-on-surface">
                      {detail.score} <span className="text-lg text-on-surface-variant">/ {detail.totalMarks}</span>
                    </div>
                    <div className="font-mono text-sm font-semibold text-primary">
                      {Number(detail.percentage).toFixed(2)}%
                    </div>
                  </div>

                  {detail.hasReport && (
                    <div className="text-right space-y-1">
                      <Button variant="primary" onClick={handleDownloadPdf} loading={downloading}>
                        <Download className="w-4 h-4" strokeWidth={1.5} />
                        Download PDF
                      </Button>
                      <div className="text-[11px] text-on-surface-variant">
                        Includes verification QR
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left 8 cols: Question Breakdown & Audit Trail */}
              <div className="lg:col-span-8 space-y-5">
                <h2 className="text-base font-semibold text-on-surface">Question Breakdown</h2>

                <div className="space-y-4">
                  {(detail.breakdown || []).map((q) => {
                    const qDisputes = (detail.disputes || []).filter(
                      (d) => d.attemptQuestionId === q.attemptQuestionId
                    );
                    return (
                      <Card key={q.attemptQuestionId} className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-semibold px-2.5 py-0.5 rounded-full bg-surface-container-low text-on-surface">
                              Q{q.order}
                            </span>
                            {q.isVoided && <Badge variant="info">Voided</Badge>}
                            {qDisputes.map((d) => (
                              <Badge key={d.id} variant={disputeBadgeVariant(d.status)}>
                                Dispute: {d.status}
                              </Badge>
                            ))}
                          </div>
                          <span className="font-mono text-sm font-semibold text-on-surface">
                            {q.awardedMarks ?? 0} / {q.marks} marks
                          </span>
                        </div>

                        <p className="text-sm text-on-surface leading-relaxed">
                          <SafeInlineCode text={q.text} />
                        </p>

                        <div className="bg-surface-container-low rounded-lg p-3.5 space-y-2 text-xs">
                          <div>
                            <span className="font-semibold text-on-surface-variant uppercase tracking-wider">
                              Your answer:{' '}
                            </span>
                            <span className="text-on-surface">{q.yourAnswer || 'No response'}</span>
                          </div>

                          {q.type !== QuestionType.Written && q.correctOptions?.length > 0 && (
                            <div>
                              <span className="font-semibold text-answered uppercase tracking-wider">
                                Correct answer:{' '}
                              </span>
                              <span className="text-on-surface">{q.correctOptions.join(', ')}</span>
                            </div>
                          )}

                          {q.feedback && (
                            <div className="pt-1 border-t border-border-subtle">
                              <span className="font-semibold text-primary">Examiner remark: </span>
                              <span className="text-on-surface">{q.feedback}</span>
                            </div>
                          )}
                        </div>

                        {qDisputes.some((d) => d.resolution) && (
                          <div className="rounded-lg bg-answered-bg border border-answered-border p-3 text-xs text-answered">
                            {qDisputes.map((d) =>
                              d.resolution ? (
                                <div key={d.id}>
                                  <span className="font-semibold">Dispute Resolution: </span>
                                  {d.resolution}
                                </div>
                              ) : null
                            )}
                          </div>
                        )}
                      </Card>
                    );
                  })}
                </div>

                {/* Score History Timeline */}
                {audit.length > 0 && (
                  <Card className="space-y-4">
                    <div className="flex items-center gap-2">
                      <History className="w-4 h-4 text-primary" strokeWidth={1.5} />
                      <h2 className="text-base font-semibold text-on-surface">Score History</h2>
                    </div>
                    <div className="space-y-3 border-l-2 border-border-subtle pl-4">
                      {audit.map((entry, idx) => (
                        <div key={idx} className="space-y-1 text-sm">
                          <div className="flex items-center justify-between">
                            <span className="font-medium text-on-surface">
                              Q{entry.questionOrder} marks updated:{' '}
                              <span className="font-mono text-on-surface-variant">
                                {entry.oldMarks} → {entry.newMarks}
                              </span>
                            </span>
                            <span className="text-xs text-on-surface-variant">
                              {entry.changedBy} · {formatPKTDateTime(entry.changedAt)}
                            </span>
                          </div>
                          <p className="text-xs text-on-surface-variant">{entry.reason}</p>
                        </div>
                      ))}
                    </div>
                  </Card>
                )}
              </div>

              {/* Right 4 cols: Raise Dispute Panel */}
              <div className="lg:col-span-4">
                {windowOpen ? (
                  <Card className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <MessageSquareWarning className="w-4 h-4 text-primary" strokeWidth={1.5} />
                        <h2 className="text-base font-semibold text-on-surface">Raise a Dispute</h2>
                      </div>
                      <span className="font-mono text-xs text-review font-medium">
                        {formatCountdown(windowLeftSec)}
                      </span>
                    </div>

                    <form onSubmit={handleDisputeSubmit} className="space-y-4">
                      <div>
                        <label
                          htmlFor="dispute-question"
                          className="block text-xs font-semibold uppercase tracking-wider text-on-surface-variant mb-1.5"
                        >
                          Question
                        </label>
                        <select
                          id="dispute-question"
                          value={selectedQuestionId}
                          onChange={(e) => setSelectedQuestionId(e.target.value)}
                          className="w-full rounded-lg bg-surface-container-lowest border border-border-subtle px-3 py-2 text-sm text-on-surface focus:outline-none focus:border-primary"
                        >
                          {(detail.breakdown || []).map((q) => (
                            <option key={q.attemptQuestionId} value={q.attemptQuestionId}>
                              Q{q.order} ({q.awardedMarks ?? 0}/{q.marks} marks)
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <span className="block text-xs font-semibold uppercase tracking-wider text-on-surface-variant mb-1.5">
                          Category
                        </span>
                        <div className="space-y-2">
                          {Object.values(DisputeCategory).map((cat) => (
                            <label
                              key={cat}
                              className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-sm cursor-pointer transition-colors ${
                                category === cat
                                  ? 'bg-primary-soft border-primary text-on-surface font-medium'
                                  : 'border-border-subtle text-on-surface-variant hover:bg-surface-container-low'
                              }`}
                            >
                              <input
                                type="radio"
                                name="dispute-category"
                                checked={category === cat}
                                onChange={() => setCategory(cat)}
                                className="accent-primary"
                              />
                              <span>{DisputeCategoryLabels[cat]}</span>
                            </label>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label
                            htmlFor="dispute-reason"
                            className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant"
                          >
                            Reason
                          </label>
                          <span className="font-mono text-[11px] text-on-surface-variant">
                            {reason.trim().length} / 20–1000
                          </span>
                        </div>
                        <textarea
                          id="dispute-reason"
                          rows={4}
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                          maxLength={1000}
                          placeholder="Explain clearly why this question or grade requires review (minimum 20 characters)..."
                          className="w-full rounded-lg bg-surface-container-lowest border border-border-subtle px-3 py-2 text-sm text-on-surface placeholder:text-unanswered focus:outline-none focus:border-primary"
                        />
                      </div>

                      <Button
                        type="submit"
                        className="w-full"
                        loading={submittingDispute}
                        disabled={reason.trim().length < 20}
                      >
                        <Send className="w-4 h-4" strokeWidth={1.5} />
                        Submit Dispute
                      </Button>
                    </form>
                  </Card>
                ) : (
                  <Card className="text-sm text-on-surface-variant">
                    The dispute window for this assessment has closed.
                  </Card>
                )}
              </div>
            </div>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
