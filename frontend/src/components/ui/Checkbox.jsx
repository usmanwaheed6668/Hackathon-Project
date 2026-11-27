import React from 'react';
import { Check } from 'lucide-react';

export function Checkbox({ checked, onChange, label, id, disabled = false, className = '' }) {
  const inputId =
    id || (typeof label === 'string' ? label.toLowerCase().replace(/[^a-z0-9]+/g, '-') : undefined);
  return (
    <label
      htmlFor={inputId}
      className={`inline-flex items-start gap-3 select-none ${
        disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
      } ${className}`}
    >
      <input
        id={inputId}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange?.(e.target.checked)}
        disabled={disabled}
        className="sr-only"
      />
      <span
        className={`mt-0.5 w-[18px] h-[18px] rounded-[4px] flex items-center justify-center shrink-0 border transition-colors ${
          checked
            ? 'bg-primary border-primary text-on-primary'
            : 'bg-surface-container-lowest border-outline-variant'
        }`}
      >
        {checked && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
      </span>
      {label && <span className="text-sm text-on-surface leading-5">{label}</span>}
    </label>
  );
}
