import React, { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { adminQuestionsApi } from '../../../api/adminQuestionsApi';
import { Difficulty, QuestionTypeLabels } from '../../../utils/constants';
import { Badge } from '../../../components/ui/Badge';
import { Drawer } from '../../../components/ui/Drawer';
import { ErrorState } from '../../../components/ui/ErrorState';
import { SafeInlineCode } from '../../../components/ui/SafeInlineCode';
import { Skeleton } from '../../../components/ui/Skeleton';

function difficultyVariant(difficulty) {
  if (difficulty === Difficulty.Easy) return 'answered';
  if (difficulty === Difficulty.Medium) return 'review';
  return 'danger';
}

export function QuestionDetailDrawer({ open, questionId, onClose }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const loadDetail = async (signal) => {
    if (!questionId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await adminQuestionsApi.getQuestionDetail(questionId, { signal });
      if (!signal?.aborted) setDetail(res);
    } catch (err) {
      if (!signal?.aborted) setError(err);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    if (!open || !questionId) return;
    const controller = new AbortController();
    loadDetail(controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, questionId]);

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={detail ? `Question ${detail.id}` : 'Question Detail'}
      subtitle="Read-only admin inspection"
      width="w-[480px]"
    >
      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : error ? (
        <ErrorState message={error.message} onRetry={() => loadDetail()} />
      ) : detail ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="primary">
              {QuestionTypeLabels[detail.type] || detail.type}
            </Badge>
            <Badge variant="unvisited">{detail.category}</Badge>
            <Badge variant={difficultyVariant(detail.difficulty)}>{detail.difficulty}</Badge>
            <span className="font-mono text-xs font-semibold text-on-surface ml-auto">
              {detail.marks} pts
            </span>
          </div>

          <div className="p-4 rounded-xl bg-surface-container-low border border-border-subtle exam-prose text-on-surface">
            <SafeInlineCode text={detail.text} />
          </div>

          {detail.options && detail.options.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                Options
              </h3>
              <div className="space-y-2">
                {detail.options.map((opt) => (
                  <div
                    key={opt.id}
                    className={`px-3.5 py-2.5 rounded-lg border text-sm flex items-center justify-between gap-2 ${
                      opt.isCorrect
                        ? 'bg-answered-bg border-answered-border text-answered font-medium'
                        : 'bg-surface-container-lowest border-border-subtle text-on-surface'
                    }`}
                  >
                    <span>
                      <SafeInlineCode text={opt.text} />
                    </span>
                    {opt.isCorrect && <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={2} />}
                  </div>
                ))}
              </div>
            </div>
          )}

          {detail.markingScheme && (
            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                Marking Scheme
              </h3>
              <p className="text-sm text-on-surface bg-surface-container-low rounded-lg p-3 border border-border-subtle">
                {detail.markingScheme}
              </p>
            </div>
          )}

          <div className="pt-3 border-t border-border-subtle flex items-center justify-between text-xs text-on-surface-variant">
            <span>Created by {detail.createdByName}</span>
            <span>
              Used in {detail.usedInExams} {detail.usedInExams === 1 ? 'exam' : 'exams'}
            </span>
          </div>
        </div>
      ) : null}
    </Drawer>
  );
}
