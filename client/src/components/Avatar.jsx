import { initials } from '../utils';

const COLORS = [
  'bg-indigo-100 text-indigo-700',
  'bg-emerald-100 text-emerald-700',
  'bg-amber-100 text-amber-800',
  'bg-rose-100 text-rose-700',
  'bg-sky-100 text-sky-700',
  'bg-violet-100 text-violet-700',
];

// Pass online={true/false} to add a green or grey status dot
export default function Avatar({ name, id, size = 'h-9 w-9 text-sm', online }) {
  const color = COLORS[(Number(id) || 0) % COLORS.length];
  const circle = (
    <span
      title={name}
      className={`inline-flex ${size} shrink-0 items-center justify-center rounded-full font-semibold ${color}`}
    >
      {initials(name)}
    </span>
  );
  if (online === undefined) return circle;

  return (
    <span className="relative inline-flex shrink-0">
      {circle}
      <span
        data-testid="presence-dot"
        data-online={online}
        className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white ${online ? 'bg-emerald-500' : 'bg-slate-300'}`}
      />
    </span>
  );
}
