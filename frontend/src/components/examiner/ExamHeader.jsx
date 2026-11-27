import React from 'react';
import { Eye, History } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { StatusBadge } from './StatusBadge';

export function ExamHeader({
  title,
  status,
  saveLabel,
  isDirty,
  onOpenActivity,
  onPreviewSandbox,
  previewLoading = false,
}) {
  return (
    <div className="flex items-center justify-between gap-4 pb-4 border-b border-border-subtle">
      <div className="flex items-center gap-3 min-w-0">
        <h1 className="text-2xl font-bold text-on-surface tracking-tight truncate">{title}</h1>
        {status && <StatusBadge status={status} />}
        {saveLabel && (
          <Badge variant={isDirty ? 'review' : 'unvisited'} className="font-mono">
            {saveLabel}
          </Badge>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <Button variant="secondary" size="sm" onClick={onOpenActivity}>
          <History className="w-4 h-4" strokeWidth={1.5} />
          Exam activity
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={onPreviewSandbox}
          loading={previewLoading}
        >
          <Eye className="w-4 h-4" strokeWidth={1.5} />
          Preview as candidate
        </Button>
      </div>
    </div>
  );
}
