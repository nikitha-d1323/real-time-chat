import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useChat } from '../chat/ChatContext';
import Composer from '../components/chat/Composer';
import ConnectionBadge from '../components/chat/ConnectionBadge';
import MessageList from '../components/chat/MessageList';
import { roomTitle } from '../utils';

// One open conversation: header, messages and the box to type in
export default function ChatWindow() {
  const id = Number(useParams().roomId);
  const { user } = useAuth();
  const navigate = useNavigate();
  const { rooms, messages, connection, openRoom, closeRoom, sendMessage, deleteMessage, leaveRoom } = useChat();
  const [error, setError] = useState('');

  const room = rooms?.find((r) => r.id === id);
  const bucket = messages[id];
  const hasRoom = Boolean(room);

  useEffect(() => {
    setError('');
    if (!hasRoom) return undefined;
    openRoom(id).catch((err) => setError(err.message));
    return () => closeRoom(id);
  }, [id, hasRoom, openRoom, closeRoom]);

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
      await leaveRoom(room.id);
      navigate('/');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDelete(message) {
    if (!window.confirm('Delete this message for everyone?')) return;
    try {
      await deleteMessage(message);
    } catch (err) {
      setError(err.message);
    }
  }

  const items = bucket?.items ?? [];
  return (
    <>
      <header className="flex items-center gap-3 border-b bg-white px-4 py-3">
        <Link to="/" aria-label="Back to rooms" className="rounded px-2 py-1 text-lg hover:bg-slate-100 md:hidden">←</Link>
        <h2 className="min-w-0 flex-1 truncate text-lg font-semibold" data-testid="room-title">{roomTitle(room)}</h2>
        <ConnectionBadge status={connection} />
        {room.type === 'public' && (
          <button onClick={handleLeave} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100">
            Leave
          </button>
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
        <MessageList roomId={id} messages={items} meId={user.id} onDelete={handleDelete} />
      )}

      <Composer
        key={id}
        roomName={roomTitle(room)}
        disabled={connection !== 'connected'}
        onSend={(content) => sendMessage(id, content)}
      />
    </>
  );
}
