import { useCallback, useEffect, useRef, useState } from 'react';

export function useServerTimer(initialServerNow, initialDeadline, onTimeUp, enabled = true) {
  const offsetMsRef = useRef(0);
  const [deadlineMs, setDeadlineMs] = useState(() =>
    initialDeadline ? Date.parse(initialDeadline) : null
  );
  const [remainingSeconds, setRemainingSeconds] = useState(null);
  const firedTimeUpRef = useRef(false);
  const onTimeUpRef = useRef(onTimeUp);
  onTimeUpRef.current = onTimeUp;

  const updateServerTime = useCallback((serverNow, nextDeadline) => {
    if (serverNow) {
      const parsed = Date.parse(serverNow);
      if (!Number.isNaN(parsed)) {
        offsetMsRef.current = parsed - Date.now();
      }
    }
    if (nextDeadline) {
      const parsedDl = Date.parse(nextDeadline);
      if (!Number.isNaN(parsedDl)) {
        setDeadlineMs((prev) => {
          if (prev !== parsedDl && parsedDl > Date.now() + offsetMsRef.current) {
            firedTimeUpRef.current = false;
          }
          return parsedDl;
        });
      }
    }
  }, []);

  useEffect(() => {
    updateServerTime(initialServerNow, initialDeadline);
  }, [initialServerNow, initialDeadline, updateServerTime]);

  useEffect(() => {
    if (!enabled || !deadlineMs) return;

    const tick = () => {
      const serverNowMs = Date.now() + offsetMsRef.current;
      const diffSec = Math.max(0, Math.floor((deadlineMs - serverNowMs) / 1000));
      setRemainingSeconds(diffSec);

      if (diffSec <= 0 && !firedTimeUpRef.current) {
        firedTimeUpRef.current = true;
        if (onTimeUpRef.current) {
          onTimeUpRef.current();
        }
      }
    };

    tick();
    const interval = setInterval(tick, 500);
    return () => clearInterval(interval);
  }, [enabled, deadlineMs]);

  return {
    remainingSeconds,
    updateServerTime,
  };
}
