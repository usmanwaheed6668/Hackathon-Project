import React from 'react';

export function Textarea({
  label,
  value = '',
  onChange,
  maxLength,
  error,
  hint,
  rows = 4,
  id,
  className = '',
  textareaClassName = '',
  ...props
}) {
  const fieldId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {(label || maxLength) && (
        <div className="flex items-center justify-between gap-2">
          {label && (
            <label htmlFor={fieldId} className="text-sm font-medium text-on-surface">
              {label}
            </label>
          )}
          {maxLength && (
            <span className="font-mono text-[11px] text-on-surface-variant">
              {String(value).length} / {maxLength}
            </span>
          )}
        </div>
      )}
      <textarea
        id={fieldId}
        rows={rows}
        value={value}
        onChange={onChange}
        maxLength={maxLength}
        className={`w-full rounded-lg bg-surface-container-lowest border px-3.5 py-2.5 text-sm text-on-surface placeholder:text-unanswered transition-colors focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60 disabled:bg-surface-container-low ${
          error ? 'border-danger' : 'border-border-subtle'
        } ${textareaClassName}`}
        {...props}
      />
      {error && <p className="text-xs text-danger font-medium">{error}</p>}
      {!error && hint && <p className="text-xs text-on-surface-variant">{hint}</p>}
    </div>
  );
}
