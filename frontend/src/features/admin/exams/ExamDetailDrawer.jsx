import React, { useEffect, useState } from 'react';
import { adminExamsApi } from '../../../api/adminExamsApi';
import { formatDurationMinutes, formatPKTWindow } from '../../../utils/formatters';
import { Badge } from '../../../components/ui/Badge';
import { Drawer } from '../../../components/ui/Drawer';
import { ErrorState } from '../../../components/ui/ErrorState';
import { Skeleton } from '../../../components/ui/Skeleton';

export function ExamDetailDrawer({ open, examId, onClose }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const loadDetail = async (signal) => {
    if (!examId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await adminExamsApi.getExamDetail(examId, { signal });
      if (!signal?.aborted) setDetail(res);
    } catch (err) {
      if (!signal?.aborted) setError(err);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    if (!open || !examId) return;
    const controller = new AbortController();
    loadDetail(controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, examId]);

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={detail?.title || 'Exam Details'}
      subtitle="Read-only exam overview"
      width="w-[480px]"
    >
      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      ) : error ? (
        <ErrorState message={error.message} onRetry={() => loadDetail()} />
      ) : detail ? (
        <div className="space-y-5 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-on-surface-variant">Examiner: {detail.examinerName}</span>
            <Badge variant="primary">{detail.status}</Badge>
          </div>

          <div className="bg-surface-container-low rounded-xl border border-border-subtle p-4 space-y-2.5 text-xs">
            <div className="flex justify-between">
              <span className="text-on-surface-variant">Schedule</span>
              <span className="font-medium text-on-surface">
                {formatPKTWindow(detail.startAt, detail.endAt)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-on-surface-variant">Duration</span>
              <span className="font-mono font-medium text-on-surface">
                {formatDurationMinutes(detail.durationMinutes)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-on-surface-variant">Questions / Total Marks</span>
              <span className="font-mono font-medium text-on-surface">
                {detail.questionCount} questions · {detail.totalMarks} marks
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-on-surface-variant">Pass Percentage</span>
              <span className="font-mono font-medium text-on-surface">{detail.passPercentage}%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-on-surface-variant">Shuffle Questions / Options</span>
              <span className="font-mono font-medium text-on-surface">
                {detail.shuffleQuestions ? 'Yes' : 'No'} / {detail.shuffleOptions ? 'Yes' : 'No'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-on-surface-variant">Results</span>
              <span className="font-medium text-on-surface">
                {detail.resultsPublished ? 'Published' : 'Not published'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-lg bg-surface-container-low p-3">
              <div className="text-[11px] text-on-surface-variant">Enrolled</div>
              <div className="font-mono text-lg font-bold text-on-surface">{detail.enrolledCount}</div>
            </div>
            <div className="rounded-lg bg-surface-container-low p-3">
              <div className="text-[11px] text-on-surface-variant">In Progress</div>
              <div className="font-mono text-lg font-bold text-on-surface">{detail.inProgressCount}</div>
            </div>
            <div className="rounded-lg bg-surface-container-low p-3">
              <div className="text-[11px] text-on-surface-variant">Submitted</div>
              <div className="font-mono text-lg font-bold text-on-surface">{detail.submittedCount}</div>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
              Candidate Instructions
            </h3>
            <ol className="space-y-2 list-decimal list-inside text-xs text-on-surface leading-relaxed">
              {(detail.instructions || []).map((inst, idx) => (
                <li key={idx}>{inst}</li>
              ))}
            </ol>
          </div>
        </div>
      ) : null}
    </Drawer>
  );
}
