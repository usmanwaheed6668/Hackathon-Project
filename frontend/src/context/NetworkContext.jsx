import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onNetworkEvent } from '../api/axiosClient';

const NetworkContext = createContext(null);

export function NetworkProvider({ children }) {
  const [browserOnline, setBrowserOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [heartbeatOk, setHeartbeatOk] = useState(true);
  const [lastLatencyMs, setLastLatencyMs] = useState(null);
  const [isUnstable, setIsUnstable] = useState(false);
  const consecutiveIssuesRef = useRef(0);

  useEffect(() => {
    const handleOnline = () => {
      setBrowserOnline(true);
    };
    const handleOffline = () => {
      setBrowserOnline(false);
      setHeartbeatOk(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    return onNetworkEvent(({ ok, latencyMs }) => {
      if (typeof latencyMs === 'number') {
        setLastLatencyMs(latencyMs);
      }
      if (!ok || (typeof latencyMs === 'number' && latencyMs > 3000)) {
        consecutiveIssuesRef.current += 1;
        if (consecutiveIssuesRef.current >= 2) {
          setIsUnstable(true);
        }
      } else {
        consecutiveIssuesRef.current = 0;
        setIsUnstable(false);
        setHeartbeatOk(true);
      }
    });
  }, []);

  const reportHeartbeatSuccess = useCallback(() => {
    setHeartbeatOk(true);
    consecutiveIssuesRef.current = 0;
    setIsUnstable(false);
  }, []);

  const reportHeartbeatFailure = useCallback(() => {
    consecutiveIssuesRef.current += 1;
    if (!navigator.onLine) {
      setHeartbeatOk(false);
    } else if (consecutiveIssuesRef.current >= 2) {
      setIsUnstable(true);
      setHeartbeatOk(false);
    }
  }, []);

  const isOnline = browserOnline && heartbeatOk;
  const status = !browserOnline || !heartbeatOk ? 'offline' : isUnstable ? 'unstable' : 'online';

  return (
    <NetworkContext.Provider
      value={{
        status,
        isOnline,
        isUnstable,
        lastLatencyMs,
        reportHeartbeatSuccess,
        reportHeartbeatFailure,
      }}
    >
      {children}
    </NetworkContext.Provider>
  );
}

export function useNetwork() {
  const ctx = useContext(NetworkContext);
  if (!ctx) throw new Error('useNetwork must be used within NetworkProvider');
  return ctx;
}
