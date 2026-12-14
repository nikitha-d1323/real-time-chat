// All chat data in one place. The socket and the API dispatch actions; the screens just read it.
export const initialState = {
  rooms: null,              // null until the first load finishes
  messages: {},             // roomId -> { items: [...], hasMore, loaded }
  users: [],                // everyone, with online status and last seen
  typing: {},               // roomId -> { userId: { username, expiresAt } }
  connection: 'connecting', // 'connecting' | 'connected' | 'disconnected'
};

const lastId = (room) => room.last_message?.id ?? 0;

// Rooms with the most recent activity first
export const sortRooms = (rooms) =>
  [...rooms].sort((a, b) => lastId(b) - lastId(a) || String(a.name).localeCompare(String(b.name)));

// Combines two lists of messages without duplicates, oldest first
export function mergeMessages(existing = [], incoming = []) {
  const byId = new Map(existing.map((m) => [m.id, m]));
  incoming.forEach((m) => byId.set(m.id, m));
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

const withoutTyper = (typing, roomId, userId) => {
  if (!typing[roomId]?.[userId]) return typing;
  const { [userId]: _gone, ...rest } = typing[roomId];
  return { ...typing, [roomId]: rest };
};

export function chatReducer(state, action) {
  switch (action.type) {
    case 'connection':
      // "is typing" labels from before a disconnect would be stale
      return { ...state, connection: action.status, typing: action.status === 'connected' ? state.typing : {} };

    case 'rooms/loaded':
      return { ...state, rooms: sortRooms(action.rooms) };

    case 'users/loaded':
      return { ...state, users: action.users };

    case 'presence/update':
      return {
        ...state,
        users: state.users.map((u) =>
          u.id === action.user_id ? { ...u, online: action.online, last_seen: action.last_seen ?? u.last_seen } : u
        ),
      };

    case 'typing/update': {
      if (!action.typing) return { ...state, typing: withoutTyper(state.typing, action.room_id, action.user_id) };
      const people = { ...(state.typing[action.room_id] ?? {}) };
      people[action.user_id] = { username: action.username, expiresAt: action.now + 4000 };
      return { ...state, typing: { ...state.typing, [action.room_id]: people } };
    }

    // A "stopped typing" message can get lost, so labels expire by themselves after a few seconds
    case 'typing/prune': {
      let changed = false;
      const next = {};
      for (const [roomId, people] of Object.entries(state.typing)) {
        next[roomId] = {};
        for (const [userId, t] of Object.entries(people)) {
          if (t.expiresAt > action.now) next[roomId][userId] = t;
          else changed = true;
        }
      }
      return changed ? { ...state, typing: next } : state;
    }

    case 'room/upsert': {
      const others = (state.rooms ?? []).filter((r) => r.id !== action.room.id);
      return { ...state, rooms: sortRooms([...others, action.room]) };
    }

    case 'room/removed': {
      const { [action.roomId]: _gone, ...messages } = state.messages;
      return { ...state, messages, rooms: (state.rooms ?? []).filter((r) => r.id !== action.roomId) };
    }

    case 'messages/loaded': {
      const previous = state.messages[action.roomId];
      return {
        ...state,
        messages: {
          ...state.messages,
          [action.roomId]: {
            items: mergeMessages(previous?.items, action.messages),
            hasMore: previous ? previous.hasMore : action.hasMore,
            loaded: true,
          },
        },
      };
    }

    // An older page of history, added above what is already there
    case 'messages/older': {
      const previous = state.messages[action.roomId];
      if (!previous) return state;
      return {
        ...state,
        messages: {
          ...state.messages,
          [action.roomId]: { ...previous, items: mergeMessages(previous.items, action.messages), hasMore: action.hasMore },
        },
      };
    }

    case 'message/added': {
      const { message, meId, isActive } = action;
      const bucket = state.messages[message.room_id];
      const messages = bucket?.loaded
        ? { ...state.messages, [message.room_id]: { ...bucket, items: mergeMessages(bucket.items, [message]) } }
        : state.messages;

      const rooms = (state.rooms ?? []).map((room) => {
        if (room.id !== message.room_id) return room;
        const unread = message.user_id !== meId && !isActive ? room.unread_count + 1 : room.unread_count;
        return { ...room, last_message: message, unread_count: unread };
      });
      // Sending a message means you are no longer typing
      return { ...state, messages, rooms: sortRooms(rooms), typing: withoutTyper(state.typing, message.room_id, message.user_id) };
    }

    case 'message/deleted': {
      const { room_id, message_id } = action;
      const blank = (m) => (m.id === message_id ? { ...m, content: '', deleted: true } : m);
      const bucket = state.messages[room_id];
      return {
        ...state,
        messages: bucket ? { ...state.messages, [room_id]: { ...bucket, items: bucket.items.map(blank) } } : state.messages,
        rooms: (state.rooms ?? []).map((room) =>
          room.id === room_id && room.last_message ? { ...room, last_message: blank(room.last_message) } : room
        ),
      };
    }

    case 'room/read':
      return {
        ...state,
        rooms: (state.rooms ?? []).map((room) =>
          room.id === action.room_id
            ? { ...room, unread_count: 0, last_read_message_id: Math.max(room.last_read_message_id, room.last_message?.id ?? 0) }
            : room
        ),
      };

    default:
      return state;
  }
}
