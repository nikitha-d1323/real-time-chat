import { useLayoutEffect, useRef, useState } from 'react';
import Avatar from '../Avatar';
import { dayLabel, formatTime, sameDay } from '../../utils';

const GROUP_GAP_MS = 5 * 60 * 1000;

function Bubble({ message, mine, onDelete }) {
  if (message.deleted) {
    return (
      <p className="rounded-2xl border border-dashed border-slate-300 px-3 py-1.5 text-sm italic text-slate-400">
        This message was deleted
      </p>
    );
  }
  return (
    <div className="group flex items-center gap-2">
      {mine && (
        <button
          onClick={() => onDelete(message)}
          aria-label="Delete message"
          className="invisible text-xs text-slate-400 hover:text-red-600 focus:visible group-hover:visible"
        >
          Delete
        </button>
      )}
      <p
        data-testid="message"
        className={`whitespace-pre-wrap break-words rounded-2xl px-3 py-1.5 text-sm ${
          mine ? 'rounded-br-sm bg-indigo-600 text-white' : 'rounded-bl-sm border bg-white text-slate-900'
        }`}
      >
        {message.content}
      </p>
    </div>
  );
}

export default function MessageList({ roomId, messages, meId, onDelete }) {
  const scroller = useRef(null);
  const atBottom = useRef(true);
  const [showJump, setShowJump] = useState(false);
  const lastId = messages.at(-1)?.id;

  const scrollToBottom = () => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  };

  // Opening a room always starts at the newest message
  useLayoutEffect(() => {
    atBottom.current = true;
    setShowJump(false);
    scrollToBottom();
  }, [roomId]);

  // A new message: follow it if you were at the bottom (or wrote it), otherwise offer a jump button
  useLayoutEffect(() => {
    const last = messages.at(-1);
    if (!last) return;
    if (atBottom.current || last.user_id === meId) {
      scrollToBottom();
      setShowJump(false);
    } else {
      setShowJump(true);
    }
  }, [lastId]); // eslint-disable-line react-hooks/exhaustive-deps

  function handleScroll() {
    const el = scroller.current;
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (atBottom.current) setShowJump(false);
  }

  return (
    <div className="relative min-h-0 flex-1">
      <div ref={scroller} onScroll={handleScroll} data-testid="messages" className="h-full overflow-y-auto px-4 py-4">
        {messages.map((message, i) => {
          const prev = messages[i - 1];
          const newDay = !prev || !sameDay(prev.created_at, message.created_at);
          const mine = message.user_id === meId;
          const startsGroup =
            newDay || prev.user_id !== message.user_id ||
            new Date(message.created_at) - new Date(prev.created_at) > GROUP_GAP_MS;

          return (
            <div key={message.id}>
              {newDay && (
                <div className="my-4 flex items-center gap-3 text-xs text-slate-400">
                  <span className="h-px flex-1 bg-slate-200" />
                  {dayLabel(message.created_at)}
                  <span className="h-px flex-1 bg-slate-200" />
                </div>
              )}
              <div className={`flex gap-2 ${startsGroup ? 'mt-3' : 'mt-0.5'} ${mine ? 'justify-end' : ''}`}>
                {!mine && (startsGroup
                  ? <Avatar name={message.username} id={message.user_id} size="h-8 w-8 text-xs" />
                  : <span className="w-8 shrink-0" />)}
                <div className={`flex max-w-[75%] flex-col ${mine ? 'items-end' : 'items-start'}`}>
                  {startsGroup && (
                    <span className="mb-0.5 px-1 text-xs text-slate-500">
                      {!mine && <span className="font-medium text-slate-700">{message.username} · </span>}
                      {formatTime(message.created_at)}
                    </span>
                  )}
                  <Bubble message={message} mine={mine} onDelete={onDelete} />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {showJump && (
        <button
          onClick={() => { scrollToBottom(); setShowJump(false); }}
          className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white shadow-lg hover:bg-indigo-700"
        >
          ↓ New messages
        </button>
      )}
    </div>
  );
}
