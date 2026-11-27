import React from 'react';
import { Plus } from 'lucide-react';
import { QuestionTypeLabels } from '../../utils/constants';
import { formatMarks } from '../../utils/formatters';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { DiffPill } from '../ui/DiffPill';
import { SafeInlineCode } from '../ui/SafeInlineCode';

export function QuestionPickerCard({ question, isAdded, onAdd, disabled = false }) {
  return (
    <div className="rounded-xl bg-surface-container-lowest border border-border-subtle p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Badge variant="primary">{QuestionTypeLabels[question.type] || question.type}</Badge>
          <DiffPill difficulty={question.difficulty} />
        </div>
        <span className="font-mono text-xs font-semibold text-on-surface">
          {formatMarks(question.marks)} pts
        </span>
      </div>

      <p className="text-sm text-on-surface line-clamp-3">
        <SafeInlineCode text={question.text} />
      </p>

      <div className="flex items-center justify-between pt-1">
        <span className="font-mono text-[11px] text-on-surface-variant">
          {question.id} · Used in {question.usedInExams} {question.usedInExams === 1 ? 'exam' : 'exams'}
        </span>
        <Button
          size="sm"
          variant={isAdded ? 'secondary' : 'primary'}
          disabled={isAdded || disabled}
          onClick={() => onAdd(question)}
        >
          <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
          {isAdded ? 'Added' : 'Add to exam'}
        </Button>
      </div>
    </div>
  );
}
