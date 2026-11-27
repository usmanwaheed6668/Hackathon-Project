import { useCallback, useEffect, useRef, useState } from 'react';

export function usePolling(fn, intervalMs, { enabled = true, pauseWhenHidden = true } = {}) {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const [pollingError, setPollingError] = useState(false);

  const run = useCallback(async (signal) => {
    try {
      await fnRef.current(signal);
      if (!signal?.aborted) setPollingError(false);
    } catch (err) {
      if (!signal?.aborted && err?.name !== 'AbortError' && err?.code !== 'ERR_CANCELED') {
        setPollingError(true);
      }
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let activeController = new AbortController();

    const tick = () => {
      if (pauseWhenHidden && document.visibilityState === 'hidden') return;
      activeController.abort();
      activeController = new AbortController();
      run(activeController.signal);
    };

    const id = setInterval(tick, intervalMs);
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        tick();
      }
    };
    if (pauseWhenHidden) {
      document.addEventListener('visibilitychange', onVis);
    }

    return () => {
      clearInterval(id);
      activeController.abort();
      if (pauseWhenHidden) {
        document.removeEventListener('visibilitychange', onVis);
      }
    };
  }, [enabled, intervalMs, pauseWhenHidden, run]);

  return { pollingError };
}
