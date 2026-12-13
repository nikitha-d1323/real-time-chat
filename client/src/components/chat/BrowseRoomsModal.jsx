import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../api';
import { useChat } from '../../chat/ChatContext';
import Modal from '../Modal';
import { primaryButton, secondaryButton } from '../../utils';

export default function BrowseRoomsModal({ onClose }) {
  const { joinRoom } = useChat();
  const navigate = useNavigate();
  const [rooms, setRooms] = useState(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    api.browseRooms().then(setRooms).catch((err) => setError(err.message));
  }, []);

  async function join(room) {
    setBusyId(room.id);
    try {
      await joinRoom(room.id);
      onClose();
      navigate(`/rooms/${room.id}`);
    } catch (err) {
      setError(err.message);
      setBusyId(null);
    }
  }

  return (
    <Modal title="Browse rooms" onClose={onClose}>
      {error && <p className="mb-3 text-sm text-red-600">{error}</p>}
      {rooms === null && !error && <p className="text-sm text-slate-500">Loading...</p>}
      <ul className="divide-y">
        {rooms?.map((room) => (
          <li key={room.id} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="truncate font-medium"># {room.name}</p>
              <p className="text-xs text-slate-500">{room.member_count} {room.member_count === 1 ? 'member' : 'members'}</p>
            </div>
            {room.joined ? (
              <button className={secondaryButton} onClick={() => { onClose(); navigate(`/rooms/${room.id}`); }}>Open</button>
            ) : (
              <button className={primaryButton} disabled={busyId === room.id} onClick={() => join(room)}>
                {busyId === room.id ? 'Joining...' : 'Join'}
              </button>
            )}
          </li>
        ))}
      </ul>
    </Modal>
  );
}
