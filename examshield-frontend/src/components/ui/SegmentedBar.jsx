import React from 'react';

export function SegmentedBar({ segments = [], className = '' }) {
  const total = segments.reduce((sum, s) => sum + (s.value || 0), 0);

  return (
    <div className={`space-y-2.5 ${className}`}>
      <div className="w-full h-2.5 rounded-full bg-surface-container-high overflow-hidden flex">
        {total === 0 ? (
          <div className="w-full h-full bg-surface-container-high" />
        ) : (
          segments.map((seg) => {
            const pct = (seg.value / total) * 100;
            if (pct <= 0) return null;
            return (
              <div
                key={seg.key}
                style={{ width: `${pct}%` }}
                className={`h-full ${seg.barClass}`}
                title={`${seg.label}: ${seg.value}`}
              />
            );
          })
        )}
      </div>

      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-on-surface-variant">
        {segments.map((seg) => (
          <span key={seg.key} className="inline-flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${seg.barClass}`} />
            <span>{seg.label}</span>
            <span className="font-mono font-semibold text-on-surface">{seg.value}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
