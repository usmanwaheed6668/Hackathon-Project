import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, CloudOff, Loader2 } from 'lucide-react';
import { formatRelativeSeconds } from '../../utils/formatters';

export function SaveStatusPill({ saveStatus, lastSavedAt, queuedCount = 0, isOnline = true }) {
  const [, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  let icon = <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} />;
  let label = lastSavedAt ? `Saved ${formatRelativeSeconds(lastSavedAt)}` : 'All changes saved';
  let style = 'bg-answered-bg text-answered border-answered-border';

  if (!isOnline || saveStatus === 'queued' || queuedCount > 0) {
    icon = <CloudOff className="w-3.5 h-3.5" strokeWidth={1.5} />;
    label = `Offline - ${queuedCount} ${queuedCount === 1 ? 'answer' : 'answers'} queued`;
    style = 'bg-review-bg text-review border-review-border';
  } else if (saveStatus === 'saving') {
    icon = <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.5} />;
    label = 'Saving...';
    style = 'bg-surface-container-low text-on-surface-variant border-border-subtle';
  } else if (saveStatus === 'error') {
    icon = <AlertTriangle className="w-3.5 h-3.5" strokeWidth={1.5} />;
    label = 'Save failed - retrying';
    style = 'bg-danger-bg text-danger border-danger-border';
  }

  return (
    <div
      aria-live="polite"
      className={`inline-flex items-center gap-1.5 h-7 px-3 rounded-full border text-xs font-medium whitespace-nowrap ${style}`}
    >
      {icon}
      <span>{label}</span>
    </div>
  );
}
