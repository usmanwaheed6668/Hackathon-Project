import React from 'react';

export function Switch({
  checked,
  onChange,
  disabled = false,
  label,
  ariaLabel,
  className = '',
}) {
  return (
    <label
      className={`inline-flex items-center gap-2.5 select-none ${
        disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
      } ${className}`}
    >
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={ariaLabel || label || 'Toggle'}
        disabled={disabled}
        onClick={() => !disabled && onChange?.(!checked)}
        className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center cursor-pointer disabled:cursor-not-allowed ${
          checked ? 'bg-primary justify-end' : 'bg-surface-container-high justify-start'
        }`}
      >
        <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
      </button>
      {label && <span className="text-sm text-on-surface">{label}</span>}
    </label>
  );
}
