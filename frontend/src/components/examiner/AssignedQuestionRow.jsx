import React from 'react';
import { ArrowDown, ArrowUp, GripVertical, Trash2 } from 'lucide-react';
import { QuestionTypeLabels } from '../../utils/constants';
import { Badge } from '../ui/Badge';
import { SafeInlineCode } from '../ui/SafeInlineCode';

export function AssignedQuestionRow({
  item,
  index,
  total,
  locked = false,
  onMarksChange,
  onMoveUp,
  onMoveDown,
  onRemove,
  onDragStart,
  onDragOver,
  onDrop,
}) {
  return (
    <div
      draggable={!locked}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className="rounded-xl bg-surface-container-lowest border border-border-subtle p-3.5 flex items-center gap-3"
    >
      <div className="flex items-center gap-1 text-on-surface-variant shrink-0">
        {!locked && <GripVertical className="w-4 h-4 cursor-grab" strokeWidth={1.5} />}
        <span className="font-mono text-xs font-bold w-6 text-center text-on-surface">
          {index + 1}
        </span>
      </div>

      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex items-center gap-2">
          <Badge variant="unvisited">{QuestionTypeLabels[item.type] || item.type}</Badge>
          <span className="font-mono text-[11px] text-on-surface-variant">{item.questionId}</span>
        </div>
        <p className="text-sm text-on-surface truncate">
          <SafeInlineCode text={item.text} />
        </p>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <label className="sr-only" htmlFor={`marks-${item.questionId}`}>
          Marks for question {index + 1}
        </label>
        <input
          id={`marks-${item.questionId}`}
          type="number"
          min={0.5}
          max={100}
          step={0.5}
          disabled={locked}
          value={item.marks}
          onChange={(e) => onMarksChange(Number(e.target.value))}
          className="w-20 rounded-lg bg-surface-container-lowest border border-border-subtle px-2.5 py-1.5 font-mono text-xs font-semibold text-on-surface text-right focus:outline-none focus:border-primary disabled:opacity-60"
        />
        <span className="text-xs text-on-surface-variant">pts</span>

        {!locked && (
          <div className="flex items-center gap-1 pl-1">
            <button
              type="button"
              disabled={index === 0}
              onClick={onMoveUp}
              aria-label={`Move question ${index + 1} up`}
              className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container-low disabled:opacity-30 cursor-pointer"
            >
              <ArrowUp className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              disabled={index === total - 1}
              onClick={onMoveDown}
              aria-label={`Move question ${index + 1} down`}
              className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container-low disabled:opacity-30 cursor-pointer"
            >
              <ArrowDown className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={onRemove}
              aria-label={`Remove question ${index + 1}`}
              className="p-1.5 rounded-lg text-danger hover:bg-danger-bg cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
