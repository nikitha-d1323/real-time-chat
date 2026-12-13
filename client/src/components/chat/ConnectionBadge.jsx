const STYLES = {
  connected: { dot: 'bg-emerald-500', text: 'Connected' },
  connecting: { dot: 'bg-amber-500', text: 'Connecting...' },
  disconnected: { dot: 'bg-red-500', text: 'Offline' },
};

export default function ConnectionBadge({ status }) {
  const { dot, text } = STYLES[status] ?? STYLES.connecting;
  return (
    <span className="flex items-center gap-1.5 text-xs text-slate-500" data-testid="connection" data-status={status}>
      <span className={`h-2 w-2 rounded-full ${dot}`} />
      {text}
    </span>
  );
}
