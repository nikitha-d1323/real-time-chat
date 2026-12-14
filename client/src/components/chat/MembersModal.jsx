import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../api';
import { useAuth } from '../../auth/AuthContext';
import { useChat } from '../../chat/ChatContext';
import Avatar from '../Avatar';
import Modal from '../Modal';
import { lastSeenText } from '../../utils';

// Who is in this room, and who is online right now
export default function MembersModal({ room, onClose }) {
  const { user } = useAuth();
  const { users, startDm } = useChat();
  const navigate = useNavigate();
  const [members, setMembers] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getMembers(room.id).then(setMembers).catch((err) => setError(err.message));
  }, [room.id]);

  async function message(person) {
    try {
      const dm = await startDm(person.id);
      onClose();
      navigate(`/rooms/${dm.id}`);
    } catch (err) {
      setError(err.message);
    }
  }

  // Online status stays live: prefer the shared people list over the snapshot we fetched
  const live = (m) => users.find((u) => u.id === m.id) ?? m;

  return (
    <Modal title={`Members of #${room.name}`} onClose={onClose}>
      {error && <p className="mb-2 text-sm text-red-600">{error}</p>}
      {members === null && !error && <p className="text-sm text-slate-500">Loading...</p>}
      <ul className="max-h-80 divide-y overflow-y-auto">
        {members?.map((m) => {
          const person = live(m);
          const isMe = m.id === user.id;
          return (
            <li key={m.id} className="flex items-center gap-3 py-2.5">
              <Avatar name={m.username} id={m.id} online={person.online} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{m.username}{isMe && ' (you)'}</span>
                <span className="block text-xs text-slate-500">{person.online ? 'online' : lastSeenText(person.last_seen)}</span>
              </span>
              {!isMe && (
                <button onClick={() => message(person)} className="rounded-lg border border-slate-300 px-3 py-1 text-sm hover:bg-slate-100">
                  Message
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}
