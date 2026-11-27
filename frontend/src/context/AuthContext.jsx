import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  USE_MOCKS,
  onForbidden,
  onPasswordChangeRequired,
  onTokenRefreshed,
  onUnauthorized,
  setAccessToken,
} from '../api/axiosClient';
import { authApi } from '../api/authApi';
import { storage } from '../utils/storage';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const navigate = useNavigate();
  const [user, setUser] = useState(() => (USE_MOCKS ? storage.get('es_user', null) : null));
  const [token, setToken] = useState(() => (USE_MOCKS ? storage.getRaw('es_token', null) : null));
  const [expiresAt, setExpiresAt] = useState(() =>
    USE_MOCKS ? storage.getRaw('es_expires_at', null) : null
  );
  const [mustChangePassword, setMustChangePassword] = useState(() =>
    USE_MOCKS ? storage.get('es_must_change_pw', false) : false
  );
  const [initializing, setInitializing] = useState(!USE_MOCKS);
  const expiryTimerRef = useRef(null);

  const applyAuthData = useCallback((authData) => {
    const mustChange = Boolean(authData?.mustChangePassword);
    setAccessToken(authData?.token || null);
    if (USE_MOCKS && authData?.token) {
      storage.setRaw('es_token', authData.token);
      storage.set('es_user', authData.user);
      storage.setRaw('es_expires_at', authData.expiresAt);
      storage.set('es_must_change_pw', mustChange);
    }
    setToken(authData?.token || null);
    setUser(authData?.user || null);
    setExpiresAt(authData?.expiresAt || null);
    setMustChangePassword(mustChange);
  }, []);

  const logout = useCallback(
    (options = {}) => {
      setAccessToken(null);
      if (USE_MOCKS) {
        storage.remove('es_token');
        storage.remove('es_user');
        storage.remove('es_expires_at');
        storage.remove('es_must_change_pw');
      } else if (!options.skipServerLogout) {
        authApi.logout().catch(() => {});
      }
      setToken(null);
      setUser(null);
      setExpiresAt(null);
      setMustChangePassword(false);
      if (expiryTimerRef.current) {
        clearTimeout(expiryTimerRef.current);
        expiryTimerRef.current = null;
      }
      if (options.message) {
        toast.error(options.message);
      }
      if (options.redirect !== false) {
        navigate('/login', { replace: true });
      }
    },
    [navigate]
  );

  const login = useCallback(
    (authData) => {
      applyAuthData(authData);
    },
    [applyAuthData]
  );

  const clearMustChangePassword = useCallback(() => {
    if (USE_MOCKS) {
      storage.set('es_must_change_pw', false);
    }
    setMustChangePassword(false);
  }, []);

  useEffect(() => {
    if (USE_MOCKS) {
      setInitializing(false);
      return;
    }

    let cancelled = false;
    authApi
      .refresh()
      .then((data) => {
        if (!cancelled && data?.token) {
          applyAuthData(data);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAccessToken(null);
        }
      })
      .finally(() => {
        if (!cancelled) setInitializing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [applyAuthData]);

  useEffect(() => {
    return onTokenRefreshed((data) => {
      if (data?.token) applyAuthData(data);
    });
  }, [applyAuthData]);

  useEffect(() => {
    if (expiryTimerRef.current) {
      clearTimeout(expiryTimerRef.current);
      expiryTimerRef.current = null;
    }
    if (!token || !expiresAt) return;
    const msLeft = Date.parse(expiresAt) - Date.now();
    if (msLeft <= 0) {
      if (USE_MOCKS) logout({ message: 'Session expired' });
      return;
    }
    expiryTimerRef.current = setTimeout(() => {
      if (USE_MOCKS) {
        logout({ message: 'Session expired' });
      } else {
        authApi.refresh().then(applyAuthData).catch(() => logout({ message: 'Session expired', skipServerLogout: true }));
      }
    }, Math.min(Math.max(msLeft - 30000, 1000), 2147483647));

    return () => {
      if (expiryTimerRef.current) clearTimeout(expiryTimerRef.current);
    };
  }, [token, expiresAt, logout, applyAuthData]);

  useEffect(() => {
    return onUnauthorized(() => {
      logout({ message: 'Session expired', skipServerLogout: true });
    });
  }, [logout]);

  useEffect(() => {
    return onForbidden(() => {
      toast.error('You do not have permission to perform this action.');
    });
  }, []);

  useEffect(() => {
    return onPasswordChangeRequired(() => {
      setMustChangePassword(true);
      navigate('/change-password', { replace: true });
    });
  }, [navigate]);

  const value = {
    user,
    token,
    expiresAt,
    mustChangePassword,
    initializing,
    isAuthenticated: Boolean(token && user),
    login,
    logout,
    clearMustChangePassword,
  };

  if (initializing) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
      </div>
    );
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
