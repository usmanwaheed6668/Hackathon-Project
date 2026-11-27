import React from 'react';
import { BookOpen } from 'lucide-react';
import { ExamStatus } from '../../../utils/constants';
import { formatDurationMinutes, formatPKTWindow } from '../../../utils/formatters';
import { Badge } from '../../../components/ui/Badge';
import { ProgressBar } from '../../../components/ui/ProgressBar';
import { Table } from '../../../components/ui/Table';

function statusVariant(status) {
  if (status === ExamStatus.Ongoing) return 'answered';
  if (status === ExamStatus.Upcoming) return 'info';
  if (status === ExamStatus.Completed) return 'primary';
  return 'unvisited';
}

export function ExamTable({ exams = [], onSelectExam }) {
  const columns = [
    {
      key: 'title',
      header: 'Exam title',
      render: (e) => (
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-surface-container-low text-primary flex items-center justify-center shrink-0">
            <BookOpen className="w-4 h-4" strokeWidth={1.5} />
          </div>
          <span className="font-medium text-on-surface truncate max-w-[240px]" title={e.title}>
            {e.title}
          </span>
        </div>
      ),
    },
    {
      key: 'examinerName',
      header: 'Examiner',
      render: (e) => <span className="text-on-surface-variant">{e.examinerName}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (e) => <Badge variant={statusVariant(e.status)}>{e.status}</Badge>,
    },
    {
      key: 'schedule',
      header: 'Schedule',
      render: (e) => (
        <div className="text-xs">
          <div className="text-on-surface">{formatPKTWindow(e.startAt, e.endAt)}</div>
          <div className="font-mono text-on-surface-variant">
            {formatDurationMinutes(e.durationMinutes)}
          </div>
        </div>
      ),
    },
    {
      key: 'candidates',
      header: 'Candidates',
      render: (e) => {
        if (e.status === ExamStatus.Ongoing) {
          return (
            <div className="w-44 space-y-1">
              <div className="text-xs font-mono text-on-surface">
                {e.enrolledCount} enrolled · {e.inProgressCount} in progress
              </div>
              <ProgressBar value={e.inProgressCount + e.submittedCount} max={Math.max(1, e.enrolledCount)} />
            </div>
          );
        }
        if (e.status === ExamStatus.Completed) {
          return (
            <span className="text-xs font-mono text-on-surface">
              {e.submittedCount} submitted · {e.gradedCount} graded
            </span>
          );
        }
        return (
          <span className="text-xs font-mono text-on-surface-variant">
            {e.enrolledCount} enrolled
          </span>
        );
      },
    },
    {
      key: 'resultsPublished',
      header: 'Results',
      render: (e) => (
        <Badge variant={e.resultsPublished ? 'answered' : 'unvisited'}>
          {e.resultsPublished ? 'Published' : 'Not published'}
        </Badge>
      ),
    },
  ];

  return (
    <Table
      columns={columns}
      rows={exams}
      keyField="examId"
      caption="All platform exams"
      onRowClick={onSelectExam}
    />
  );
}
