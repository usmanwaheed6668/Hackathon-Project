import React from 'react';

export function Tooltip({ text, children }) {
  return (
    <span className="relative group inline-flex items-center">
      {children}
      {text && (
        <span
          role="tooltip"
          className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2.5 py-1 rounded-lg bg-inverse-surface text-inverse-on-surface text-xs whitespace-nowrap z-50 shadow-sm"
        >
          {text}
        </span>
      )}
    </span>
  );
}
