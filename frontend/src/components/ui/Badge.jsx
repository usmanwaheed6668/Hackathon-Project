import React from 'react';

const badgeVariants = {
  answered: 'bg-answered-bg text-answered border border-answered-border',
  review: 'bg-review-bg text-review border border-review-border',
  unvisited: 'bg-surface-container-low text-on-surface-variant border border-border-subtle',
  primary: 'bg-primary-tint text-primary border border-primary/20',
  danger: 'bg-danger-bg text-danger border border-danger-border',
  info: 'bg-info-bg text-info border border-info-border',
};

export function Badge({ children, variant = 'unvisited', className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full text-xs font-medium whitespace-nowrap ${
        badgeVariants[variant] || badgeVariants.unvisited
      } ${className}`}
    >
      {children}
    </span>
  );
}
