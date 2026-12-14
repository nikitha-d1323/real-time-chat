import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useChat } from '../chat/ChatContext';
import Avatar from '../components/Avatar';
import Composer from '../components/chat/Composer';
import ConnectionBadge from '../components/chat/ConnectionBadge';
import MembersModal from '../components/chat/MembersModal';
import MessageList from '../components/chat/MessageList';
import TypingIndicator from '../components/chat/TypingIndicator';
import { lastSeenText, roomTitle } from '../utils';

// One open conversation: header, messages and the box to type in
export default function ChatWindow() {
  const id = Number(useParams().roomId);
  const { user } = useAuth();
  const navigate = useNavigate();
  const chat = useChat();
  const { rooms, messages, users, typing, connection } = chat;
  const [error, setError] = useState('');
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [showMembers, setShowMembers] = useState(false);

  const room = rooms?.find((r) => r.id === id);
  const bucket = messages[id];
  const hasRoom = Boolean(room);

  useEffect(() => {
    setError('');
    setShowMembers(false);
    if (!hasRoom) return undefined;
    chat.openRoom(id).catch((err) => setError(err.message));
    return () => chat.closeRoom(id);
  }, [id, hasRoom]); // eslint-disable-line react-hooks/exhaustive-deps

  // Remember where "new" started when the room was opened, so the divider does not move while you read
  const divider = useRef({ roomId: null, mark: 0, firstUnread: undefined });
  if (room && divider.current.roomId !== id) {
    divider.current = { roomId: id, mark: room.last_read_message_id, firstUnread: undefined };
  }
  if (bucket?.loaded && divider.current.roomId === id && divider.current.firstUnread === undefined) {
    divider.current.firstUnread =
      bucket.items.find((m) => m.id > divider.current.mark && m.user_id !== user.id)?.id ?? null;
  }

  if (rooms === null) return <p className="p-6 text-slate-500">Loading...</p>;
  if (!room) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
        <p className="text-lg font-medium">Room not found</p>
        <p className="text-sm text-slate-500">It may not exist, or you are not a member of it.</p>
        <Link to="/" className="text-indigo-600 hover:underline">Back to your rooms</Link>
      </div>
    );
  }

  async function handleLeave() {
    if (!window.confirm(`Leave #${room.name}? You can join again later.`)) return;
    try {
      await chat.leaveRoom(room.id);
      navigate('/');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDelete(message) {
    if (!window.confirm('Delete this message for everyone?')) return;
    try {
      await chat.deleteMessage(message);
    } catch (err) {
      setError(err.message);
    }
  }

  async function loadOlder() {
    if (loadingOlder) return;
    setLoadingOlder(true);
    try {
      await chat.loadOlder(id);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingOlder(false);
    }
  }

  const items = bucket?.items ?? [];
  const typists = Object.values(typing[id] ?? {}).map((t) => t.username);
  const peer = room.type === 'dm' ? users.find((u) => u.id === room.dm_user?.id) ?? room.dm_user : null;

  return (
    <>
      <header className="flex items-center gap-3 border-b bg-white px-4 py-3">
        <Link to="/" aria-label="Back to rooms" className="rounded px-2 py-1 text-lg hover:bg-slate-100 md:hidden">←</Link>
        {peer && <Avatar name={room.name} id={peer.id} online={Boolean(peer.online)} />}
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-semibold leading-tight" data-testid="room-title">{roomTitle(room)}</h2>
          {peer && (
            <p className="text-xs text-slate-500" data-testid="peer-status">
              {peer.online ? 'online' : lastSeenText(peer.last_seen)}
            </p>
          )}
        </div>
        <span className="hidden sm:block"><ConnectionBadge status={connection} /></span>
        {room.type === 'public' && (
          <>
            <button onClick={() => setShowMembers(true)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100">
              Members
            </button>
            <button onClick={handleLeave} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100">
              Leave
            </button>
          </>
        )}
      </header>

      {connection === 'disconnected' && (
        <p className="bg-amber-50 px-4 py-2 text-center text-sm text-amber-800" role="status">
          You are offline. Trying to reconnect...
        </p>
      )}
      {error && <p className="bg-red-50 px-4 py-2 text-center text-sm text-red-700">{error}</p>}

      {!bucket?.loaded && !error ? (
        <p className="flex-1 p-6 text-center text-slate-500">Loading messages...</p>
      ) : items.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center text-center text-slate-500">
          <p className="text-3xl">👋</p>
          <p className="mt-2">No messages yet. Say hello!</p>
        </div>
      ) : (
        <MessageList
          roomId={id}
          messages={items}
          meId={user.id}
          onDelete={handleDelete}
          hasMore={bucket.hasMore}
          loadingOlder={loadingOlder}
          onLoadOlder={loadOlder}
          firstUnreadId={divider.current.firstUnread}
        />
      )}

      <TypingIndicator names={typists} />
      <Composer
        key={id}
        roomName={roomTitle(room)}
        disabled={connection !== 'connected'}
        onSend={(content) => chat.sendMessage(id, content)}
        onTyping={() => chat.notifyTyping(id)}
        onStopTyping={() => chat.stopTyping(id)}
      />

      {showMembers && <MembersModal room={room} onClose={() => setShowMembers(false)} />}
    </>
  );
}
