import { useCallback, useRef, useState } from 'react';

export function useServerClock(initialServerNow = null) {
  const offsetRef = useRef(
    initialServerNow ? Date.parse(initialServerNow) - Date.now() : 0
  );
  const [offsetMs, setOffsetMs] = useState(offsetRef.current);

  const syncClock = useCallback((serverNow) => {
    if (!serverNow) return;
    const parsed = Date.parse(serverNow);
    if (!Number.isNaN(parsed)) {
      const nextOffset = parsed - Date.now();
      offsetRef.current = nextOffset;
      setOffsetMs(nextOffset);
    }
  }, []);

  const getServerNowMs = useCallback(() => {
    return Date.now() + offsetRef.current;
  }, []);

  return { offsetMs, syncClock, getServerNowMs };
}
