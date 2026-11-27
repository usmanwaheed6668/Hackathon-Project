import React from 'react';
import { CheckCircle2, WifiOff } from 'lucide-react';

export function NetworkBanner({ status, reconnectedCount = 0 }) {
  if (status === 'offline' || status === 'unstable') {
    return (
      <div
        role="alert"
        className="w-full bg-review-bg border-b border-review-border px-6 py-2.5 flex items-center justify-center gap-2.5 text-sm text-review font-medium"
      >
        <WifiOff className="w-4 h-4 shrink-0" strokeWidth={1.5} />
        <span>
          Connection lost. Keep working. Answers are stored on this device and will sync automatically. Your timer keeps running on the server.
        </span>
      </div>
    );
  }

  if (reconnectedCount > 0) {
    return (
      <div
        role="status"
        className="w-full bg-answered-bg border-b border-answered-border px-6 py-2.5 flex items-center justify-center gap-2 text-sm text-answered font-medium"
      >
        <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.5} />
        <span>
          Reconnected. {reconnectedCount} {reconnectedCount === 1 ? 'answer' : 'answers'} synced.
        </span>
      </div>
    );
  }

  return null;
}
