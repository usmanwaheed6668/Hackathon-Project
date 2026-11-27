import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import toast from 'react-hot-toast';
import { examinerMonitorApi } from '../../../api/examinerMonitorApi';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Modal } from '../../../components/ui/Modal';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Textarea } from '../../../components/ui/Textarea';

export function GrantTimeModal({ open, attemptId, onClose, onGranted }) {
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(false);
  const [minutes, setMinutes] = useState('1');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !attemptId) return;
    setLoading(true);
    setError('');
    setReason('');
    examinerMonitorApi
      .getTimeGrantInfo(attemptId)
      .then((res) => {
        setInfo(res);
        setMinutes(String(Math.min(3, Math.max(1, res.maxGrantableMinutes || 1))));
      })
      .catch((err) => setError(err?.message || 'Unable to load offline duration.'))
      .finally(() => setLoading(false));
  }, [open, attemptId]);

  const maxMins = info?.maxGrantableMinutes || 0;
  const minsNum = Number(minutes) || 0;
  const isValid =
    maxMins > 0 &&
    minsNum >= 1 &&
    minsNum <= maxMins &&
    reason.trim().length >= 10 &&
    reason.trim().length <= 300;

  const formatSec = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m} min ${s} sec`;
  };

  const handleConfirm = async (e) => {
    e.preventDefault();
    if (!isValid || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await examinerMonitorApi.extendTime(attemptId, {
        minutes: minsNum,
        reason: reason.trim(),
      });
      toast.success(`${minsNum} ${minsNum === 1 ? 'minute' : 'minutes'} granted to ${info?.candidateName}`);
      onGranted?.();
      onClose();
    } catch (err) {
      setError(err?.message || 'Could not grant time.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Grant extra time"
      maxWidth="max-w-md"
      closeOnBackdrop={!submitting}
    >
      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : (
        <form onSubmit={handleConfirm} className="space-y-4">
          {info && (
            <div className="bg-surface-container-low rounded-xl border border-border-subtle p-4 space-y-1.5 text-xs">
              <div className="text-sm font-semibold text-on-surface">{info.candidateName}</div>
              <div className="text-on-surface-variant">
                Connection loss recorded by the server:{' '}
                <span className="font-mono font-semibold text-on-surface">
                  {formatSec(info.verifiedOfflineSeconds)}
                </span>
              </div>
              <div className="text-on-surface-variant">
                Already granted:{' '}
                <span className="font-mono font-semibold text-on-surface">
                  {info.alreadyGrantedMinutes} min
                </span>
              </div>
              <div className="text-primary font-medium pt-0.5">
                You can grant up to {maxMins} {maxMins === 1 ? 'minute' : 'minutes'}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-end gap-3">
              <div className="w-28">
                <Input
                  label="Minutes"
                  type="number"
                  min={1}
                  max={Math.max(1, maxMins)}
                  value={minutes}
                  onChange={(e) => setMinutes(e.target.value)}
                  disabled={submitting || maxMins === 0}
                />
              </div>
              <div className="flex gap-1.5 pb-1">
                {[1, 2, 3].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={preset > maxMins || submitting}
                    onClick={() => setMinutes(String(preset))}
                    className={`px-2.5 py-1.5 rounded-lg font-mono text-xs border cursor-pointer disabled:opacity-40 ${
                      minsNum === preset
                        ? 'bg-primary-tint text-primary border-primary font-semibold'
                        : 'bg-surface-container-low border-border-subtle text-on-surface'
                    }`}
                  >
                    +{preset}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <Textarea
            label="Reason"
            rows={3}
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={submitting}
            placeholder="Describe verified connection interruption (10–300 characters)..."
            hint="This will be recorded in the exam activity log."
          />

          {error && (
            <div className="rounded-lg bg-danger-bg border border-danger-border p-3 text-xs text-danger">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting} disabled={!isValid}>
              <Clock className="w-4 h-4" strokeWidth={1.5} />
              Grant {minsNum || 0} {minsNum === 1 ? 'minute' : 'minutes'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
