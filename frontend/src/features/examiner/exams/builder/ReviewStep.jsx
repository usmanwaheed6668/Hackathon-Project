import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Send, Unlock } from 'lucide-react';
import toast from 'react-hot-toast';
import { examinerExamsApi } from '../../../../api/examinerExamsApi';
import { MultiSelectScoringLabels } from '../../../../utils/constants';
import { formatDurationMinutes, formatMarks, formatPKTWindow } from '../../../../utils/formatters';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';
import { Card } from '../../../../components/ui/Card';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { ErrorState } from '../../../../components/ui/ErrorState';
import { Skeleton } from '../../../../components/ui/Skeleton';
import { useExamDraft } from './ExamDraftContext';

export function ReviewStep() {
  const { exam, setExam } = useExamDraft();

  const [review, setReview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [unpublishing, setUnpublishing] = useState(false);

  const loadReview = useCallback(
    async (signal) => {
      if (!exam?.examId) return;
      setLoading(true);
      setError(null);
      try {
        const res = await examinerExamsApi.getReview(exam.examId, { signal });
        if (!signal?.aborted) setReview(res);
      } catch (err) {
        if (!signal?.aborted) setError(err);
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [exam?.examId]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadReview(controller.signal);
    return () => controller.abort();
  }, [loadReview]);

  const handlePublish = async () => {
    if (publishing) return;
    setPublishing(true);
    try {
      const updated = await examinerExamsApi.publishExam(exam.examId);
      setExam(updated);
      setPublishOpen(false);
      toast.success('Exam published');
    } catch (err) {
      toast.error(err?.message || 'Cannot publish exam');
    } finally {
      setPublishing(false);
    }
  };

  const handleUnpublish = async () => {
    if (unpublishing) return;
    setUnpublishing(true);
    try {
      const updated = await examinerExamsApi.unpublishExam(exam.examId);
      setExam(updated);
      toast.success('Exam unpublished');
    } catch (err) {
      toast.error(err?.message || 'Cannot unpublish exam');
    } finally {
      setUnpublishing(false);
    }
  };

  if (loading) return <Skeleton className="h-72 w-full" />;
  if (error) return <ErrorState message={error.message} onRetry={() => loadReview()} />;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left 7 cols: Pre-flight checklist */}
      <Card className="lg:col-span-7 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-on-surface">Pre-publish checklist</h2>
          <Badge variant={review?.canPublish ? 'answered' : 'review'}>
            {review?.canPublish ? 'Ready to publish' : 'Action needed'}
          </Badge>
        </div>

        <div className="divide-y divide-border-subtle">
          {(review?.checks || []).map((chk) => (
            <div key={chk.key} className="py-3 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                {chk.passed ? (
                  <CheckCircle2 className="w-5 h-5 text-answered shrink-0 mt-0.5" strokeWidth={1.5} />
                ) : (
                  <AlertCircle className="w-5 h-5 text-danger shrink-0 mt-0.5" strokeWidth={1.5} />
                )}
                <div>
                  <div className="text-sm font-medium text-on-surface">{chk.label}</div>
                  {!chk.passed && (
                    <div className="text-xs text-danger mt-0.5">{chk.message}</div>
                  )}
                </div>
              </div>

              {!chk.passed && chk.step && (
                <Link
                  to={`/examiner/exams/${exam.examId}/builder/${chk.step}`}
                  className="text-xs font-medium text-primary hover:underline shrink-0"
                >
                  Fix
                </Link>
              )}
            </div>
          ))}
        </div>
      </Card>

      {/* Right 5 cols: Summary & Publish Action */}
      <Card className="lg:col-span-5 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-on-surface">Exam summary</h2>
          <Badge variant={exam.isPublished ? 'answered' : 'unvisited'}>
            {exam.isPublished ? 'Published' : 'Draft'}
          </Badge>
        </div>

        <div className="bg-surface-container-low rounded-xl p-4 space-y-2.5 text-xs">
          <div className="flex justify-between gap-3">
            <span className="text-on-surface-variant">Schedule</span>
            <span className="font-medium text-on-surface text-right">
              {formatPKTWindow(exam.startAt, exam.endAt)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-on-surface-variant">Duration</span>
            <span className="font-mono font-medium text-on-surface">
              {formatDurationMinutes(exam.durationMinutes)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-on-surface-variant">Questions</span>
            <span className="font-mono font-medium text-on-surface">
              {exam.questions?.length || 0} ({formatMarks(exam.assignedMarks)} / {formatMarks(exam.totalMarks)} marks)
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-on-surface-variant">Enrolled</span>
            <span className="font-mono font-medium text-on-surface">
              {exam.enrolledCount} candidates
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-on-surface-variant">Pass mark</span>
            <span className="font-mono font-medium text-on-surface">{exam.passPercentage}%</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-on-surface-variant">Multi-select</span>
            <span className="font-medium text-on-surface text-right">
              {MultiSelectScoringLabels[exam.multiSelectScoring]}
            </span>
          </div>
        </div>

        {!exam.isPublished ? (
          <Button
            className="w-full h-11"
            disabled={!review?.canPublish}
            onClick={() => setPublishOpen(true)}
          >
            <Send className="w-4 h-4" strokeWidth={1.5} />
            Publish exam
          </Button>
        ) : !exam.attemptsExist ? (
          <Button
            variant="secondary"
            className="w-full"
            loading={unpublishing}
            onClick={handleUnpublish}
          >
            <Unlock className="w-4 h-4" strokeWidth={1.5} />
            Unpublish
          </Button>
        ) : null}
      </Card>

      <ConfirmDialog
        open={publishOpen}
        onClose={() => setPublishOpen(false)}
        onConfirm={handlePublish}
        loading={publishing}
        title="Publish this exam?"
        message="Enrolled candidates will see this exam. You can unpublish until the first candidate starts."
        confirmLabel="Publish exam"
      />
    </div>
  );
}
