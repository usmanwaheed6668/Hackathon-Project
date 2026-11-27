import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { examinerResultsApi } from '../../../api/examinerResultsApi';
import {
  DisputeCategory,
  DisputeCategoryLabels,
  DisputeStatus,
} from '../../../utils/constants';
import { formatMarks, formatPKTDateTime } from '../../../utils/formatters';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Checkbox } from '../../../components/ui/Checkbox';
import { Drawer } from '../../../components/ui/Drawer';
import { Input } from '../../../components/ui/Input';
import { RadioCard } from '../../../components/ui/RadioCard';
import { SafeInlineCode } from '../../../components/ui/SafeInlineCode';
import { Textarea } from '../../../components/ui/Textarea';

export function DisputeDrawer({ open, dispute, onClose, onResolved }) {
  const [decision, setDecision] = useState('Accept');
  const [newMarks, setNewMarks] = useState('');
  const [voidForAll, setVoidForAll] = useState(false);
  const [resolution, setResolution] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open && dispute) {
      setDecision('Accept');
      setNewMarks(String(dispute.currentMarks ?? 0));
      setVoidForAll(false);
      setResolution('');
    }
  }, [open, dispute]);

  if (!dispute) return null;

  const isOpen = dispute.status === DisputeStatus.Open;
  const marksNum = Number(newMarks);
  const marksValid =
    decision === 'Reject' ||
    (!Number.isNaN(marksNum) &&
      marksNum >= 0 &&
      marksNum <= dispute.maxMarks &&
      marksNum !== dispute.currentMarks &&
      Math.round(marksNum * 2) === marksNum * 2);

  const canSubmit =
    isOpen &&
    marksValid &&
    resolution.trim().length >= 10 &&
    resolution.trim().length <= 500 &&
    !submitting;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      await examinerResultsApi.resolveDispute(dispute.id, {
        decision,
        newMarks: decision === 'Accept' ? marksNum : undefined,
        resolution: resolution.trim(),
        voidForAll:
          decision === 'Accept' && dispute.category === DisputeCategory.AmbiguousQuestion
            ? voidForAll
            : false,
      });
      toast.success(`Dispute ${decision === 'Accept' ? 'accepted' : 'rejected'}`);
      onResolved?.();
      onClose();
    } catch (err) {
      toast.error(err?.message || 'Could not resolve dispute');
      if (err?.code === 'AlreadyResolved') {
        onResolved?.();
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={`Dispute · Q${dispute.questionOrder}`}
      subtitle={`${dispute.candidateName} · ${DisputeCategoryLabels[dispute.category] || dispute.category}`}
      width="w-[500px]"
    >
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <Badge
            variant={
              dispute.status === DisputeStatus.Accepted
                ? 'answered'
                : dispute.status === DisputeStatus.Rejected
                ? 'danger'
                : 'review'
            }
          >
            {dispute.status}
          </Badge>
          <span className="font-mono text-xs text-on-surface-variant">
            Current: {formatMarks(dispute.currentMarks)} / {formatMarks(dispute.maxMarks)}
          </span>
        </div>

        <div className="bg-surface-container-low rounded-xl p-4 space-y-2 text-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
            Question
          </div>
          <p className="text-on-surface">
            <SafeInlineCode text={dispute.questionText} />
          </p>
        </div>

        <div className="bg-surface-container-low rounded-xl p-4 space-y-2 text-xs">
          <div className="font-semibold uppercase tracking-wider text-on-surface-variant">
            Candidate Answer
          </div>
          <p className="text-sm text-on-surface">{dispute.yourAnswer || 'No response'}</p>
          {dispute.modelAnswer && (
            <div className="pt-2 border-t border-border-subtle">
              <span className="font-semibold text-primary">Model answer: </span>
              <span className="text-on-surface">{dispute.modelAnswer}</span>
            </div>
          )}
        </div>

        <div className="space-y-1">
          <div className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
            Candidate Reason
          </div>
          <p className="text-sm text-on-surface bg-surface-container-lowest border border-border-subtle rounded-lg p-3">
            {dispute.reason}
          </p>
        </div>

        {isOpen ? (
          <form onSubmit={handleSubmit} className="space-y-4 pt-3 border-t border-border-subtle">
            <div className="space-y-2">
              <span className="text-sm font-medium text-on-surface block">Decision</span>
              <div className="grid grid-cols-2 gap-2.5">
                <RadioCard
                  selected={decision === 'Accept'}
                  label="Accept"
                  onClick={() => setDecision('Accept')}
                />
                <RadioCard
                  selected={decision === 'Reject'}
                  label="Reject"
                  onClick={() => setDecision('Reject')}
                />
              </div>
            </div>

            {decision === 'Accept' && (
              <>
                <Input
                  label="New marks"
                  type="number"
                  min={0}
                  max={dispute.maxMarks}
                  step={0.5}
                  value={newMarks}
                  onChange={(e) => setNewMarks(e.target.value)}
                  error={
                    !marksValid
                      ? `Must differ from ${formatMarks(dispute.currentMarks)} and be between 0 and ${formatMarks(dispute.maxMarks)} (0.5 step).`
                      : undefined
                  }
                />

                {dispute.category === DisputeCategory.AmbiguousQuestion && (
                  <Checkbox
                    checked={voidForAll}
                    onChange={setVoidForAll}
                    label="Give full marks to everyone who answered this question (creates a score history entry for each affected candidate)"
                  />
                )}
              </>
            )}

            <Textarea
              label="Resolution message"
              rows={3}
              maxLength={500}
              value={resolution}
              onChange={(e) => setResolution(e.target.value)}
              placeholder="Explain your decision (10–500 characters)..."
            />

            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={onClose} disabled={submitting}>
                Cancel
              </Button>
              <Button type="submit" loading={submitting} disabled={!canSubmit}>
                Submit decision
              </Button>
            </div>
          </form>
        ) : (
          <div className="rounded-xl bg-surface-container-low border border-border-subtle p-4 space-y-1 text-xs">
            <div className="font-semibold text-on-surface">
              Resolved {dispute.resolvedAt ? formatPKTDateTime(dispute.resolvedAt) : ''}
            </div>
            <p className="text-sm text-on-surface">{dispute.resolution}</p>
          </div>
        )}
      </div>
    </Drawer>
  );
}
