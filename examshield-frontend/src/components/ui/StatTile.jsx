import React from 'react';
import { Card } from './Card';

export function StatTile({ label, value, icon: Icon, helper, badge, children, className = '' }) {
  return (
    <Card className={`flex flex-col justify-between gap-3 ${className}`} padding="p-5">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
          {label}
        </span>
        {Icon && (
          <div className="w-8 h-8 rounded-lg bg-surface-container-low text-primary flex items-center justify-center shrink-0">
            <Icon className="w-4 h-4" strokeWidth={1.5} />
          </div>
        )}
      </div>

      <div className="flex items-baseline gap-3">
        <span className="font-mono text-3xl font-bold text-on-surface">{value}</span>
        {badge}
      </div>

      {children}

      {helper && <p className="text-xs text-on-surface-variant">{helper}</p>}
    </Card>
  );
}
