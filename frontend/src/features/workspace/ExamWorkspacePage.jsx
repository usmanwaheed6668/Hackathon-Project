import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  LayoutGrid,
  Maximize2,
  NotebookPen,
  Send,
  Settings,
  Shield,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { attemptsApi } from '../../api/attemptsApi';
import { useNetwork } from '../../context/NetworkContext';
import { usePreferences } from '../../context/PreferencesContext';
import { useAutosave } from '../../hooks/useAutosave';
import { useHeartbeat } from '../../hooks/useHeartbeat';
import { useOfflineQueue } from '../../hooks/useOfflineQueue';
import { useServerTimer } from '../../hooks/useServerTimer';
import { AttemptStatus, IncidentType, QuestionType } from '../../utils/constants';
import { formatCountdown } from '../../utils/formatters';
import { storage } from '../../utils/storage';
import { AnnouncementBanner } from '../../components/exam/AnnouncementBanner';
import { NetworkBanner } from '../../components/exam/NetworkBanner';
import { QuestionPalette } from '../../components/exam/QuestionPalette';
import { QuestionView } from '../../components/exam/QuestionView';
import { SaveStatusPill } from '../../components/exam/SaveStatusPill';
import { Scratchpad } from '../../components/exam/Scratchpad';
import { SubmitReviewModal } from '../../components/exam/SubmitReviewModal';
import { TimerDisplay } from '../../components/exam/TimerDisplay';
import { TimeUpModal } from '../../components/exam/TimeUpModal';
import { WorkspaceSettings } from '../../components/exam/WorkspaceSettings';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Drawer } from '../../components/ui/Drawer';
import { ErrorState } from '../../components/ui/ErrorState';
import { Skeleton } from '../../components/ui/Skeleton';

