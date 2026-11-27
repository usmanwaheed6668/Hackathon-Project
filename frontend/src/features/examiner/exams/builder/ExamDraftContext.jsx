import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { examinerExamsApi } from '../../../../api/examinerExamsApi';
import { useDraftSaveStatus } from '../../../../hooks/useDraftSaveStatus';
import { useUnsavedChangesGuard } from '../../../../hooks/useUnsavedChangesGuard';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';

const ExamDraftContext = createContext(null);

export function ExamDraftProvider({ examId, children }) {
  const navigate = useNavigate();
  const [exam, setExam] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const saveState = useDraftSaveStatus();
  const blocker = useUnsavedChangesGuard(saveState.isDirty);

  const loadExam = useCallback(
    async (signal) => {
      if (!examId) return;
      setLoading(true);
      setError(null);
      try {
        const res = await examinerExamsApi.getExam(examId, { signal });
        if (!signal?.aborted) {
          setExam(res);
        }
      } catch (err) {
        if (!signal?.aborted) setError(err);
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [examId]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadExam(controller.signal);
    return () => controller.abort();
  }, [loadExam]);

  const previewAsCandidate = useCallback(async () => {
    if (previewLoading) return;
    setPreviewLoading(true);
    try {
      const { attemptId } = await examinerExamsApi.createSandbox(examId);
      navigate(`/attempt/${attemptId}`);
    } catch (err) {
      toast.error(err?.message || 'Unable to launch sandbox preview');
    } finally {
      setPreviewLoading(false);
    }
  }, [examId, navigate, previewLoading]);

  const validity = exam
    ? {
        details: Boolean(
          exam.title?.trim().length >= 3 &&
            exam.instructions?.trim().length > 0 &&
            Date.parse(exam.endAt) > Date.parse(exam.startAt)
        ),
        questions:
          exam.questions?.length > 0 &&
          Math.abs((exam.assignedMarks || 0) - (exam.totalMarks || 0)) < 0.01,
        candidates: (exam.enrolledCount || 0) > 0,
        review: exam.isPublished,
      }
    : {};

  return (
    <ExamDraftContext.Provider
      value={{
        exam,
        setExam,
        loading,
        error,
        reloadExam: () => loadExam(),
        validity,
        previewAsCandidate,
        previewLoading,
        ...saveState,
      }}
    >
      {children}

      <ConfirmDialog
        open={blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        onConfirm={() => {
          saveState.setIsDirty(false);
          blocker.proceed?.();
        }}
        title="Unsaved changes"
        message="You have unsaved changes in this exam builder. Discard them and leave?"
        confirmLabel="Discard"
        cancelLabel="Stay"
        variant="danger"
      />
    </ExamDraftContext.Provider>
  );
}

export function useExamDraft() {
  const ctx = useContext(ExamDraftContext);
  if (!ctx) throw new Error('useExamDraft must be used inside ExamDraftProvider');
  return ctx;
}
