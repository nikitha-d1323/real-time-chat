// "alice is typing..." (the box keeps its height so nothing jumps when it appears)
export default function TypingIndicator({ names }) {
  let text = '';
  if (names.length === 1) text = `${names[0]} is typing`;
  else if (names.length === 2) text = `${names[0]} and ${names[1]} are typing`;
  else if (names.length > 2) text = `${names.length} people are typing`;

  return (
    <div className="h-6 px-4 text-xs text-slate-500" aria-live="polite" data-testid="typing">
      {text && (
        <span className="flex items-center gap-1.5">
          <span className="flex gap-0.5" aria-hidden="true">
            {[0, 150, 300].map((delay) => (
              <span key={delay} style={{ animationDelay: `${delay}ms` }} className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" />
            ))}
          </span>
          {text}
        </span>
      )}
    </div>
  );
}
