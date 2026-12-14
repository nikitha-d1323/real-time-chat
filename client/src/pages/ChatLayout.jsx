import { useState } from 'react';
import { Outlet, useMatch, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import BrowseRoomsModal from '../components/chat/BrowseRoomsModal';
import NewDmModal from '../components/chat/NewDmModal';
import NewRoomModal from '../components/chat/NewRoomModal';
import Sidebar from '../components/chat/Sidebar';
import { useChat } from '../chat/ChatContext';

// The whole chat screen: rooms on the left, the open conversation on the right.
// On a phone only one of the two is visible at a time.
export default function ChatLayout() {
  const { user, logout } = useAuth();
  const { rooms, users, connection } = useChat();
  const navigate = useNavigate();
  const roomOpen = Boolean(useMatch('/rooms/:roomId'));
  const [modal, setModal] = useState(null); // 'browse' | 'new' | 'dm' | null

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className="flex h-dvh bg-slate-50 text-slate-900">
      <aside className={`${roomOpen ? 'hidden' : 'flex'} w-full flex-col border-r bg-white md:flex md:w-80`}>
        <Sidebar
          rooms={rooms}
          users={users}
          me={user}
          connection={connection}
          onBrowse={() => setModal('browse')}
          onNewRoom={() => setModal('new')}
          onNewDm={() => setModal('dm')}
          onLogout={handleLogout}
        />
      </aside>

      <main className={`${roomOpen ? 'flex' : 'hidden'} min-w-0 flex-1 flex-col md:flex`}>
        <Outlet />
      </main>

      {modal === 'browse' && <BrowseRoomsModal onClose={() => setModal(null)} />}
      {modal === 'new' && <NewRoomModal onClose={() => setModal(null)} />}
      {modal === 'dm' && <NewDmModal onClose={() => setModal(null)} />}
    </div>
  );
}
