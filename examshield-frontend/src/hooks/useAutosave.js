import { useCallback, useEffect, useRef, useState } from 'react';
import { attemptsApi } from '../api/attemptsApi';
import { storage } from '../utils/storage';

export function useAutosave({ attemptId, isOnline, enqueueAnswer, onAttemptClosed }) {
  const [saveStatus, setSaveStatus] = useState('idle'); // idle | saving | saved | queued | error
  const [lastSavedAt, setLastSavedAt] = useState(null);

  const seqStorageKey = `es_seq_${attemptId}`;
  const seqRef = useRef(attemptId ? storage.get(seqStorageKey, 0) : 0);
  const timersRef = useRef({});
  const inFlightRef = useRef({});
  const pendingPayloadRef = useRef({});
  const closedRef = useRef(false);

  useEffect(() => {
    return () => {
      Object.values(timersRef.current).forEach(clearTimeout);
    };
  }, []);

  const nextSeq = useCallback(() => {
    seqRef.current += 1;
    if (attemptId) {
      storage.set(seqStorageKey, seqRef.current);
    }
    return seqRef.current;
  }, [attemptId, seqStorageKey]);

  const flushQuestion = useCallback(
    async (attemptQuestionId) => {
      if (closedRef.current) return;
      const payload = pendingPayloadRef.current[attemptQuestionId];
      if (!payload) return;

      if (inFlightRef.current[attemptQuestionId]) {
        return;
      }

      delete pendingPayloadRef.current[attemptQuestionId];

      if (!isOnline) {
        enqueueAnswer({ attemptQuestionId, ...payload });
        setSaveStatus('queued');
        return;
      }

      inFlightRef.current[attemptQuestionId] = true;
      setSaveStatus('saving');

      try {
        const res = await attemptsApi.saveAnswer(attemptId, attemptQuestionId, payload);
        setLastSavedAt(res.savedAt || new Date().toISOString());
        if (!pendingPayloadRef.current[attemptQuestionId]) {
          setSaveStatus('saved');
        }
      } catch (err) {
        if (err?.status === 409 || err?.code === 'AttemptClosed') {
          closedRef.current = true;
          setSaveStatus('error');
          onAttemptClosed?.();
        } else {
          enqueueAnswer({ attemptQuestionId, ...payload });
          setSaveStatus(err?.code === 'NetworkError' ? 'queued' : 'error');
        }
      } finally {
        inFlightRef.current[attemptQuestionId] = false;
        if (pendingPayloadRef.current[attemptQuestionId] && !closedRef.current) {
          flushQuestion(attemptQuestionId);
        }
      }
    },
    [attemptId, isOnline, enqueueAnswer, onAttemptClosed]
  );

  const triggerSave = useCallback(
    (attemptQuestionId, { selectedOptionIds, writtenText, isMarkedForReview }, immediate = false) => {
      if (closedRef.current) return;
      const clientSeq = nextSeq();
      pendingPayloadRef.current[attemptQuestionId] = {
        selectedOptionIds: selectedOptionIds || [],
        writtenText: writtenText || '',
        isMarkedForReview: !!isMarkedForReview,
        clientSeq,
      };

      if (timersRef.current[attemptQuestionId]) {
        clearTimeout(timersRef.current[attemptQuestionId]);
      }

      if (immediate) {
        flushQuestion(attemptQuestionId);
      } else {
        setSaveStatus('saving');
        timersRef.current[attemptQuestionId] = setTimeout(() => {
          flushQuestion(attemptQuestionId);
        }, 800);
      }
    },
    [nextSeq, flushQuestion]
  );

  return {
    saveStatus,
    setSaveStatus,
    lastSavedAt,
    setLastSavedAt,
    triggerSave,
  };
}
