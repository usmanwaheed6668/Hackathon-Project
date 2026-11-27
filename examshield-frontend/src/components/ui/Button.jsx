import React from 'react';
import { Loader2 } from 'lucide-react';

const variants = {
  primary:
    'bg-primary text-on-primary hover:bg-primary-hover shadow-[0_1px_2px_rgba(0,0,0,0.05)]',
  secondary:
    'bg-surface-container-lowest text-on-surface border border-border-subtle hover:bg-surface-container-low hover:border-outline-variant',
  danger:
    'bg-danger text-white hover:bg-danger-hover shadow-[0_1px_2px_rgba(0,0,0,0.05)]',
  review:
    'bg-review-bg text-review border border-review-border hover:brightness-95',
  ghost:
    'bg-transparent text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface',
};

const sizes = {
  sm: 'h-8 px-3 text-xs',
  md: 'h-10 px-4 text-sm',
  lg: 'h-11 px-5 text-sm',
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  type = 'button',
  ...props
}) {
  const isDisabled = disabled || loading;
  return (
    <button
      type={type}
      disabled={isDisabled}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${variants[variant] || variants.primary} ${sizes[size] || sizes.md} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin shrink-0" strokeWidth={1.5} />}
      {children}
    </button>
  );
}
