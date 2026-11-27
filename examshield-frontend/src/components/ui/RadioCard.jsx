import React from 'react';
import { Check } from 'lucide-react';

export function RadioCard({
  selected,
  onClick,
  label,
  prefix,
  multiple = false,
  disabled = false,
  className = '',
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      role={multiple ? 'checkbox' : 'radio'}
      aria-checked={selected}
      className={`w-full text-left rounded-lg px-4 py-3 min-h-[48px] flex items-center gap-3.5 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
        selected
          ? 'bg-primary-soft border-2 border-primary text-on-surface font-medium'
          : 'bg-surface-container-lowest border border-border-subtle hover:bg-surface-container-low hover:border-outline-variant text-on-surface'
      } ${className}`}
    >
      {multiple ? (
        <span
          className={`w-[18px] h-[18px] rounded-[4px] flex items-center justify-center shrink-0 border transition-colors ${
            selected
              ? 'bg-primary border-primary text-on-primary'
              : 'bg-surface-container-lowest border-outline-variant'
          }`}
        >
          {selected && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
        </span>
      ) : (
        <span
          className={`w-[18px] h-[18px] rounded-full flex items-center justify-center shrink-0 border-2 transition-colors ${
            selected ? 'border-primary' : 'border-outline-variant'
          }`}
        >
          {selected && <span className="w-2.5 h-2.5 rounded-full bg-primary" />}
        </span>
      )}

      {prefix && (
        <span
          className={`font-mono text-xs font-semibold w-6 h-6 rounded flex items-center justify-center shrink-0 ${
            selected
              ? 'bg-primary-tint text-primary'
              : 'bg-surface-container-low text-on-surface-variant'
          }`}
        >
          {prefix}
        </span>
      )}

      <span className="exam-prose flex-1">{label}</span>
    </button>
  );
}
