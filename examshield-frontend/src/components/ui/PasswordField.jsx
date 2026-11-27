import React, { useState } from 'react';
import { Copy, Eye, EyeOff, RefreshCw } from 'lucide-react';
import { Input } from './Input';

export function PasswordField({
  label,
  value,
  onChange,
  error,
  hint,
  onGenerate,
  onCopy,
  placeholder = 'Enter password',
  disabled = false,
  id,
  className = '',
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        {label && (
          <label
            htmlFor={id || label.toLowerCase().replace(/\s+/g, '-')}
            className="text-sm font-medium text-on-surface"
          >
            {label}
          </label>
        )}
        <div className="flex items-center gap-2">
          {onGenerate && (
            <button
              type="button"
              onClick={onGenerate}
              disabled={disabled}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className="w-3 h-3" strokeWidth={1.5} />
              Generate
            </button>
          )}
          {onCopy && value && (
            <button
              type="button"
              onClick={() => onCopy(value)}
              disabled={disabled}
              aria-label="Copy password"
              className="inline-flex items-center gap-1 text-xs font-medium text-on-surface-variant hover:text-on-surface cursor-pointer"
            >
              <Copy className="w-3 h-3" strokeWidth={1.5} />
              Copy
            </button>
          )}
        </div>
      </div>

      <Input
        id={id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined)}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        error={error}
        hint={hint}
        disabled={disabled}
        inputClassName="font-mono"
        rightElement={
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? 'Hide password' : 'Show password'}
            className="text-on-surface-variant hover:text-on-surface p-1 cursor-pointer"
          >
            {visible ? (
              <EyeOff className="w-4 h-4" strokeWidth={1.5} />
            ) : (
              <Eye className="w-4 h-4" strokeWidth={1.5} />
            )}
          </button>
        }
      />
    </div>
  );
}
