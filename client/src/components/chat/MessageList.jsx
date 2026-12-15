import { useLayoutEffect, useRef, useState } from 'react';
import Avatar from '../Avatar';
import { dayLabel, formatTime, sameDay } from '../../utils';

const GROUP_GAP_MS = 5 * 60 * 1000;

// Turns web addresses (http or https only) into links. Everything else stays plain text.
function renderText(text, mine) {
  return text.split(/(https?:\/\/[^\s<>"]+)/g).map((part, i) => {
    if (i % 2 === 0) return part; // split keeps the matched addresses at the odd positions
    const trailing = part.match(/[.,!?;:)\]]+$/)?.[0] ?? ''; // keep a closing "." or ")" out of the link
    const url = trailing ? part.slice(0, -trailing.length) : part;
    return (
      <span key={i}>
        <a href={url} target="_blank" rel="noopener noreferrer"
          className={`underline ${mine ? 'text-white' : 'text-indigo-600'}`}>{url}</a>
        {trailing}
      </span>
    );
  });
}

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
        {renderText(message.content, mine)}
      </p>
    </div>
  );
}

export default function MessageList({ roomId, messages, meId, onDelete, hasMore, loadingOlder, onLoadOlder, firstUnreadId }) {
  const scroller = useRef(null);
  const atBottom = useRef(true);
  const snap = useRef({ roomId: null, firstId: null, height: 0, top: 0 }); // geometry after the last render
  const [showJump, setShowJump] = useState(false);
  const lastId = messages.at(-1)?.id;
  const firstId = messages[0]?.id;

  const scrollToBottom = () => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  };

  // Older messages were added above: keep the same messages in view instead of jumping to the top
  useLayoutEffect(() => {
    const el = scroller.current;
    const s = snap.current;
    if (s.roomId === roomId && s.firstId != null && firstId != null && firstId < s.firstId) {
      el.scrollTop = s.top + (el.scrollHeight - s.height);
    }
  });

  // Opening a room: start at the first unread message if there is one, otherwise at the newest
  useLayoutEffect(() => {
    const el = scroller.current;
    const divider = el.querySelector('[data-unread-divider]');
    if (divider) {
      atBottom.current = false;
      el.scrollTop = Math.max(divider.offsetTop - 60, 0);
    } else {
      atBottom.current = true;
      scrollToBottom();
    }
    setShowJump(false);
  }, [roomId]); // eslint-disable-line react-hooks/exhaustive-deps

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

  // Must stay last: remembers where everything is, for the "older messages" adjustment above
  useLayoutEffect(() => {
    const el = scroller.current;
    snap.current = { roomId, firstId, height: el.scrollHeight, top: el.scrollTop };
  });

  function handleScroll() {
    const el = scroller.current;
    // Only a move UP counts as "wants older messages". Jumping to the unread line when a room opens does not.
    const movedUp = el.scrollTop < snap.current.top;
    snap.current.top = el.scrollTop;
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (atBottom.current) setShowJump(false);
    if (movedUp && el.scrollTop < 120 && hasMore && !loadingOlder) onLoadOlder();
  }

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scroller}
        onScroll={handleScroll}
        data-testid="messages"
        style={{ overflowAnchor: 'none' }}
        className="relative h-full overflow-y-auto px-4 py-4"
      >
        <div className="pb-2 text-center text-xs text-slate-400" data-testid="history-top">
          {hasMore ? (
            loadingOlder ? 'Loading earlier messages...' : (
              <button onClick={onLoadOlder} className="text-indigo-600 hover:underline">Load earlier messages</button>
            )
          ) : 'This is the start of the conversation'}
        </div>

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
              {message.id === firstUnreadId && (
                <div data-unread-divider className="my-3 flex items-center gap-3 text-xs font-semibold text-indigo-600">
                  <span className="h-px flex-1 bg-indigo-200" />
                  New messages
                  <span className="h-px flex-1 bg-indigo-200" />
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
