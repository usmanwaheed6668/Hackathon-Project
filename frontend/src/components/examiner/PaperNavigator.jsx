import React from 'react';
import { Card } from '../ui/Card';

export function PaperNavigator({ questions = [], onJump }) {
  const stateStyle = (q) => {
    if (q.state === 'NeedsMarking') {
      return 'bg-review-bg text-review border-review-border font-semibold';
    }
    if (q.state === 'Zero') {
      return 'bg-danger-bg text-danger border-danger-border font-semibold';
    }
    if (q.state === 'Unattempted') {
      return 'bg-surface-container-low text-on-surface-variant border-border-subtle';
    }
    return 'bg-answered-bg text-answered border-answered-border font-semibold';
  };

  return (
    <Card className="space-y-4">
      <h2 className="text-sm font-semibold text-on-surface">Paper Navigator</h2>

      <div className="grid grid-cols-5 gap-2">
        {questions.map((q) => (
          <button
            key={q.attemptQuestionId}
            type="button"
            onClick={() => onJump(q.order)}
            className={`w-9 h-9 rounded-lg border font-mono text-xs flex items-center justify-center cursor-pointer transition-colors ${stateStyle(
              q
            )}`}
          >
            {q.order}
          </button>
        ))}
      </div>

      <div className="pt-3 border-t border-border-subtle space-y-1.5 text-xs text-on-surface-variant">
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded bg-answered inline-block" />
          <span>Correct / Graded</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded bg-review inline-block" />
          <span>Needs marking</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded bg-danger inline-block" />
          <span>Zero marks</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded border border-border-subtle bg-surface-container-low inline-block" />
          <span>Unattempted</span>
        </div>
      </div>
    </Card>
  );
}
