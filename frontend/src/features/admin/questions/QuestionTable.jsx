import React from 'react';
import { CheckSquare, CircleDot, Eye, FileText } from 'lucide-react';
import { Difficulty, QuestionType, QuestionTypeLabels } from '../../../utils/constants';
import { Badge } from '../../../components/ui/Badge';
import { SafeInlineCode } from '../../../components/ui/SafeInlineCode';
import { Table } from '../../../components/ui/Table';

function TypeIcon({ type }) {
  if (type === QuestionType.SingleChoice) {
    return <CircleDot className="w-4 h-4 text-primary shrink-0" strokeWidth={1.5} />;
  }
  if (type === QuestionType.MultiSelect) {
    return <CheckSquare className="w-4 h-4 text-info shrink-0" strokeWidth={1.5} />;
  }
  return <FileText className="w-4 h-4 text-review shrink-0" strokeWidth={1.5} />;
}

function difficultyVariant(difficulty) {
  if (difficulty === Difficulty.Easy) return 'answered';
  if (difficulty === Difficulty.Medium) return 'review';
  return 'danger';
}

export function QuestionTable({ questions = [], onViewQuestion }) {
  const columns = [
    {
      key: 'type',
      header: 'Type',
      headerClassName: 'w-[170px]',
      render: (q) => (
        <div className="flex items-center gap-2">
          <TypeIcon type={q.type} />
          <div>
            <div className="text-xs font-medium text-on-surface">
              {QuestionTypeLabels[q.type] || q.type}
            </div>
            <div className="font-mono text-[11px] text-on-surface-variant">{q.id}</div>
          </div>
        </div>
      ),
    },
    {
      key: 'text',
      header: 'Question',
      render: (q) => (
        <div className="max-w-[380px]">
          <p className="text-sm text-on-surface line-clamp-2">
            <SafeInlineCode text={q.text} />
          </p>
          <span className="text-[11px] text-on-surface-variant">
            Used in {q.usedInExams} {q.usedInExams === 1 ? 'exam' : 'exams'}
          </span>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (q) => (
        <Badge variant="unvisited" className="whitespace-nowrap">
          {q.category}
        </Badge>
      ),
    },
    {
      key: 'difficulty',
      header: 'Difficulty',
      render: (q) => <Badge variant={difficultyVariant(q.difficulty)}>{q.difficulty}</Badge>,
    },
    {
      key: 'marks',
      header: 'Marks',
      render: (q) => (
        <span className="font-mono text-xs font-semibold text-on-surface whitespace-nowrap">
          {q.marks} pts
        </span>
      ),
    },
    {
      key: 'createdByName',
      header: 'Created by',
      render: (q) => (
        <span className="text-xs text-on-surface-variant whitespace-nowrap">{q.createdByName}</span>
      ),
    },
    {
      key: 'action',
      header: '',
      align: 'right',
      render: (q) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onViewQuestion(q);
          }}
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5" strokeWidth={1.5} />
          View
        </button>
      ),
    },
  ];

  return (
    <Table
      columns={columns}
      rows={questions}
      keyField="id"
      caption="Question bank"
      onRowClick={onViewQuestion}
    />
  );
}
