import React, { useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { formatCountdown } from '../../utils/formatters';

export function TimerDisplay({ remainingSeconds }) {
  const [announcement, setAnnouncement] = useState('');
  const announcedRef = useRef({ ten: false, five: false, one: false });

  useEffect(() => {
    if (remainingSeconds == null) return;
    if (remainingSeconds <= 600 && remainingSeconds > 300 && !announcedRef.current.ten) {
      announcedRef.current.ten = true;
      setAnnouncement('10 minutes remaining in this exam.');
    } else if (remainingSeconds <= 300 && remainingSeconds > 60 && !announcedRef.current.five) {
      announcedRef.current.five = true;
      setAnnouncement('5 minutes remaining. Low time warning.');
    } else if (remainingSeconds <= 60 && remainingSeconds > 0 && !announcedRef.current.one) {
      announcedRef.current.one = true;
      setAnnouncement('1 minute remaining before automatic submission.');
    }
  }, [remainingSeconds]);

  const isCritical = remainingSeconds != null && remainingSeconds < 60;
  const isWarning = remainingSeconds != null && remainingSeconds >= 60 && remainingSeconds < 300;

  const colorClasses = isCritical
    ? 'bg-danger-bg border-danger-border text-danger'
    : isWarning
    ? 'bg-review-bg border-review-border text-review'
    : 'bg-surface-container-low border-border-subtle text-on-surface';

  return (
    <div className="flex items-center">
      <div
        className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg border font-mono text-xl font-bold tracking-wide ${colorClasses}`}
      >
        <Clock className="w-4 h-4 shrink-0" strokeWidth={1.5} />
        <span>{remainingSeconds != null ? formatCountdown(remainingSeconds) : '--:--'}</span>
      </div>
      <span className="sr-only" aria-live="polite">
        {announcement}
      </span>
    </div>
  );
}
