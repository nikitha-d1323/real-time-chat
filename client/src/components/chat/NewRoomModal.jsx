import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useChat } from '../../chat/ChatContext';
import Modal from '../Modal';
import { inputClass, primaryButton, secondaryButton } from '../../utils';

export default function NewRoomModal({ onClose }) {
  const { createRoom } = useChat();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!name.trim()) return setError('Give the room a name');
    setBusy(true);
    setError('');
    try {
      const room = await createRoom(name);
      onClose();
      navigate(`/rooms/${room.id}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal title="New room" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-3">
        <input className={inputClass} autoFocus placeholder="Room name, for example design-team"
          value={name} onChange={(e) => setName(e.target.value)} />
        <p className="text-xs text-slate-500">
          2 to 30 letters, numbers, dashes or underscores. Anyone can find and join it.
        </p>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryButton}>Cancel</button>
          <button disabled={busy} className={primaryButton}>{busy ? 'Creating...' : 'Create room'}</button>
        </div>
      </form>
    </Modal>
  );
}
