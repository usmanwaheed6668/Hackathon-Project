import React from 'react';
import { Clock, RefreshCw, WifiOff } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';

export function TimeUpModal({
  open,
  pendingReconnect = false,
  retrying = false,
  onRetry,
  onConfirm,
}) {
  return (
    <Modal
      open={open}
      title="Time is up"
      maxWidth="max-w-md"
      closeOnBackdrop={false}
      showClose={false}
      footer={
        pendingReconnect ? (
          <Button onClick={onRetry} loading={retrying} className="w-full" variant="secondary">
            <RefreshCw className="w-4 h-4" strokeWidth={1.5} />
            Retry connection
          </Button>
        ) : (
          <Button onClick={onConfirm} className="w-full">
            View confirmation
          </Button>
        )
      }
    >
      <div className="flex items-start gap-3">
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            pendingReconnect ? 'bg-review-bg text-review' : 'bg-danger-bg text-danger'
          }`}
        >
          {pendingReconnect ? (
            <WifiOff className="w-5 h-5" strokeWidth={1.5} />
          ) : (
            <Clock className="w-5 h-5" strokeWidth={1.5} />
          )}
        </div>
        <p className="text-sm text-on-surface leading-relaxed">
          {pendingReconnect
            ? 'Time is up. Reconnecting to confirm your submission; unsynced answers may not be accepted.'
            : 'Time is up. Your attempt was submitted with all answers saved before the deadline.'}
        </p>
      </div>
    </Modal>
  );
}
