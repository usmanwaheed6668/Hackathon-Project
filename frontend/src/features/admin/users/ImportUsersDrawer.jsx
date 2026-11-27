import React, { useState } from 'react';
import { CheckCircle2, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import { adminUsersApi } from '../../../api/adminUsersApi';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Drawer } from '../../../components/ui/Drawer';
import { ErrorState } from '../../../components/ui/ErrorState';
import { FileDropzone } from '../../../components/ui/FileDropzone';
import { Table } from '../../../components/ui/Table';
import { ImportErrorTable } from '../../../components/examiner/ImportErrorTable';

export function ImportUsersDrawer({ open, onClose, onImported }) {
  const [file, setFile] = useState(null);
  const [dryRun, setDryRun] = useState(null);
  const [done, setDone] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const reset = () => {
    setFile(null);
    setDryRun(null);
    setDone(null);
    setError(null);
  };

  const handleFile = async (f) => {
    setFile(f);
    setDryRun(null);
    setDone(null);
    setError(null);
    setLoading(true);
    try {
      const res = await adminUsersApi.importUsers(f, true);
      setDryRun(res);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  const handleCommit = async () => {
    if (!file || !dryRun || dryRun.validRows === 0 || loading) return;
    setLoading(true);
    try {
      const res = await adminUsersApi.importUsers(file, false);
      setDone(res);
      toast.success(`Imported ${res.imported} user(s)`);
      onImported?.();
    } catch (err) {
      toast.error(err?.message || 'Import failed');
    } finally {
      setLoading(false);
    }
  };

  const previewColumns = [
    { key: 'row', header: 'Row', render: (r) => <span className="font-mono text-xs">{r.row}</span> },
    { key: 'fullName', header: 'Name', render: (r) => <span className="text-xs font-medium">{r.fullName}</span> },
    { key: 'email', header: 'Email', render: (r) => <span className="font-mono text-xs">{r.email}</span> },
    { key: 'role', header: 'Role', render: (r) => <Badge variant="primary">{r.role}</Badge> },
  ];

  return (
    <Drawer
      open={open}
      onClose={() => {
        reset();
        onClose();
      }}
      title="Import Users"
      subtitle="Upload CSV or JSON with columns: fullName, email, role"
      width="w-[560px]"
    >
      <div className="space-y-5">
        {!dryRun && !done && (
          <FileDropzone accept=".csv,.json" onFileSelected={handleFile} disabled={loading} />
        )}

        {error && (
          <ErrorState
            message={error.message || 'Validation failed.'}
            onRetry={() => file && handleFile(file)}
          />
        )}

        {done ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-answered-bg border border-answered-border p-4 flex items-center gap-3 text-answered">
              <CheckCircle2 className="w-5 h-5 shrink-0" strokeWidth={1.5} />
              <div className="text-sm">
                <div className="font-semibold">Imported {done.imported} user(s)</div>
                <div className="text-xs">All imported accounts require password change on first sign-in.</div>
              </div>
            </div>
            {Array.isArray(done.credentials) && done.credentials.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                  One-time temporary passwords (save now)
                </div>
                <div className="max-h-60 overflow-y-auto rounded-lg border border-border-subtle divide-y divide-border-subtle">
                  {done.credentials.map((c) => (
                    <div key={c.email} className="px-3 py-2 flex items-center justify-between text-xs">
                      <span className="font-mono text-on-surface">{c.email}</span>
                      <span className="font-mono font-semibold text-primary select-all">{c.temporaryPassword}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <Button
              className="w-full"
              onClick={() => {
                reset();
                onClose();
              }}
            >
              Done
            </Button>
          </div>
        ) : dryRun ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-semibold text-on-surface">{dryRun.fileName}</div>
                <div className="text-xs text-on-surface-variant font-mono">
                  {dryRun.totalRows} rows
                </div>
              </div>
              <div className="flex gap-2">
                <Badge variant="answered">{dryRun.validRows} valid</Badge>
                <Badge variant={dryRun.errors.length > 0 ? 'danger' : 'unvisited'}>
                  {dryRun.errors.length} errors
                </Badge>
              </div>
            </div>

            {dryRun.errors.length > 0 && <ImportErrorTable errors={dryRun.errors} />}

            {dryRun.preview.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                  Preview (first {dryRun.preview.length})
                </div>
                <Table
                  columns={previewColumns}
                  rows={dryRun.preview}
                  keyField="row"
                  caption="Valid user import preview"
                />
              </div>
            )}

            <div className="pt-3 border-t border-border-subtle flex items-center justify-between">
              <Button variant="ghost" onClick={reset} disabled={loading}>
                <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
                Re-upload
              </Button>
              <Button
                onClick={handleCommit}
                loading={loading}
                disabled={dryRun.validRows === 0}
              >
                Import {dryRun.validRows} valid users
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </Drawer>
  );
}
