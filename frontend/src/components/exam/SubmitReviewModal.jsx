import React from 'react';
import { AlertTriangle, CheckCircle2, Flag, HelpCircle } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';

export function SubmitReviewModal({
  open,
  onClose,
  onConfirmSubmit,
  questions = [],
  answers = {},
  onJumpToQuestion,
  submitting = false,
  isOnline = true,
}) {
  const answeredList = [];
  const unansweredList = [];
  const flaggedList = [];

  questions.forEach((q, idx) => {
    const ans = answers[q.attemptQuestionId];
    const hasAns =
      (ans?.selectedOptionIds && ans.selectedOptionIds.length > 0) ||
      (ans?.writtenText && ans.writtenText.trim().length > 0);
    if (hasAns) answeredList.push({ q, idx });
    else unansweredList.push({ q, idx });
    if (ans?.isMarkedForReview) flaggedList.push({ q, idx });
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Review Before Submitting"
      maxWidth="max-w-xl"
      closeOnBackdrop={!submitting}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Go back
          </Button>
          <Button
            variant="primary"
            onClick={onConfirmSubmit}
            loading={submitting}
            disabled={!isOnline}
          >
            Submit final answers
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-lg bg-answered-bg border border-answered-border p-3.5 text-center">
            <div className="flex items-center justify-center gap-1.5 text-answered text-xs font-medium mb-1">
              <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} />
              Answered
            </div>
            <div className="font-mono text-2xl font-bold text-answered">{answeredList.length}</div>
          </div>

          <div className="rounded-lg bg-surface-container-low border border-border-subtle p-3.5 text-center">
            <div className="flex items-center justify-center gap-1.5 text-on-surface-variant text-xs font-medium mb-1">
              <HelpCircle className="w-4 h-4" strokeWidth={1.5} />
              Unanswered
            </div>
            <div className="font-mono text-2xl font-bold text-on-surface">{unansweredList.length}</div>
          </div>

          <div className="rounded-lg bg-review-bg border border-review-border p-3.5 text-center">
            <div className="flex items-center justify-center gap-1.5 text-review text-xs font-medium mb-1">
              <Flag className="w-4 h-4" strokeWidth={1.5} />
              Marked for Review
            </div>
            <div className="font-mono text-2xl font-bold text-review">{flaggedList.length}</div>
          </div>
        </div>

        {unansweredList.length > 0 && (
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant mb-2">
              Unanswered Questions
            </h4>
            <div className="flex flex-wrap gap-2">
              {unansweredList.map(({ q, idx }) => (
                <button
                  key={q.attemptQuestionId}
                  type="button"
                  onClick={() => {
                    onJumpToQuestion(idx);
                    onClose();
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-border-subtle bg-surface-container-lowest hover:border-primary text-left transition-colors cursor-pointer max-w-[240px]"
                >
                  <span className="font-mono text-xs font-semibold text-primary mr-1.5">
                    Q{q.order}
                  </span>
                  <span className="text-xs text-on-surface-variant truncate inline-block align-bottom max-w-[180px]">
                    {q.text}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {flaggedList.length > 0 && (
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant mb-2">
              Flagged for Review
            </h4>
            <div className="flex flex-wrap gap-2">
              {flaggedList.map(({ q, idx }) => (
                <button
                  key={q.attemptQuestionId}
                  type="button"
                  onClick={() => {
                    onJumpToQuestion(idx);
                    onClose();
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-review-border bg-review-bg/50 hover:border-review text-left transition-colors cursor-pointer max-w-[240px]"
                >
                  <span className="font-mono text-xs font-semibold text-review mr-1.5">
                    Q{q.order}
                  </span>
                  <span className="text-xs text-on-surface-variant truncate inline-block align-bottom max-w-[180px]">
                    {q.text}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-lg bg-review-bg border border-review-border p-3.5 flex items-start gap-2.5 text-sm text-review">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" strokeWidth={1.5} />
          <span>You cannot change answers after submitting.</span>
        </div>

        {!isOnline && (
          <div
            role="alert"
            className="rounded-lg bg-danger-bg border border-danger-border p-3.5 flex items-start gap-2.5 text-sm text-danger"
          >
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" strokeWidth={1.5} />
            <span>
              You are currently offline. Reconnect to sync your queued answers before submitting.
            </span>
          </div>
        )}
      </div>
    </Modal>
  );
}
