import React from 'react';
import { formatMarks } from '../../utils/formatters';

export function GradeInput({ value, maxMarks, onChange, disabled = false, error }) {
  const quickValues = [0];
  if (maxMarks >= 2) quickValues.push(1);
  if (maxMarks >= 3) quickValues.push(2);
  if (maxMarks >= 4) quickValues.push(3);
  if (maxMarks >= 4) quickValues.push(3.5);
  if (!quickValues.includes(maxMarks)) quickValues.push(maxMarks);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <input
          type="number"
          min={0}
          max={maxMarks}
          step={0.5}
          disabled={disabled}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          aria-label="Awarded marks"
          className={`w-24 rounded-lg bg-surface-container-lowest border px-3 py-1.5 font-mono text-sm font-bold text-on-surface focus:outline-none focus:border-primary disabled:opacity-60 ${
            error ? 'border-danger' : 'border-border-subtle'
          }`}
        />
        <span className="font-mono text-sm text-on-surface-variant">/ {formatMarks(maxMarks)}</span>

        <div className="flex flex-wrap gap-1.5 ml-2">
          {quickValues.map((qv) => (
            <button
              key={qv}
              type="button"
              disabled={disabled}
              onClick={() => onChange(String(qv))}
              className={`px-2 py-1 rounded-md font-mono text-xs border transition-colors cursor-pointer disabled:opacity-50 ${
                Number(value) === qv
                  ? 'bg-primary-tint text-primary border-primary font-semibold'
                  : 'bg-surface-container-low text-on-surface-variant border-border-subtle hover:text-on-surface'
              }`}
            >
              {qv === maxMarks ? `Full (${formatMarks(qv)})` : formatMarks(qv)}
            </button>
          ))}
        </div>
      </div>
      {error && <p className="text-xs text-danger font-medium">{error}</p>}
    </div>
  );
}
