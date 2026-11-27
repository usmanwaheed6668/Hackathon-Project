import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { preferencesApi } from '../api/preferencesApi';
import { PreferencesDefaults } from '../utils/constants';
import { storage } from '../utils/storage';
import { useAuth } from './AuthContext';

const PreferencesContext = createContext(null);

function applyPreferencesToDom(prefs) {
  const root = document.documentElement;
  if (prefs.theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  if (prefs.highContrast) {
    root.classList.add('high-contrast');
  } else {
    root.classList.remove('high-contrast');
  }

  root.classList.remove('font-size-sm', 'font-size-md', 'font-size-lg', 'font-size-xl');
  root.classList.add(`font-size-${prefs.fontSize || 'md'}`);
}

export function PreferencesProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const [preferences, setPreferences] = useState(() => {
    const cached = storage.get('es_preferences', PreferencesDefaults);
    applyPreferencesToDom(cached);
    return cached;
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    applyPreferencesToDom(preferences);
    storage.set('es_preferences', preferences);
  }, [preferences]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    setLoading(true);
    preferencesApi
      .getPreferences()
      .then((data) => {
        if (!cancelled && data) {
          setPreferences({ ...PreferencesDefaults, ...data });
        }
      })
      .catch(() => {
        // Keep cached preferences on failure
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  const updatePreferences = useCallback(async (nextPrefs) => {
    const merged = { ...preferences, ...nextPrefs };
    setPreferences(merged);
    const saved = await preferencesApi.updatePreferences(merged);
    setPreferences({ ...PreferencesDefaults, ...saved });
    return saved;
  }, [preferences]);

  const resetToDefaults = useCallback(async () => {
    setPreferences({ ...PreferencesDefaults });
    const saved = await preferencesApi.updatePreferences(PreferencesDefaults);
    setPreferences({ ...PreferencesDefaults, ...saved });
    return saved;
  }, []);

  return (
    <PreferencesContext.Provider
      value={{ preferences, loading, updatePreferences, resetToDefaults }}
    >
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error('usePreferences must be used within PreferencesProvider');
  return ctx;
}
