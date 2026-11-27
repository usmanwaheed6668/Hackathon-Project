import React from 'react';

export function ProgressBar({ value = 0, max = 100, className = '', barClassName = 'bg-primary' }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div
      className={`w-full h-2 rounded-full bg-surface-container-high overflow-hidden ${className}`}
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`h-full rounded-full transition-all duration-300 ${barClassName}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
