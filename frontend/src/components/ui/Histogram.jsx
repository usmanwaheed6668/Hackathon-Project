import React from 'react';

export function Histogram({ bands = [], passPercentage = 50 }) {
  const maxVal = Math.max(1, ...bands.map((b) => (b.passing || 0) + (b.failing || 0)));
  const total = bands.reduce((s, b) => s + (b.passing || 0) + (b.failing || 0), 0);

  return (
    <div className="space-y-3">
      <div className="relative h-44 flex items-end gap-3 pt-4 pb-1 border-b border-border-subtle">
        {/* Pass threshold vertical marker */}
        <div
          style={{ left: `${Math.min(100, Math.max(0, passPercentage))}%` }}
          className="absolute top-0 bottom-0 border-l-2 border-dashed border-primary/60 pointer-events-none"
          title={`Pass threshold: ${passPercentage}%`}
        />

        {bands.map((b) => {
          const count = (b.passing || 0) + (b.failing || 0);
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          const heightPct = Math.round((count / maxVal) * 100);
          const passRatio = count > 0 ? (b.passing / count) * 100 : 0;
          const failRatio = count > 0 ? (b.failing / count) * 100 : 0;

          return (
            <div key={`${b.from}-${b.to}`} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
              <div className="font-mono text-[11px] text-on-surface-variant">
                {count} ({pct}%)
              </div>
              <div
                className="w-full max-w-[56px] rounded-t-lg overflow-hidden bg-surface-container-low flex flex-col justify-end"
                style={{ height: `${Math.max(4, heightPct)}%` }}
              >
                {b.passing > 0 && (
                  <div className="w-full bg-answered" style={{ height: `${passRatio}%` }} />
                )}
                {b.failing > 0 && (
                  <div className="w-full bg-danger" style={{ height: `${failRatio}%` }} />
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-5 gap-3 text-center font-mono text-xs text-on-surface-variant">
        {bands.map((b) => (
          <div key={`${b.from}-${b.to}`}>
            {b.from}–{b.to}%
          </div>
        ))}
      </div>
    </div>
  );
}
