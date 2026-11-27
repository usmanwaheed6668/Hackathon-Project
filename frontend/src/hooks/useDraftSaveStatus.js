import { useCallback, useState } from 'react';
import { formatPKTTime } from '../utils/formatters';

export function useDraftSaveStatus() {
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState(null);

  const markSaved = useCallback((iso = new Date().toISOString()) => {
    setIsDirty(false);
    setLastSavedAt(iso);
  }, []);

  const label = isSaving
    ? 'Saving...'
    : isDirty
    ? 'Unsaved changes'
    : lastSavedAt
    ? `Saved ${formatPKTTime(lastSavedAt)}`
    : null;

  return {
    isDirty,
    setIsDirty,
    isSaving,
    setIsSaving,
    lastSavedAt,
    markSaved,
    label,
  };
}
