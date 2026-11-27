import { useCallback, useEffect, useRef, useState } from 'react';
import { attemptsApi } from '../api/attemptsApi';
import { storage } from '../utils/storage';

const QUEUE_PREFIX = 'es_queue_';

export function getTotalQueuedAnswersCount() {
  let count = 0;
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(QUEUE_PREFIX)) {
        const data = storage.get(key, null);
        if (data && data.answers) {
          count += Object.keys(data.answers).length;
        }
      }
    }
  } catch {
    return 0;
  }
  return count;
}

export function getQueuedCountForAttempt(attemptId) {
  if (!attemptId) return 0;
  const data = storage.get(`${QUEUE_PREFIX}${attemptId}`, { answers: {}, incidents: [] });
  return Object.keys(data.answers || {}).length;
}

export function useOfflineQueue(attemptId, { isOnline, onSyncResult, onAttemptClosed } = {}) {
  const storageKey = `${QUEUE_PREFIX}${attemptId}`;
  const [queue, setQueue] = useState(() =>
    attemptId ? storage.get(storageKey, { answers: {}, incidents: [] }) : { answers: {}, incidents: [] }
  );
  const flushingRef = useRef(false);
  const queueRef = useRef(queue);
  queueRef.current = queue;

  const persistQueue = useCallback(
    (next) => {
      queueRef.current = next;
      setQueue(next);
      if (attemptId) {
        storage.set(storageKey, next);
      }
    },
    [attemptId, storageKey]
  );

  const enqueueAnswer = useCallback(
    (item) => {
      const cur = queueRef.current;
      const existing = cur.answers[item.attemptQuestionId];
      if (existing && existing.clientSeq >= item.clientSeq) {
        return;
      }
      persistQueue({
        ...cur,
        answers: {
          ...cur.answers,
          [item.attemptQuestionId]: item,
        },
      });
    },
    [persistQueue]
  );

  const enqueueIncident = useCallback(
    (incident) => {
      const cur = queueRef.current;
      persistQueue({
        ...cur,
        incidents: [
          ...cur.incidents,
          { ...incident, clientTime: incident.clientTime || new Date().toISOString() },
        ],
      });
    },
    [persistQueue]
  );

  const flushQueue = useCallback(async () => {
    if (!attemptId || flushingRef.current) return null;
    const cur = queueRef.current;
    const answerList = Object.values(cur.answers || {});
    const incidentList = cur.incidents || [];
    if (answerList.length === 0 && incidentList.length === 0) return null;

    flushingRef.current = true;
    try {
      const res = await attemptsApi.syncAttempt(attemptId, {
        answers: answerList,
        incidents: incidentList,
      });

      const acceptedSet = new Set(res.accepted || []);
      const rejectedMap = new Map((res.rejected || []).map((r) => [r.attemptQuestionId, r.reason]));

      const nextAnswers = { ...queueRef.current.answers };
      for (const qId of acceptedSet) {
        if (
          nextAnswers[qId] &&
          answerList.find((a) => a.attemptQuestionId === qId)?.clientSeq === nextAnswers[qId].clientSeq
        ) {
          delete nextAnswers[qId];
        }
      }
      for (const qId of rejectedMap.keys()) {
        delete nextAnswers[qId];
      }

      const remainingIncidents = queueRef.current.incidents.slice(incidentList.length);
      persistQueue({
        answers: nextAnswers,
        incidents: remainingIncidents,
      });

      if (res.rejected && res.rejected.some((r) => r.reason === 'AttemptClosed')) {
        onAttemptClosed?.();
      }
      onSyncResult?.({
        acceptedCount: acceptedSet.size,
        rejected: res.rejected || [],
        serverNow: res.serverNow,
        deadline: res.deadline,
        status: res.status,
      });

      return res;
    } catch (err) {
      if (err?.code === 'AttemptClosed' || err?.status === 409) {
        onAttemptClosed?.();
      }
      return null;
    } finally {
      flushingRef.current = false;
    }
  }, [attemptId, persistQueue, onSyncResult, onAttemptClosed]);

  useEffect(() => {
    if (!attemptId || !isOnline) return;
    flushQueue();
  }, [attemptId, isOnline, flushQueue]);

  useEffect(() => {
    if (!attemptId) return;
    const hasItems =
      Object.keys(queue.answers || {}).length > 0 || (queue.incidents || []).length > 0;
    if (!hasItems) return;

    const timer = setInterval(() => {
      if (isOnline) {
        flushQueue();
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [attemptId, queue, isOnline, flushQueue]);

  const queuedAnswersCount = Object.keys(queue.answers || {}).length;

  const clearQueue = useCallback(() => {
    persistQueue({ answers: {}, incidents: [] });
    if (attemptId) storage.remove(storageKey);
  }, [attemptId, storageKey, persistQueue]);

  return {
    queue,
    queuedAnswersCount,
    enqueueAnswer,
    enqueueIncident,
    flushQueue,
    clearQueue,
  };
}
