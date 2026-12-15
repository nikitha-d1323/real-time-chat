import { NavLink } from 'react-router-dom';
import Avatar from '../Avatar';
import { listTime, previewText, secondaryButton } from '../../utils';
import ConnectionBadge from './ConnectionBadge';
import ThemeToggle from '../ThemeToggle';

function RoomRow({ room, meId, online }) {
  const unread = room.unread_count > 0;
  return (
    <NavLink
      to={`/rooms/${room.id}`}
      data-testid={`room-${room.name}`}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-lg px-3 py-2 ${isActive ? 'bg-indigo-50' : 'hover:bg-slate-100'}`
      }
    >
      {room.type === 'dm' ? (
        <Avatar name={room.name} id={room.dm_user?.id} online={online} />
      ) : (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500">#</span>
      )}
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className={`truncate text-sm ${unread ? 'font-bold text-slate-900' : 'font-medium'}`}>{room.name}</span>
          <span className="shrink-0 text-xs text-slate-400">{listTime(room.last_message?.created_at)}</span>
        </span>
        <span className="flex items-center justify-between gap-2">
          <span className={`truncate text-xs ${unread ? 'text-slate-700' : 'text-slate-500'}`}>
            {previewText(room.last_message, meId)}
          </span>
          {unread && (
            <span data-testid="unread" className="shrink-0 rounded-full bg-indigo-600 px-1.5 text-xs font-semibold text-white">
              {room.unread_count > 99 ? '99+' : room.unread_count}
            </span>
          )}
        </span>
      </span>
    </NavLink>
  );
}

export default function Sidebar({ rooms, users, me, connection, onBrowse, onNewRoom, onNewDm, onLogout }) {
  const publicRooms = (rooms ?? []).filter((r) => r.type === 'public');
  const dms = (rooms ?? []).filter((r) => r.type === 'dm');
  // Live online status comes from the shared people list; the room's own copy is the fallback
  const onlineOf = (room) => users.find((u) => u.id === room.dm_user?.id)?.online ?? room.dm_user?.online ?? false;

  return (
    <>
      <div className="border-b p-4">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-bold">💬 Chat</h1>
          <ConnectionBadge status={connection} />
        </div>
        <div className="mt-3 flex gap-2">
          <button onClick={onBrowse} className={`${secondaryButton} flex-1 !px-2 !py-1.5`}>Browse rooms</button>
          <button onClick={onNewRoom} className={`${secondaryButton} flex-1 !px-2 !py-1.5`}>+ New room</button>
        </div>
      </div>

      <nav className="flex-1 space-y-4 overflow-y-auto p-2" aria-label="Rooms">
        {rooms === null && <p className="p-3 text-sm text-slate-500">Loading...</p>}

        {rooms !== null && (
          <div>
            <h2 className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Rooms</h2>
            {publicRooms.length === 0 && <p className="px-3 py-2 text-sm text-slate-500">You have not joined any rooms yet.</p>}
            {publicRooms.map((room) => <RoomRow key={room.id} room={room} meId={me.id} />)}
          </div>
        )}

        {rooms !== null && (
          <div>
            <div className="flex items-center justify-between px-3 pb-1">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Direct messages</h2>
              <button onClick={onNewDm} aria-label="New message" title="New message"
                className="rounded px-2 text-lg leading-none text-slate-500 hover:bg-slate-100">+</button>
            </div>
            {dms.length === 0 && <p className="px-3 py-2 text-sm text-slate-500">No conversations yet.</p>}
            {dms.map((room) => <RoomRow key={room.id} room={room} meId={me.id} online={onlineOf(room)} />)}
          </div>
        )}
      </nav>

      <div className="flex items-center gap-3 border-t p-3">
        <Avatar name={me.username} id={me.id} />
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{me.username}</span>
        <ThemeToggle />
        <button onClick={onLogout} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100">
          Log out
        </button>
      </div>
    </>
  );
}
