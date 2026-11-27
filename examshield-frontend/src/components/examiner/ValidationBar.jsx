import React from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { formatMarks } from '../../utils/formatters';
import { Button } from '../ui/Button';

export function ValidationBar({
  assignedMarks = 0,
  totalMarks = 0,
  onContinue,
  disabled = false,
  continueLabel = 'Continue to candidates',
}) {
  const diff = Number(totalMarks) - Number(assignedMarks);
  const balanced = Math.abs(diff) < 0.01 && Number(totalMarks) > 0;

  return (
    <div
      className={`rounded-xl border px-5 py-3.5 flex items-center justify-between gap-4 ${
        balanced
          ? 'bg-answered-bg border-answered-border text-answered'
          : 'bg-danger-bg border-danger-border text-danger'
      }`}
    >
      <div className="flex items-center gap-3">
        {balanced ? (
          <CheckCircle2 className="w-5 h-5 shrink-0" strokeWidth={1.5} />
        ) : (
          <AlertCircle className="w-5 h-5 shrink-0" strokeWidth={1.5} />
        )}
        <div className="text-sm">
          {balanced ? (
            <span className="font-semibold">
              Balanced · Assigned marks: {formatMarks(assignedMarks)} / {formatMarks(totalMarks)}
            </span>
          ) : (
            <div>
              <span className="font-semibold">
                Assigned marks: {formatMarks(assignedMarks)} / Total {formatMarks(totalMarks)} ·{' '}
                {diff > 0
                  ? `${formatMarks(diff)} pts deficit`
                  : `${formatMarks(Math.abs(diff))} pts excess`}
              </span>
              <span className="ml-2 text-xs opacity-90">
                Adjust question marks or total exam marks until they match.
              </span>
            </div>
          )}
        </div>
      </div>

      {onContinue && (
        <Button onClick={onContinue} disabled={!balanced || disabled}>
          {continueLabel}
        </Button>
      )}
    </div>
  );
}
