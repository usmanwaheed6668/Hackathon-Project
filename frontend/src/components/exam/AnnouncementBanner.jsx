import React from 'react';
import { Megaphone, X } from 'lucide-react';
import { formatPKTTime } from '../../utils/formatters';

export function AnnouncementBanner({ announcements = [], onDismiss }) {
  if (!announcements || announcements.length === 0) return null;

  return (
    <div className="space-y-2 mb-4">
      {announcements.map((ann) => (
        <div
          key={ann.id}
          role="status"
          className="rounded-lg bg-info-bg border border-info-border px-4 py-3 flex items-start justify-between gap-3 text-sm text-info"
        >
          <div className="flex items-start gap-2.5">
            <Megaphone className="w-4 h-4 mt-0.5 shrink-0" strokeWidth={1.5} />
            <div>
              <span className="font-medium">{ann.message}</span>
              <span className="ml-2 font-mono text-xs opacity-80">
                {formatPKTTime(ann.createdAt)}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onDismiss(ann.id)}
            aria-label="Dismiss announcement"
            className="p-1 rounded hover:bg-info/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      ))}
    </div>
  );
}
