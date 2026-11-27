import React, { useState } from 'react';
import { Megaphone, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import { examinerMonitorApi } from '../../../api/examinerMonitorApi';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Textarea } from '../../../components/ui/Textarea';

export function AnnouncementBox({ examId, onSent }) {
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const handleSend = async (e) => {
    e.preventDefault();
    const trimmed = message.trim();
    if (!trimmed || sending) return;
    setSending(true);
    try {
      await examinerMonitorApi.sendAnnouncement(examId, { message: trimmed });
      setMessage('');
      toast.success('Announcement broadcast');
      onSent?.();
    } catch (err) {
      toast.error(err?.message || 'Failed to send announcement');
    } finally {
      setSending(false);
    }
  };

  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-2">
        <Megaphone className="w-4 h-4 text-primary" strokeWidth={1.5} />
        <h2 className="text-sm font-semibold text-on-surface">Broadcast announcement</h2>
      </div>

      <form onSubmit={handleSend} className="space-y-3">
        <Textarea
          rows={3}
          maxLength={500}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          disabled={sending}
          placeholder="Message for active candidates..."
          hint="Candidates see it as a banner during their exam"
        />
        <Button
          type="submit"
          size="sm"
          className="w-full"
          loading={sending}
          disabled={!message.trim()}
        >
          <Send className="w-3.5 h-3.5" strokeWidth={1.5} />
          Send announcement
        </Button>
      </form>
    </Card>
  );
}
