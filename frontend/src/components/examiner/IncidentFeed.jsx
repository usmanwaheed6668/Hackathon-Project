import React from 'react';
import { formatPKTTime } from '../../utils/formatters';
import { IncidentLabel } from './IncidentLabel';

export function IncidentFeed({ incidents = [], emptyText = 'No incident signals recorded.' }) {
  return (
    <div className="space-y-3">
      <div className="text-xs font-medium text-on-surface-variant bg-surface-container-low rounded-lg px-3 py-2 border border-border-subtle">
        Signals for review, not proof of misconduct.
      </div>

      {incidents.length === 0 ? (
        <p className="text-xs text-on-surface-variant py-4 text-center">{emptyText}</p>
      ) : (
        <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
          {incidents.map((inc) => (
            <div
              key={inc.id}
              className="p-3 rounded-lg bg-surface-container-lowest border border-border-subtle space-y-1.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <IncidentLabel type={inc.type} />
                <span className="font-mono text-[11px] text-on-surface-variant">
                  {formatPKTTime(inc.at)}
                </span>
              </div>
              {inc.candidateName && (
                <div className="font-medium text-on-surface">{inc.candidateName}</div>
              )}
              {inc.details && <div className="text-on-surface-variant">{inc.details}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