export function ExamWorkspacePage() {
  const { attemptId } = useParams();
  const navigate = useNavigate();
  const { status: netStatus, isOnline } = useNetwork();
  const { preferences } = usePreferences();

  const [attempt, setAttempt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [answers, setAnswers] = useState({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [announcements, setAnnouncements] = useState([]);
  const [dismissedAnnIds, setDismissedAnnIds] = useState(new Set());

  const [scratchpadOpen, setScratchpadOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [paletteDrawerOpen, setPaletteDrawerOpen] = useState(false);
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [timeUpOpen, setTimeUpOpen] = useState(false);
  const [timeUpPendingReconnect, setTimeUpPendingReconnect] = useState(false);
  const [timeUpRetrying, setTimeUpRetrying] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reconnectedCount, setReconnectedCount] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(Boolean(document.fullscreenElement));

  const timeUpHandledRef = useRef(false);
  const flushQueueRef = useRef(null);
  const lastAnnouncementId = announcements.length > 0 ? announcements[announcements.length - 1].id : '';

  const confirmTimeUpSubmission = useCallback(async () => {
    if (!navigator.onLine) {
      setTimeUpPendingReconnect(true);
      setTimeUpOpen(true);
      return;
    }
    setTimeUpRetrying(true);
    try {
      await flushQueueRef.current?.();
      await attemptsApi.submitAttempt(attemptId);
      setTimeUpPendingReconnect(false);
      setTimeUpOpen(true);
    } catch (err) {
      if (err?.status === 409 || err?.code === 'AttemptClosed' || err?.code === 'AlreadySubmitted') {
        setTimeUpPendingReconnect(false);
        setTimeUpOpen(true);
      } else {
        setTimeUpPendingReconnect(true);
        setTimeUpOpen(true);
      }
    } finally {
      setTimeUpRetrying(false);
    }
  }, [attemptId]);

  const handleTimeUp = useCallback(async () => {
    if (timeUpHandledRef.current) return;
    timeUpHandledRef.current = true;
    await confirmTimeUpSubmission();
  }, [confirmTimeUpSubmission]);

  const { remainingSeconds, updateServerTime } = useServerTimer(
    attempt?.serverNow,
    attempt?.deadline,
    handleTimeUp,
    Boolean(attempt && attempt.status === AttemptStatus.InProgress)
  );

  const handleSyncResult = useCallback(
    ({ acceptedCount, serverNow, deadline, status }) => {
      updateServerTime(serverNow, deadline);
      if (status && status !== AttemptStatus.InProgress) {
        setTimeUpOpen(true);
      }
      if (acceptedCount > 0) {
        setReconnectedCount(acceptedCount);
      }
    },
    [updateServerTime]
  );

  useEffect(() => {
    if (reconnectedCount <= 0) return;
    const id = setTimeout(() => setReconnectedCount(0), 5000);
    return () => clearTimeout(id);
  }, [reconnectedCount]);

  const { queuedAnswersCount, enqueueAnswer, enqueueIncident, flushQueue } = useOfflineQueue(
    attemptId,
    {
      isOnline,
      onSyncResult: handleSyncResult,
      onAttemptClosed: () => setTimeUpOpen(true),
    }
  );
  flushQueueRef.current = flushQueue;

  const { saveStatus, setSaveStatus, lastSavedAt, setLastSavedAt, triggerSave } = useAutosave({
    attemptId,
    isOnline,
    enqueueAnswer,
    onAttemptClosed: () => setTimeUpOpen(true),
  });

  const loadAttempt = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await attemptsApi.getAttempt(attemptId);
      if (data.status !== AttemptStatus.InProgress) {
        navigate(`/attempt/${attemptId}/submitted`, { replace: true });
        return;
      }

      const initialAnswers = {};
      let latestSaved = null;
      (data.questions || []).forEach((q) => {
        initialAnswers[q.attemptQuestionId] = {
          selectedOptionIds: q.answer?.selectedOptionIds || [],
          writtenText: q.answer?.writtenText || '',
          isMarkedForReview: !!q.answer?.isMarkedForReview,
          savedAt: q.answer?.savedAt || null,
        };
        if (q.answer?.savedAt && (!latestSaved || q.answer.savedAt > latestSaved)) {
          latestSaved = q.answer.savedAt;
        }
      });

      // Replay queued items from localStorage over server state
      const queued = storage.get(`es_queue_${attemptId}`, null);
      if (queued && queued.answers) {
        Object.values(queued.answers).forEach((qItem) => {
          initialAnswers[qItem.attemptQuestionId] = {
            selectedOptionIds: qItem.selectedOptionIds || [],
            writtenText: qItem.writtenText || '',
            isMarkedForReview: !!qItem.isMarkedForReview,
            savedAt: initialAnswers[qItem.attemptQuestionId]?.savedAt || null,
          };
        });
      }

      setAttempt(data);
      setAnswers(initialAnswers);
      setAnnouncements(data.announcements || []);
      if (latestSaved) setLastSavedAt(latestSaved);
      updateServerTime(data.serverNow, data.deadline);
    } catch (err) {
      setLoadError(err);
    } finally {
      setLoading(false);
    }
  }, [attemptId, navigate, setLastSavedAt, updateServerTime]);

  useEffect(() => {
    loadAttempt();
  }, [loadAttempt]);

  useHeartbeat({
    attemptId,
    enabled: Boolean(attempt && attempt.status === AttemptStatus.InProgress && !timeUpOpen),
    lastAnnouncementId,
    onServerUpdate: (res) => {
      updateServerTime(res.serverNow, res.deadline);
      if (res.announcements && res.announcements.length > 0) {
        setAnnouncements((prev) => {
          const existingIds = new Set(prev.map((a) => a.id));
          const fresh = res.announcements.filter((a) => !existingIds.has(a.id));
          return fresh.length > 0 ? [...prev, ...fresh] : prev;
        });
      }
      if (res.status && res.status !== AttemptStatus.InProgress) {
        setTimeUpOpen(true);
      }
    },
    onRecovered: () => {
      flushQueue();
    },
  });

  const recordIncident = useCallback(
    (type, details) => {
      if (!attempt || attempt.isSandbox) return;
      if (isOnline) {
        attemptsApi.postIncident(attemptId, { type, details }).catch(() => {
          enqueueIncident({ type, details });
        });
      } else {
        enqueueIncident({ type, details });
      }
    },
    [attempt, attemptId, isOnline, enqueueIncident]
  );

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        recordIncident(IncidentType.TabHidden, 'Tab or window hidden');
      }
    };
    const onFullscreen = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      if (!active) {
        recordIncident(IncidentType.FullscreenExit, 'Exited fullscreen mode');
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('fullscreenchange', onFullscreen);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('fullscreenchange', onFullscreen);
    };
  }, [recordIncident]);

  const questions = attempt?.questions || [];
  const currentQuestion = questions[currentIndex] || null;
  const currentAnswer = currentQuestion
    ? answers[currentQuestion.attemptQuestionId] || {
        selectedOptionIds: [],
        writtenText: '',
        isMarkedForReview: false,
      }
    : null;

  const updateAnswer = useCallback(
    (attemptQuestionId, updater, immediate = false) => {
      setAnswers((prev) => {
        const current = prev[attemptQuestionId] || {
          selectedOptionIds: [],
          writtenText: '',
          isMarkedForReview: false,
        };
        const next = updater(current);
        triggerSave(attemptQuestionId, next, immediate);
        return { ...prev, [attemptQuestionId]: next };
      });
    },
    [triggerSave]
  );

  const handleSelectOption = useCallback(
    (optionId) => {
      if (!currentQuestion) return;
      const isMulti = currentQuestion.type === QuestionType.MultiSelect;
      updateAnswer(
        currentQuestion.attemptQuestionId,
        (cur) => {
          if (isMulti) {
            const exists = cur.selectedOptionIds.includes(optionId);
            const selectedOptionIds = exists
              ? cur.selectedOptionIds.filter((id) => id !== optionId)
              : [...cur.selectedOptionIds, optionId];
            return { ...cur, selectedOptionIds };
          }
          return { ...cur, selectedOptionIds: [optionId] };
        },
        false
      );
    },
    [currentQuestion, updateAnswer]
  );

  const handleWrittenChange = useCallback(
    (text) => {
      if (!currentQuestion) return;
      updateAnswer(
        currentQuestion.attemptQuestionId,
        (cur) => ({ ...cur, writtenText: text }),
        false
      );
    },
    [currentQuestion, updateAnswer]
  );

  const handleToggleReview = useCallback(() => {
    if (!currentQuestion) return;
    updateAnswer(
      currentQuestion.attemptQuestionId,
      (cur) => ({ ...cur, isMarkedForReview: !cur.isMarkedForReview }),
      true
    );
  }, [currentQuestion, updateAnswer]);

  const handleClearResponse = useCallback(() => {
    if (!currentQuestion) return;
    updateAnswer(
      currentQuestion.attemptQuestionId,
      (cur) => ({ ...cur, selectedOptionIds: [], writtenText: '' }),
      true
    );
  }, [currentQuestion, updateAnswer]);

  // Keyboard shortcuts: Left/Right navigate, F flags, 1-6 select
  useEffect(() => {
    const onKeyDown = (e) => {
      if (submitModalOpen || timeUpOpen || scratchpadOpen) return;
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'textarea' || tag === 'input' || tag === 'select' || e.target?.isContentEditable) {
        return;
      }

      if (e.key === 'ArrowLeft') {
        setCurrentIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'ArrowRight') {
        setCurrentIndex((i) => Math.min(questions.length - 1, i + 1));
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        handleToggleReview();
      } else if (/^[1-6]$/.test(e.key) && currentQuestion?.options?.length) {
        const idx = Number(e.key) - 1;
        if (currentQuestion.options[idx]) {
          handleSelectOption(currentQuestion.options[idx].id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    questions.length,
    currentQuestion,
    handleToggleReview,
    handleSelectOption,
    submitModalOpen,
    timeUpOpen,
    scratchpadOpen,
  ]);

  useEffect(() => {
    if (timeUpOpen && timeUpPendingReconnect && isOnline) {
      confirmTimeUpSubmission();
    }
  }, [timeUpOpen, timeUpPendingReconnect, isOnline, confirmTimeUpSubmission]);

  const handleFinalSubmit = async () => {
    if (submitting) return;
    if (!isOnline) {
      toast.error('You are offline. Reconnect to sync your answers before submitting.');
      return;
    }
    setSubmitting(true);
    try {
      await flushQueue();
      await attemptsApi.submitAttempt(attemptId);
      setSaveStatus('saved');
      navigate(`/attempt/${attemptId}/submitted`, { replace: true });
    } catch (err) {
      toast.error(err?.message || 'Submission failed. Please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  const enterFullscreen = async () => {
    try {
      await document.documentElement.requestFullscreen();
    } catch {
      toast.error('Fullscreen could not be enabled by your browser.');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-surface p-8 space-y-6 max-w-[1440px] mx-auto">
        <Skeleton className="h-16 w-full" />
        <div className="grid grid-cols-12 gap-6">
          <div className="col-span-8">
            <Skeleton className="h-96 w-full" />
          </div>
          <div className="col-span-4">
            <Skeleton className="h-96 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center p-8">
        <ErrorState
          className="max-w-md w-full"
          message={loadError.message || 'Unable to load exam workspace.'}
          onRetry={loadAttempt}
        />
      </div>
    );
  }

  const visibleAnnouncements = announcements.filter((a) => !dismissedAnnIds.has(a.id));
  const isLowTime = remainingSeconds != null && remainingSeconds > 0 && remainingSeconds < 300;
  const layout = preferences.layout || 'paletteRight';

  const paletteNode = (
    <div className="hidden lg:block w-[320px] shrink-0 sticky top-24">
      <QuestionPalette
        questions={questions}
        answers={answers}
        currentIndex={currentIndex}
        onSelect={(idx) => {
          setCurrentIndex(idx);
          setPaletteDrawerOpen(false);
        }}
        onSubmitClick={() => setSubmitModalOpen(true)}
      />
    </div>
  );

  return (
    <div
      className={`min-h-screen bg-surface text-on-surface flex flex-col ${
        attempt?.isSandbox ? 'border-t-4 border-dashed border-primary' : ''
      }`}
    >
      {/* Fixed 64px Top Bar (wraps cleanly on small screens) */}
      <header className="sticky top-0 z-40 min-h-16 bg-surface-container-lowest border-b border-border-subtle px-4 lg:px-6 py-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center text-on-primary shrink-0">
            <Shield className="w-4 h-4" strokeWidth={1.5} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-semibold text-on-surface truncate max-w-[180px] sm:max-w-xs">
                {attempt.examTitle}
              </h1>
              {attempt.isSandbox && (
                <Badge variant="primary">Sandbox preview - nothing is recorded</Badge>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <TimerDisplay remainingSeconds={remainingSeconds} />
          <SaveStatusPill
            saveStatus={saveStatus}
            lastSavedAt={lastSavedAt}
            queuedCount={queuedAnswersCount}
            isOnline={isOnline}
          />
        </div>

        <div className="flex items-center gap-2 relative">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setPaletteDrawerOpen(true)}
            aria-label="Open question navigator"
            className={layout === 'focus' ? '' : 'lg:hidden'}
          >
            <LayoutGrid className="w-4 h-4" strokeWidth={1.5} />
            <span className="hidden sm:inline">Questions</span>
          </Button>

          {!isFullscreen && (
            <Button
              variant="ghost"
              size="sm"
              onClick={enterFullscreen}
              aria-label="Enter fullscreen"
            >
              <Maximize2 className="w-4 h-4" strokeWidth={1.5} />
              Enter fullscreen
            </Button>
          )}

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setScratchpadOpen(true)}
            aria-label="Open scratchpad"
          >
            <NotebookPen className="w-4 h-4" strokeWidth={1.5} />
            Scratchpad
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setSettingsOpen((o) => !o)}
            aria-label="Workspace settings"
          >
            <Settings className="w-4 h-4" strokeWidth={1.5} />
          </Button>

          <Button size="sm" onClick={() => setSubmitModalOpen(true)}>
            <Send className="w-4 h-4" strokeWidth={1.5} />
            Submit
          </Button>

          <WorkspaceSettings open={settingsOpen} onClose={() => setSettingsOpen(false)} />
        </div>
      </header>

      {/* Network & Low Time Strips */}
      <NetworkBanner status={netStatus} reconnectedCount={reconnectedCount} />

      {isLowTime && (
        <div
          role="alert"
          className="w-full bg-danger-bg border-b border-danger-border px-6 py-2 flex items-center justify-center gap-3 text-sm font-medium text-danger"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
          <span>Low Time Remaining — Auto-submit enabled</span>
          <span className="font-mono font-bold">{formatCountdown(remainingSeconds)}</span>
        </div>
      )}

      {/* Main Assessment Stage */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-8 py-6">
        <AnnouncementBanner
          announcements={visibleAnnouncements}
          onDismiss={(id) => setDismissedAnnIds((prev) => new Set([...prev, id]))}
        />

        <div className="flex items-start gap-6">
          {layout === 'paletteLeft' && paletteNode}

          <div className="flex-1 min-w-0">
            <QuestionView
              question={currentQuestion}
              totalQuestions={questions.length}
              answer={currentAnswer}
              onSelectOption={handleSelectOption}
              onWrittenChange={handleWrittenChange}
              onToggleReview={handleToggleReview}
              onClearResponse={handleClearResponse}
              onPrev={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              onNext={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
              hasPrev={currentIndex > 0}
              hasNext={currentIndex < questions.length - 1}
              onPasteBlocked={() => {
                toast.error('Pasting is disabled in this field.');
                recordIncident(IncidentType.PasteBlocked, `Paste blocked on Q${currentQuestion?.order}`);
              }}
            />
          </div>

          {layout === 'paletteRight' && paletteNode}
        </div>
      </main>

      {/* Focus mode palette drawer */}
      <Drawer
        open={paletteDrawerOpen}
        onClose={() => setPaletteDrawerOpen(false)}
        title="Question Navigator"
        width="w-[360px]"
      >
        <QuestionPalette
          questions={questions}
          answers={answers}
          currentIndex={currentIndex}
          onSelect={(idx) => {
            setCurrentIndex(idx);
            setPaletteDrawerOpen(false);
          }}
          onSubmitClick={() => {
            setPaletteDrawerOpen(false);
            setSubmitModalOpen(true);
          }}
        />
      </Drawer>

      <Scratchpad
        open={scratchpadOpen}
        onClose={() => setScratchpadOpen(false)}
        attemptId={attemptId}
        initialContent={attempt?.scratchpad || ''}
      />

      <SubmitReviewModal
        open={submitModalOpen}
        onClose={() => setSubmitModalOpen(false)}
        onConfirmSubmit={handleFinalSubmit}
        questions={questions}
        answers={answers}
        onJumpToQuestion={(idx) => setCurrentIndex(idx)}
        submitting={submitting}
        isOnline={isOnline}
      />

      <TimeUpModal
        open={timeUpOpen}
        pendingReconnect={timeUpPendingReconnect}
        retrying={timeUpRetrying}
        onRetry={confirmTimeUpSubmission}
        onConfirm={() => navigate(`/attempt/${attemptId}/submitted`, { replace: true })}
      />
    </div>
  );
}
