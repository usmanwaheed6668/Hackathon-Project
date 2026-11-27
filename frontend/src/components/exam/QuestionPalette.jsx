import React, { useMemo, useState } from 'react';
import { Flag, Send } from 'lucide-react';
import { Button } from '../ui/Button';

export function QuestionPalette({
  questions = [],
  answers = {},
  currentIndex = 0,
  onSelect,
  onSubmitClick,
}) {
  const [filter, setFilter] = useState('all'); // all | unanswered | flagged

  const stats = useMemo(() => {
    let answered = 0;
    let flagged = 0;
    let unanswered = 0;

    questions.forEach((q) => {
      const ans = answers[q.attemptQuestionId];
      const hasAns =
        (ans?.selectedOptionIds && ans.selectedOptionIds.length > 0) ||
        (ans?.writtenText && ans.writtenText.trim().length > 0);
      if (ans?.isMarkedForReview) flagged += 1;
      if (hasAns) answered += 1;
      else unanswered += 1;
    });

    return { answered, flagged, unanswered, total: questions.length };
  }, [questions, answers]);

  const filteredQuestions = useMemo(() => {
    return questions
      .map((q, idx) => ({ q, idx }))
      .filter(({ q }) => {
        const ans = answers[q.attemptQuestionId];
        const hasAns =
          (ans?.selectedOptionIds && ans.selectedOptionIds.length > 0) ||
          (ans?.writtenText && ans.writtenText.trim().length > 0);
        if (filter === 'unanswered') return !hasAns;
        if (filter === 'flagged') return !!ans?.isMarkedForReview;
        return true;
      });
  }, [questions, answers, filter]);

  return (
    <div className="bg-surface-container-lowest rounded-xl border border-border-subtle shadow-[var(--shadow-card)] p-5 flex flex-col gap-5">
      <div>
        <h2 className="text-sm font-semibold text-on-surface mb-3">Question Navigator</h2>

        <div className="flex gap-1.5">
          {[
            { key: 'all', label: `All (${stats.total})` },
            { key: 'unanswered', label: `Unanswered (${stats.unanswered})` },
            { key: 'flagged', label: `Flagged (${stats.flagged})` },
          ].map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => setFilter(chip.key)}
              className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                filter === chip.key
                  ? 'bg-primary-tint text-primary'
                  : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-5 gap-2">
        {filteredQuestions.map(({ q, idx }) => {
          const ans = answers[q.attemptQuestionId];
          const isCurrent = idx === currentIndex;
          const isFlagged = !!ans?.isMarkedForReview;
          const hasAns =
            (ans?.selectedOptionIds && ans.selectedOptionIds.length > 0) ||
            (ans?.writtenText && ans.writtenText.trim().length > 0);

          let btnStyle =
            'bg-surface-container-lowest text-on-surface-variant border border-border-subtle hover:border-outline';
          if (isCurrent) {
            btnStyle = 'bg-primary-tint text-primary font-bold ring-2 ring-primary border-primary';
          } else if (isFlagged) {
            btnStyle = 'bg-review text-white border border-review font-semibold';
          } else if (hasAns) {
            btnStyle = 'bg-answered text-white border border-answered font-semibold';
          }

          return (
            <button
              key={q.attemptQuestionId}
              type="button"
              onClick={() => onSelect(idx)}
              aria-label={`Question ${q.order}${isCurrent ? ' (current)' : ''}${isFlagged ? ' (flagged)' : ''}${hasAns ? ' (answered)' : ' (unanswered)'}`}
              className={`relative w-9 h-9 rounded-lg font-mono text-[13px] flex items-center justify-center transition-all cursor-pointer ${btnStyle}`}
            >
              {q.order}
              {isFlagged && (
                <Flag
                  className={`w-2.5 h-2.5 absolute -top-1 -right-1 ${
                    isCurrent ? 'text-review fill-review' : 'text-white fill-white bg-review rounded-full p-0.5 w-3.5 h-3.5'
                  }`}
                  strokeWidth={2}
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="border-t border-border-subtle pt-4 space-y-2 text-xs text-on-surface-variant">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2">
            <span className="w-3 h-3 rounded bg-answered inline-block" />
            Answered
          </span>
          <span className="font-mono font-semibold text-on-surface">{stats.answered}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2">
            <span className="w-3 h-3 rounded bg-review inline-block" />
            Marked for Review
          </span>
          <span className="font-mono font-semibold text-on-surface">{stats.flagged}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2">
            <span className="w-3 h-3 rounded border border-border-subtle bg-surface-container-lowest inline-block" />
            Unanswered
          </span>
          <span className="font-mono font-semibold text-on-surface">{stats.unanswered}</span>
        </div>
      </div>

      <Button onClick={onSubmitClick} className="w-full">
        <Send className="w-4 h-4" strokeWidth={1.5} />
        Submit Exam
      </Button>
    </div>
  );
}
