import React, { useEffect, useState } from 'react';
import { CheckCircle2, Save } from 'lucide-react';
import { QuestionType, QuestionTypeLabels } from '../../utils/constants';
import { countWords, formatMarks } from '../../utils/formatters';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { SafeInlineCode } from '../ui/SafeInlineCode';
import { Textarea } from '../ui/Textarea';
import { GradeInput } from './GradeInput';

export function ScriptQuestionCard({
  question,
  readOnly = false,
  onSaveGrade,
  onOpenRubricDrawer,
  saving = false,
}) {
  const [marks, setMarks] = useState(
    question.awardedMarks !== null && question.awardedMarks !== undefined
      ? String(question.awardedMarks)
      : ''
  );
  const [feedback, setFeedback] = useState(question.feedback || '');

  useEffect(() => {
    setMarks(
      question.awardedMarks !== null && question.awardedMarks !== undefined
        ? String(question.awardedMarks)
        : ''
    );
    setFeedback(question.feedback || '');
  }, [question]);

  const isWritten = question.type === QuestionType.Written;
  const numMarks = Number(marks);
  const marksValid =
    marks !== '' &&
    !Number.isNaN(numMarks) &&
    numMarks >= 0 &&
    numMarks <= question.marks &&
    Math.round(numMarks * 2) === numMarks * 2;

  const marksError =
    marks !== '' && !marksValid
      ? `Enter marks between 0 and ${formatMarks(question.marks)} in 0.5 increments.`
      : '';

  const isDirty =
    String(question.awardedMarks ?? '') !== marks ||
    (question.feedback || '') !== feedback;

  return (
    <Card id={`script-q-${question.order}`} className="space-y-4">
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-border-subtle">
        <div className="flex items-center gap-2">
          <Badge variant="primary" className="font-mono">
            Question {question.order}
          </Badge>
          <span className="text-xs font-medium text-on-surface-variant">
            {QuestionTypeLabels[question.type] || question.type}
          </span>
          {question.isAutoGraded && <Badge variant="unvisited">Auto-graded</Badge>}
        </div>

        <span className="font-mono text-sm font-semibold text-on-surface">
          {question.awardedMarks !== null && question.awardedMarks !== undefined
            ? `+${formatMarks(question.awardedMarks)} / ${formatMarks(question.marks)} pts`
            : `— / ${formatMarks(question.marks)} pts`}
        </span>
      </div>

      <div className="exam-prose text-on-surface">
        <SafeInlineCode text={question.text} />
      </div>

      {!isWritten ? (
        <div className="space-y-2">
          {(question.options || []).map((opt) => (
            <div
              key={opt.id}
              className={`px-3.5 py-2.5 rounded-lg border text-sm flex items-center justify-between gap-2 ${
                opt.isCorrect && opt.selected
                  ? 'bg-answered-bg border-answered-border text-answered font-medium'
                  : opt.selected && !opt.isCorrect
                  ? 'bg-danger-bg border-danger-border text-danger'
                  : opt.isCorrect
                  ? 'bg-surface-container-low border-answered-border text-on-surface'
                  : 'bg-surface-container-lowest border-border-subtle text-on-surface-variant'
              }`}
            >
              <span>
                <SafeInlineCode text={opt.text} />
              </span>
              <div className="flex items-center gap-2 text-xs shrink-0">
                {opt.selected && <Badge variant="info">Selected</Badge>}
                {opt.isCorrect && (
                  <span className="inline-flex items-center gap-1 text-answered font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2} />
                    Correct
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl bg-surface-container-low border border-border-subtle p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-on-surface-variant">
              <span className="font-semibold uppercase tracking-wider">Candidate Response</span>
              <span className="font-mono">
                {countWords(question.writtenText)} words · {(question.writtenText || '').length} chars
              </span>
            </div>
            <p className="text-sm text-on-surface whitespace-pre-wrap leading-relaxed">
              {question.writtenText || 'No response submitted.'}
            </p>
          </div>

          {onOpenRubricDrawer && (
            <button
              type="button"
              onClick={() => onOpenRubricDrawer(question)}
              className="text-xs font-medium text-primary hover:underline cursor-pointer"
            >
              View model answer / rubric
            </button>
          )}

          <div className="pt-2 space-y-3 border-t border-border-subtle">
            <GradeInput
              value={marks}
              maxMarks={question.marks}
              onChange={setMarks}
              disabled={readOnly || saving}
              error={marksError}
            />

            <Textarea
              label="Examiner remarks"
              hint="Shown to the candidate after results are published"
              rows={3}
              maxLength={1000}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              disabled={readOnly || saving}
              placeholder="Optional feedback on this response..."
            />

            {!readOnly && (
              <div className="flex justify-end">
                <Button
                  size="sm"
                  loading={saving}
                  disabled={!marksValid || !isDirty}
                  onClick={() =>
                    onSaveGrade(question.attemptQuestionId, {
                      awardedMarks: numMarks,
                      feedback,
                    })
                  }
                >
                  <Save className="w-3.5 h-3.5" strokeWidth={1.5} />
                  Save feedback and marks
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
