import { useEffect, useRef, useState } from 'react';

const MAX_LENGTH = 2000;

export default function Composer({ roomName, disabled, onSend, onTyping, onStopTyping }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const box = useRef(null);

  // Grow with the text, up to a limit
  useEffect(() => {
    const el = box.current;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [text]);

  async function submit() {
    const content = text.trim();
    if (!content || disabled) return;
    try {
      await onSend(content);
      onStopTyping?.();
      setText('');
      setError('');
    } catch (err) {
      setError(err.message); // the text stays in the box so nothing is lost
    }
  }

  function handleChange(e) {
    setText(e.target.value);
    if (e.target.value.trim()) onTyping?.();
    else onStopTyping?.();
  }

  function handleKeyDown(e) {
    // Enter sends, Shift+Enter makes a new line (and never send while an input method is composing)
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  }

  const left = MAX_LENGTH - text.length;
  return (
    <div className="border-t bg-white p-3">
      {error && <p className="mb-2 text-sm text-red-600">{error}</p>}
      <div className="flex items-end gap-2">
        <textarea
          ref={box}
          rows={1}
          autoFocus
          maxLength={MAX_LENGTH}
          value={text}
          disabled={disabled}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          placeholder={disabled ? 'Reconnecting...' : `Message ${roomName}`}
          aria-label="Message"
          className="max-h-36 flex-1 resize-none rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
        />
        <button
          onClick={submit}
          disabled={disabled || !text.trim()}
          className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          Send
        </button>
      </div>
      <p className="mt-1 flex justify-between text-xs text-slate-400">
        <span>Enter to send, Shift+Enter for a new line</span>
        {left < 200 && <span className={left < 0 ? 'text-red-600' : ''}>{left} left</span>}
      </p>
    </div>
  );
}
