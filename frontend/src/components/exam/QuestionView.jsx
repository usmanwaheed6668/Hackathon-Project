import React from 'react';
import { ChevronLeft, ChevronRight, Eraser, Flag } from 'lucide-react';
import { QuestionType, QuestionTypeLabels } from '../../utils/constants';
import { countWords } from '../../utils/formatters';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { RadioCard } from '../ui/RadioCard';
import { SafeInlineCode } from '../ui/SafeInlineCode';

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export function QuestionView({
  question,
  totalQuestions,
  answer,
  onSelectOption,
  onWrittenChange,
  onToggleReview,
  onClearResponse,
  onPrev,
  onNext,
  hasPrev,
  hasNext,
  onPasteBlocked,
}) {
  if (!question) return null;

  const isWritten = question.type === QuestionType.Written;
  const isMulti = question.type === QuestionType.MultiSelect;
  const selectedIds = answer?.selectedOptionIds || [];
  const writtenText = answer?.writtenText || '';
  const isFlagged = !!answer?.isMarkedForReview;

  const hasResponse = selectedIds.length > 0 || writtenText.trim().length > 0;
  const wordCount = isWritten ? countWords(writtenText) : 0;

  return (
    <Card className="flex flex-col gap-5 sm:gap-6" padding="p-4 sm:p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border-subtle">
        <div className="flex items-center gap-3">
          <Badge variant="primary" className="font-mono font-semibold">
            Question {question.order} of {totalQuestions}
          </Badge>
          <span className="text-xs font-medium text-on-surface-variant">
            {QuestionTypeLabels[question.type] || question.type} ·{' '}
            <span className="font-mono font-semibold text-on-surface">
              {question.marks} {question.marks === 1 ? 'mark' : 'marks'}
            </span>
          </span>
        </div>

        <Button
          variant={isFlagged ? 'review' : 'secondary'}
          size="sm"
          onClick={onToggleReview}
          aria-pressed={isFlagged}
        >
          <Flag className={`w-3.5 h-3.5 ${isFlagged ? 'fill-review' : ''}`} strokeWidth={1.5} />
          {isFlagged ? 'Marked for Review' : 'Mark for Review'}
        </Button>
      </div>

      <div className="exam-prose text-on-surface font-normal">
        <SafeInlineCode text={question.text} />
      </div>

      {!isWritten ? (
        <div className="space-y-3" role={isMulti ? 'group' : 'radiogroup'}>
          {isMulti && (
            <p className="text-xs text-on-surface-variant font-medium">
              Select all options that apply.
            </p>
          )}
          {(question.options || []).map((opt, idx) => {
            const isSelected = selectedIds.includes(opt.id);
            return (
              <RadioCard
                key={opt.id}
                multiple={isMulti}
                selected={isSelected}
                prefix={OPTION_LETTERS[idx] || String(idx + 1)}
                label={<SafeInlineCode text={opt.text} />}
                onClick={() => onSelectOption(opt.id)}
              />
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs text-on-surface-variant">
            <span>Pasting is disabled in this field.</span>
            <span className="font-mono">
              {wordCount} {wordCount === 1 ? 'word' : 'words'} · {writtenText.length} / 20000 chars
            </span>
          </div>
          <textarea
            value={writtenText}
            onChange={(e) => onWrittenChange(e.target.value)}
            onPaste={(e) => {
              e.preventDefault();
              onPasteBlocked?.();
            }}
            maxLength={20000}
            rows={9}
            placeholder="Write your response clearly..."
            className="w-full rounded-lg bg-surface-container-lowest border border-border-subtle px-4 py-3 exam-prose text-on-surface placeholder:text-unanswered focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 resize-y"
          />
        </div>
      )}

      <div className="pt-4 border-t border-border-subtle flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={onPrev} disabled={!hasPrev}>
            <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
            Previous
          </Button>
          <Button
            variant="ghost"
            onClick={onClearResponse}
            disabled={!hasResponse}
            title="Clear current response"
          >
            <Eraser className="w-4 h-4" strokeWidth={1.5} />
            Clear response
          </Button>
        </div>

        <Button variant="primary" onClick={onNext} disabled={!hasNext}>
          Next
          <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
        </Button>
      </div>
    </Card>
  );
}
