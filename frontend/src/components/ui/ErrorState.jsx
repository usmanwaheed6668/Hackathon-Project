import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from './Button';

export function ErrorState({
  title = 'Failed to load data',
  message = 'Something went wrong while contacting the server.',
  onRetry,
  className = '',
}) {
  return (
    <div
      className={`bg-surface-container-lowest rounded-xl border border-danger-border p-8 flex flex-col items-center justify-center text-center ${className}`}
      role="alert"
    >
      <div className="w-11 h-11 rounded-xl bg-danger-bg flex items-center justify-center text-danger mb-3">
        <AlertCircle className="w-6 h-6" strokeWidth={1.5} />
      </div>
      <h3 className="text-base font-semibold text-on-surface mb-1">{title}</h3>
      <p className="text-sm text-on-surface-variant max-w-md mb-5">{message}</p>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          <RefreshCw className="w-4 h-4" strokeWidth={1.5} />
          Retry
        </Button>
      )}
    </div>
  );
}
