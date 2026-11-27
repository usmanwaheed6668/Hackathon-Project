import React from 'react';
import { ChevronDown } from 'lucide-react';

export function Select({
  label,
  error,
  hint,
  options = [],
  id,
  className = '',
  selectClassName = '',
  ...props
}) {
  const selectId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {label && (
        <label htmlFor={selectId} className="text-sm font-medium text-on-surface">
          {label}
        </label>
      )}
      <div className="relative">
        <select
          id={selectId}
          className={`w-full appearance-none rounded-lg bg-surface-container-lowest border px-3.5 py-2 pr-9 text-sm text-on-surface transition-colors focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60 disabled:bg-surface-container-low ${
            error ? 'border-danger' : 'border-border-subtle'
          } ${selectClassName}`}
          {...props}
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="w-4 h-4 text-on-surface-variant pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
          strokeWidth={1.5}
        />
      </div>
      {error && <p className="text-xs text-danger font-medium">{error}</p>}
      {!error && hint && <p className="text-xs text-on-surface-variant">{hint}</p>}
    </div>
  );
}
