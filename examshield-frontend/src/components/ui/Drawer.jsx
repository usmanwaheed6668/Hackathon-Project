import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export function Drawer({ open, onClose, title, subtitle, children, width = 'w-[420px]', side = 'right' }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex bg-inverse-surface/40"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      {side === 'right' && <div className="flex-1" onClick={onClose} />}
      <div
        className={`${width} max-w-full h-full bg-surface-container-lowest border-l border-border-subtle shadow-[var(--shadow-modal)] flex flex-col`}
      >
        <div className="px-5 py-4 border-b border-border-subtle flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-on-surface">{title}</h3>
            {subtitle && <p className="text-xs text-on-surface-variant mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
      {side === 'left' && <div className="flex-1" onClick={onClose} />}
    </div>
  );
}
