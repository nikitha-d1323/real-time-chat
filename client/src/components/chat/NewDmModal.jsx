import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { useChat } from '../../chat/ChatContext';
import Avatar from '../Avatar';
import Modal from '../Modal';
import { inputClass, lastSeenText } from '../../utils';

// Pick a person to start a private conversation with
export default function NewDmModal({ onClose }) {
  const { user } = useAuth();
  const { users, startDm } = useChat();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  const others = users.filter((u) => u.id !== user.id && u.username.toLowerCase().includes(search.trim().toLowerCase()));

  async function pick(person) {
    try {
      const room = await startDm(person.id);
      onClose();
      navigate(`/rooms/${room.id}`);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <Modal title="New message" onClose={onClose}>
      <input className={inputClass} autoFocus placeholder="Search people" value={search}
        onChange={(e) => setSearch(e.target.value)} />
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      <ul className="mt-3 max-h-72 divide-y overflow-y-auto">
        {others.map((person) => (
          <li key={person.id}>
            <button onClick={() => pick(person)} className="flex w-full items-center gap-3 px-1 py-2.5 text-left hover:bg-slate-50">
              <Avatar name={person.username} id={person.id} online={person.online} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{person.username}</span>
                <span className="block text-xs text-slate-500">{person.online ? 'online' : lastSeenText(person.last_seen)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {others.length === 0 && (
        <p className="py-6 text-center text-sm text-slate-500">
          {users.length <= 1 ? 'No one else has signed up yet. Ask a friend to register!' : 'No one matches that search.'}
        </p>
      )}
    </Modal>
  );
}
