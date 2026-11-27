import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Info, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import { examinerGradingApi } from '../../../api/examinerGradingApi';
import { examinerResultsApi } from '../../../api/examinerResultsApi';
import { usePreferences } from '../../../context/PreferencesContext';
import { GradingLayout, IncidentTypeLabels, QuestionType } from '../../../utils/constants';
import { formatMarks, formatPKTDateTime } from '../../../utils/formatters';
import { AppShell } from '../../../components/layout/AppShell';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { Drawer } from '../../../components/ui/Drawer';
import { ErrorState } from '../../../components/ui/ErrorState';
import { Skeleton } from '../../../components/ui/Skeleton';
import { PaperNavigator } from '../../../components/examiner/PaperNavigator';
import { ScorePill } from '../../../components/examiner/ScorePill';
import { ScriptQuestionCard } from '../../../components/examiner/ScriptQuestionCard';

export function ScriptEvaluatorPage() {
  const { examId, attemptId } = useParams();
  const navigate = useNavigate();
  const { preferences } = usePreferences();

  const [script, setScript] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [savingQId, setSavingQId] = useState(null);
  const [finalizeOpen, setFinalizeOpen] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [rubricQuestion, setRubricQuestion] = useState(null);

  const loadScript = useCallback(
    async (signal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await examinerGradingApi.getScript(attemptId, { signal });
        if (!signal?.aborted) setScript(res);
      } catch (err) {
        if (!signal?.aborted) setError(err);
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [attemptId]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadScript(controller.signal);
    return () => controller.abort();
  }, [loadScript]);

  const handleSaveGrade = async (attemptQuestionId, payload) => {
    setSavingQId(attemptQuestionId);
    try {
      await examinerGradingApi.gradeQuestion(attemptId, attemptQuestionId, payload);
      toast.success('Marks and feedback saved');
      await loadScript();
    } catch (err) {
      toast.error(err?.message || 'Failed to save marks');
    } finally {
      setSavingQId(null);
    }
  };

  const handleFinalize = async () => {
    if (finalizing) return;
    setFinalizing(true);
    try {
      const res = await examinerGradingApi.finalizeScript(attemptId);
      toast.success('Script marked as evaluated');
      setFinalizeOpen(false);
      if (preferences.autoAdvance && res.nextUngradedAttemptId) {
        navigate(`/examiner/exams/${examId}/grading/${res.nextUngradedAttemptId}`);
      } else {
        await loadScript();
      }
    } catch (err) {
      toast.error(err?.message || 'Cannot finalize script');
    } finally {
      setFinalizing(false);
    }
  };

  const handlePublishResults = async () => {
    if (publishing) return;
    setPublishing(true);
    try {
      await examinerResultsApi.publishResults(examId);
      toast.success('Results published — candidates can now view their scores');
      await loadScript();
    } catch (err) {
      toast.error(err?.message || 'Cannot publish results yet');
    } finally {
      setPublishing(false);
    }
  };

  const writtenQuestions = (script?.questions || []).filter(
    (q) => q.type === QuestionType.Written
  );
  const allWrittenGraded = writtenQuestions.every(
    (q) => q.awardedMarks !== null && q.awardedMarks !== undefined
  );

  const isStacked = preferences.gradingLayout === GradingLayout.StackedDrawer;

  return (
    <AppShell
      breadcrumbs={[
        { label: 'Exams', to: '/examiner/exams' },
        { label: script?.examTitle || 'Exam' },
        { label: 'Grading', to: `/examiner/exams/${examId}/grading` },
        { label: script?.candidateLabel || 'Script' },
      ]}
    >
      <div className="space-y-6 pb-12">
        <Link
          to={`/examiner/exams/${examId}/grading`}
          className="inline-flex items-center gap-1.5 text-sm text-on-surface-variant hover:text-on-surface"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
          Back to grading queue
        </Link>

        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-96 w-full" />
          </div>
        ) : error ? (
          <ErrorState message={error.message} onRetry={() => loadScript()} />
        ) : script ? (
          <>
            {script.resultsPublished && (
              <div className="rounded-xl bg-info-bg border border-info-border p-4 flex items-center gap-3 text-sm text-info">
                <Info className="w-5 h-5 shrink-0" strokeWidth={1.5} />
                <span>
                  Results are published. Changes are made by resolving a dispute.
                </span>
              </div>
            )}

            {/* Header Card */}
            <Card className="flex items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <h1 className="text-xl font-bold text-on-surface">{script.candidateLabel}</h1>
                  {script.isGraded && <Badge variant="answered">Evaluated</Badge>}
                </div>
                <p className="text-xs text-on-surface-variant mt-1">
                  Submitted {formatPKTDateTime(script.submittedAt)} · Auto{' '}
                  <span className="font-mono font-semibold text-on-surface">
                    {formatMarks(script.autoScore)}
                  </span>{' '}
                  + Written{' '}
                  <span className="font-mono font-semibold text-on-surface">
                    {formatMarks(script.writtenScore)}
                  </span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <ScorePill
                  score={script.autoScore + script.writtenScore}
                  totalMarks={script.totalMarks}
                />

                {!script.resultsPublished && !script.isGraded && (
                  <Button
                    disabled={!allWrittenGraded}
                    onClick={() => setFinalizeOpen(true)}
                  >
                    <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} />
                    Mark script as evaluated
                  </Button>
                )}

                {!script.resultsPublished && script.isGraded && !script.nextUngradedAttemptId && (
                  <Button loading={publishing} onClick={handlePublishResults}>
                    <Send className="w-4 h-4" strokeWidth={1.5} />
                    Publish results
                  </Button>
                )}

                {script.resultsPublished && (
                  <Link to={`/examiner/exams/${examId}/results`}>
                    <Button variant="secondary">View results</Button>
                  </Link>
                )}

                {script.nextUngradedAttemptId && (
                  <Button
                    variant="secondary"
                    onClick={() =>
                      navigate(`/examiner/exams/${examId}/grading/${script.nextUngradedAttemptId}`)
                    }
                  >
                    Next ungraded script
                    <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                  </Button>
                )}
              </div>
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Questions Column */}
              <div className={`${isStacked ? 'lg:col-span-9' : 'lg:col-span-8'} space-y-5`}>
                {script.questions.map((q) => (
                  <ScriptQuestionCard
                    key={q.attemptQuestionId}
                    question={q}
                    readOnly={script.resultsPublished}
                    saving={savingQId === q.attemptQuestionId}
                    onSaveGrade={handleSaveGrade}
                    onOpenRubricDrawer={isStacked ? (item) => setRubricQuestion(item) : undefined}
                  />
                ))}

                {/* Bottom Finalize & Publish Action Bar */}
                {!script.resultsPublished && (
                  <Card className="flex flex-wrap items-center justify-between gap-4">
                    <div className="text-sm text-on-surface-variant">
                      {!script.isGraded
                        ? allWrittenGraded
                          ? 'All written responses are graded. Finalize this script to lock marks.'
                          : 'Save marks for all written responses above to finalize this script.'
                        : script.nextUngradedAttemptId
                          ? 'This script is evaluated. Proceed to the next ungraded script.'
                          : 'All submitted scripts are evaluated. Publish results so candidates can view their scores.'}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {!script.isGraded && (
                        <Button
                          disabled={!allWrittenGraded}
                          onClick={() => setFinalizeOpen(true)}
                        >
                          <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} />
                          Finalize script
                        </Button>
                      )}
                      {script.isGraded && !script.nextUngradedAttemptId && (
                        <Button loading={publishing} onClick={handlePublishResults}>
                          <Send className="w-4 h-4" strokeWidth={1.5} />
                          Publish results to candidates
                        </Button>
                      )}
                    </div>
                  </Card>
                )}
              </div>

              {/* Right Column: Rubric (in SplitScreen) + Navigator + Signals */}
              <div className={`${isStacked ? 'lg:col-span-3' : 'lg:col-span-4'} space-y-5 lg:sticky lg:top-20`}>
                {!isStacked && writtenQuestions.length > 0 && (
                  <Card className="space-y-3">
                    <h2 className="text-sm font-semibold text-on-surface">
                      Model Answers & Rubrics
                    </h2>
                    <div className="space-y-3 max-h-64 overflow-y-auto">
                      {writtenQuestions.map((wq) => (
                        <div
                          key={wq.attemptQuestionId}
                          className="p-3 rounded-lg bg-surface-container-low border border-border-subtle text-xs space-y-1"
                        >
                          <div className="font-mono font-semibold text-primary">
                            Question {wq.order} ({formatMarks(wq.marks)} pts)
                          </div>
                          <p className="text-on-surface leading-relaxed">
                            {wq.modelAnswer || 'No model answer provided.'}
                          </p>
                        </div>
                      ))}
                    </div>
                  </Card>
                )}

                <PaperNavigator
                  questions={script.questions}
                  onJump={(order) => {
                    const el = document.getElementById(`script-q-${order}`);
                    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                />

                <Card className="space-y-3">
                  <h2 className="text-sm font-semibold text-on-surface">Incident signals</h2>
                  <p className="text-xs text-on-surface-variant">Signals, not proof</p>
                  {(script.signals || []).length === 0 ? (
                    <p className="text-xs text-on-surface-variant">No signals recorded.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {script.signals.map((sig, i) => (
                        <Badge key={i} variant="review">
                          {IncidentTypeLabels[sig.type] || sig.type}: {sig.count}
                        </Badge>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            </div>
          </>
        ) : null}
      </div>

      <ConfirmDialog
        open={finalizeOpen}
        onClose={() => setFinalizeOpen(false)}
        onConfirm={handleFinalize}
        loading={finalizing}
        title="Mark script as evaluated?"
        message="All written questions have been graded. Finalizing will mark this script as complete."
        confirmLabel="Mark evaluated"
      />

      <Drawer
        open={Boolean(rubricQuestion)}
        onClose={() => setRubricQuestion(null)}
        title={`Model Answer · Q${rubricQuestion?.order || ''}`}
        width="w-[420px]"
      >
        <p className="text-sm text-on-surface leading-relaxed">
          {rubricQuestion?.modelAnswer || 'No model answer provided.'}
        </p>
      </Drawer>
    </AppShell>
  );
}
