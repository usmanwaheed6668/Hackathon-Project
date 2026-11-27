import { useEffect, useRef } from 'react';
import { attemptsApi } from '../api/attemptsApi';
import { useNetwork } from '../context/NetworkContext';

export function useHeartbeat({
  attemptId,
  enabled = true,
  lastAnnouncementId = '',
  onServerUpdate,
  onRecovered,
}) {
  const { reportHeartbeatSuccess, reportHeartbeatFailure } = useNetwork();
  const wasFailingRef = useRef(false);
  const lastAnnRef = useRef(lastAnnouncementId);
  lastAnnRef.current = lastAnnouncementId;

  const callbacksRef = useRef({ onServerUpdate, onRecovered });
  callbacksRef.current = { onServerUpdate, onRecovered };

  useEffect(() => {
    if (!attemptId || !enabled) return;

    const sendHeartbeat = async () => {
      try {
        const res = await attemptsApi.heartbeat(attemptId, lastAnnRef.current);
        reportHeartbeatSuccess();
        if (wasFailingRef.current) {
          wasFailingRef.current = false;
          callbacksRef.current.onRecovered?.();
        }
        callbacksRef.current.onServerUpdate?.(res);
      } catch {
        wasFailingRef.current = true;
        reportHeartbeatFailure();
      }
    };

    const interval = setInterval(sendHeartbeat, 15000);
    return () => clearInterval(interval);
  }, [attemptId, enabled, reportHeartbeatSuccess, reportHeartbeatFailure]);
}
