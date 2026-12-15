import { useState } from 'react';

export default function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));

  function toggle() {
    const next = !dark;
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem('chat_theme', next ? 'dark' : 'light');
    } catch {
      // storage can be blocked; the theme still changes for this visit
    }
    setDark(next);
  }

  return (
    <button
      onClick={toggle}
      aria-label="Toggle dark mode"
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm hover:bg-slate-100"
    >
      {dark ? '☀️' : '🌙'}
    </button>
  );
}
