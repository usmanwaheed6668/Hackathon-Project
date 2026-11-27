import React from 'react';

export function Input({
  label,
  error,
  hint,
  id,
  className = '',
  inputClassName = '',
  rightElement,
  ...props
}) {
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-on-surface">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        <input
          id={inputId}
          className={`w-full rounded-lg bg-surface-container-lowest border px-3.5 py-2.5 text-sm text-on-surface placeholder:text-unanswered transition-colors focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60 disabled:bg-surface-container-low ${
            error ? 'border-danger focus:border-danger focus:ring-danger/20' : 'border-border-subtle'
          } ${rightElement ? 'pr-10' : ''} ${inputClassName}`}
          {...props}
        />
        {rightElement && (
          <div className="absolute right-2.5 flex items-center">{rightElement}</div>
        )}
      </div>
      {error && <p className="text-xs text-danger font-medium">{error}</p>}
      {!error && hint && <p className="text-xs text-on-surface-variant">{hint}</p>}
    </div>
  );
}
