// All chat data in one place. The socket and the API dispatch actions; the screens just read it.
export const initialState = {
  rooms: null,          // null until the first load finishes
  messages: {},         // roomId -> { items: [...], hasMore, loaded }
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

export function chatReducer(state, action) {
  switch (action.type) {
    case 'connection':
      return { ...state, connection: action.status };

    case 'rooms/loaded':
      return { ...state, rooms: sortRooms(action.rooms) };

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
      return { ...state, messages, rooms: sortRooms(rooms) };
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
        rooms: (state.rooms ?? []).map((room) => (room.id === action.room_id ? { ...room, unread_count: 0 } : room)),
      };

    default:
      return state;
  }
}
