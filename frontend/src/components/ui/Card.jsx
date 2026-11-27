import React from 'react';

export function Card({ children, className = '', padding = 'p-6', ...props }) {
  return (
    <div
      className={`bg-surface-container-lowest rounded-xl border border-border-subtle shadow-[var(--shadow-card)] ${padding} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
