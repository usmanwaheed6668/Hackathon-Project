import { useEffect } from 'react';

export function useUnsavedChangesGuard(isDirty) {
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  // App uses <BrowserRouter>, where react-router's useBlocker (data-router only) throws.
  return { state: 'unblocked', proceed: undefined, reset: undefined };
}
