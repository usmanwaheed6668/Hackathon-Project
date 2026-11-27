const PKT_TZ = 'Asia/Karachi';

export function formatPKTDateTime(isoString) {
  if (!isoString) return '—';
  try {
    const date = new Date(isoString);
    return new Intl.DateTimeFormat('en-PK', {
      timeZone: PKT_TZ,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date) + ' PKT';
  } catch {
    return isoString;
  }
}

export function formatPKTDate(isoString) {
  if (!isoString) return '—';
  try {
    const date = new Date(isoString);
    return new Intl.DateTimeFormat('en-PK', {
      timeZone: PKT_TZ,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(date);
  } catch {
    return isoString;
  }
}

export function formatPKTTime(isoString) {
  if (!isoString) return '—';
  try {
    const date = new Date(isoString);
    return new Intl.DateTimeFormat('en-PK', {
      timeZone: PKT_TZ,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(date) + ' PKT';
  } catch {
    return isoString;
  }
}

export function formatPKTWindow(startIso, endIso) {
  if (!startIso || !endIso) return '—';
  try {
    const start = new Date(startIso);
    const end = new Date(endIso);
    const datePart = new Intl.DateTimeFormat('en-PK', {
      timeZone: PKT_TZ,
      day: '2-digit',
      month: 'short',
    }).format(start);
    const timeFmt = new Intl.DateTimeFormat('en-PK', {
      timeZone: PKT_TZ,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
    return `${datePart}, ${timeFmt.format(start)} – ${timeFmt.format(end)} PKT`;
  } catch {
    return '—';
  }
}

export function formatCountdown(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function formatDurationMinutes(minutes) {
  if (minutes == null) return '—';
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export function formatRelativeSeconds(isoString) {
  if (!isoString) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - Date.parse(isoString)) / 1000));
  if (diffSec < 3) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  return `${mins}m ago`;
}

export function formatRelativeTime(isoString, nowMs = Date.now()) {
  if (!isoString) return '—';
  const diffSec = Math.max(0, Math.floor((nowMs - Date.parse(isoString)) / 1000));
  if (diffSec < 60) return 'just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} ${mins === 1 ? 'min' : 'mins'} ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} ${hrs === 1 ? 'hour' : 'hours'} ago`;
  const days = Math.floor(hrs / 24);
  return `${days} ${days === 1 ? 'day' : 'days'} ago`;
}

export function getInitials(fullName) {
  if (!fullName) return '??';
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function countWords(text) {
  if (!text || !text.trim()) return 0;
  return text.trim().split(/\s+/).length;
}

export function formatMarks(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '0.0';
  return Number(value).toFixed(1);
}

export function formatPercent(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '0.0%';
  return `${Number(value).toFixed(1)}%`;
}

export function toPKTDateTimeLocal(isoString) {
  if (!isoString) return '';
  try {
    const d = new Date(isoString);
    // Shift UTC by +5h for Asia/Karachi
    const pkt = new Date(d.getTime() + 5 * 3600 * 1000);
    return pkt.toISOString().slice(0, 16);
  } catch {
    return '';
  }
}

export function fromPKTDateTimeLocal(localStr) {
  if (!localStr) return '';
  try {
    // localStr is YYYY-MM-DDTHH:mm in PKT (+05:00)
    return new Date(`${localStr}:00+05:00`).toISOString();
  } catch {
    return '';
  }
}

export function getPKTGreeting(nowMs = Date.now()) {
  const pktHour = new Date(nowMs + 5 * 3600 * 1000).getUTCHours();
  if (pktHour < 12) return 'Good morning';
  if (pktHour < 17) return 'Good afternoon';
  return 'Good evening';
}

