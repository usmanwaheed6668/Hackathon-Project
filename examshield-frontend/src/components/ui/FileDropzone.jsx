import React, { useRef, useState } from 'react';
import { UploadCloud } from 'lucide-react';
import toast from 'react-hot-toast';

export function FileDropzone({
  onFileSelected,
  accept = '.csv,.json',
  maxBytes = 2 * 1024 * 1024,
  disabled = false,
}) {
  const inputRef = useRef(null);
  const [dragActive, setDragActive] = useState(false);

  const validateAndEmit = (file) => {
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase();
    const allowed = accept
      .split(',')
      .map((s) => s.replace('.', '').trim().toLowerCase());
    if (!allowed.includes(ext)) {
      toast.error(`Unsupported file type. Allowed: ${accept}`);
      return;
    }
    if (file.size > maxBytes) {
      toast.error(`File exceeds maximum size of ${Math.round(maxBytes / (1024 * 1024))} MB.`);
      return;
    }
    onFileSelected(file);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDragActive(true);
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragActive(false);
        if (disabled) return;
        const f = e.dataTransfer.files?.[0];
        validateAndEmit(f);
      }}
      onClick={() => !disabled && inputRef.current?.click()}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !disabled) {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
        disabled
          ? 'opacity-60 cursor-not-allowed border-border-subtle bg-surface-container-low'
          : dragActive
          ? 'border-primary bg-primary-soft cursor-pointer'
          : 'border-outline-variant bg-surface-container-lowest hover:border-primary cursor-pointer'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="sr-only"
        disabled={disabled}
        onChange={(e) => {
          validateAndEmit(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <div className="w-11 h-11 rounded-xl bg-primary-tint text-primary flex items-center justify-center mx-auto mb-3">
        <UploadCloud className="w-6 h-6" strokeWidth={1.5} />
      </div>
      <p className="text-sm font-medium text-on-surface">
        Drag and drop your file here, or <span className="text-primary underline">browse</span>
      </p>
      <p className="text-xs text-on-surface-variant mt-1">
        UTF-8 CSV or JSON · Max {Math.round(maxBytes / (1024 * 1024))} MB
      </p>
    </div>
  );
}
