export const initials = (name = '') =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?';

export const formatTime = (iso) =>
  iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';

const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
export { sameDay };

// "Today", "Yesterday", or a short date, for the dividers between days
export function dayLabel(iso) {
  const date = new Date(iso);
  const now = new Date();
  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(date, now)) return 'Today';
  if (sameDay(date, yesterday)) return 'Yesterday';
  return date.toLocaleDateString([], {
    weekday: 'short', day: 'numeric', month: 'short',
    year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  });
}

// Time for today, short date for older, used on the room list
export function listTime(iso) {
  if (!iso) return '';
  return sameDay(iso, new Date()) ? formatTime(iso) : new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short' });
}

export function previewText(message, meId) {
  if (!message) return 'No messages yet';
  if (message.deleted) return 'Message deleted';
  return `${message.user_id === meId ? 'You' : message.username}: ${message.content}`;
}

export const roomTitle = (room) => (room.type === 'dm' ? room.name : `# ${room.name}`);

// Shared Tailwind class strings
export const inputClass =
  'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';
export const primaryButton =
  'rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50';
export const secondaryButton =
  'rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-100 disabled:opacity-50';

// "online", or how long ago someone was last around
export function lastSeenText(iso) {
  if (!iso) return 'offline';
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return 'last seen just now';
  if (minutes < 60) return `last seen ${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `last seen ${hours} h ago`;
  return `last seen ${new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short' })}`;
}
