import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { onForbidden, onUnauthorized } from '../api/axiosClient';
import { storage } from '../utils/storage';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const navigate = useNavigate();
  const [user, setUser] = useState(() => storage.get('es_user', null));
  const [token, setToken] = useState(() => storage.getRaw('es_token', null));
  const [expiresAt, setExpiresAt] = useState(() => storage.getRaw('es_expires_at', null));
  const [mustChangePassword, setMustChangePassword] = useState(() =>
    storage.get('es_must_change_pw', false)
  );
  const expiryTimerRef = useRef(null);

  const logout = useCallback(
    (options = {}) => {
      storage.remove('es_token');
      storage.remove('es_user');
      storage.remove('es_expires_at');
      storage.remove('es_must_change_pw');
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

  const login = useCallback((authData) => {
    const mustChange = Boolean(authData.mustChangePassword);
    storage.setRaw('es_token', authData.token);
    storage.set('es_user', authData.user);
    storage.setRaw('es_expires_at', authData.expiresAt);
    storage.set('es_must_change_pw', mustChange);
    setToken(authData.token);
    setUser(authData.user);
    setExpiresAt(authData.expiresAt);
    setMustChangePassword(mustChange);
  }, []);

  const clearMustChangePassword = useCallback(() => {
    storage.set('es_must_change_pw', false);
    setMustChangePassword(false);
  }, []);

  useEffect(() => {
    if (expiryTimerRef.current) {
      clearTimeout(expiryTimerRef.current);
      expiryTimerRef.current = null;
    }
    if (!token || !expiresAt) return;
    const msLeft = Date.parse(expiresAt) - Date.now();
    if (msLeft <= 0) {
      logout({ message: 'Session expired' });
      return;
    }
    expiryTimerRef.current = setTimeout(() => {
      logout({ message: 'Session expired' });
    }, Math.min(msLeft, 2147483647));

    return () => {
      if (expiryTimerRef.current) clearTimeout(expiryTimerRef.current);
    };
  }, [token, expiresAt, logout]);

  useEffect(() => {
    return onUnauthorized(() => {
      logout({ message: 'Session expired' });
    });
  }, [logout]);

  useEffect(() => {
    return onForbidden(() => {
      toast.error('You do not have permission to access this resource.');
      navigate('/unauthorized', { replace: true });
    });
  }, [navigate]);

  const value = {
    user,
    token,
    expiresAt,
    mustChangePassword,
    isAuthenticated: Boolean(token && user),
    login,
    logout,
    clearMustChangePassword,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
