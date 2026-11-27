import { useCallback, useState } from 'react';
import toast from 'react-hot-toast';

export function useCopyToClipboard() {
  const [copied, setCopied] = useState(false);

  const copy = useCallback(async (text, successMessage = 'Copied to clipboard') => {
    if (!text) return false;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success(successMessage);
      setTimeout(() => setCopied(false), 2000);
      return true;
    } catch {
      toast.error('Unable to copy to clipboard');
      return false;
    }
  }, []);

  return { copied, copy };
}
