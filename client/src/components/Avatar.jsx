import { initials } from '../utils';

const COLORS = [
  'bg-indigo-100 text-indigo-700',
  'bg-emerald-100 text-emerald-700',
  'bg-amber-100 text-amber-800',
  'bg-rose-100 text-rose-700',
  'bg-sky-100 text-sky-700',
  'bg-violet-100 text-violet-700',
];

export default function Avatar({ name, id, size = 'h-9 w-9 text-sm' }) {
  const color = COLORS[(Number(id) || 0) % COLORS.length];
  return (
    <span
      title={name}
      className={`inline-flex ${size} shrink-0 items-center justify-center rounded-full font-semibold ${color}`}
    >
      {initials(name)}
    </span>
  );
}
