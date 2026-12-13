import { createContext, useCallback, useContext, useEffect, useReducer, useRef } from 'react';
import { io } from 'socket.io-client';
import { api } from '../api';
import { useAuth } from '../auth/AuthContext';
import { chatReducer, initialState } from './chatReducer';

const ChatContext = createContext(null);
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || undefined; // undefined = same address as the page

export function ChatProvider({ children }) {
  const { token, user, logout } = useAuth();
  const [state, dispatch] = useReducer(chatReducer, initialState);

  // The socket handlers are created once, so they read the latest values through refs
  const socketRef = useRef(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const activeRef = useRef(null); // the room currently on screen

  const loadRooms = useCallback(async () => {
    try {
      dispatch({ type: 'rooms/loaded', rooms: await api.getRooms() });
    } catch {
      // the connection banner already tells the user something is wrong
    }
  }, []);

  const loadMessages = useCallback(async (roomId) => {
    const { messages, has_more } = await api.getMessages(roomId);
    dispatch({ type: 'messages/loaded', roomId, messages, hasMore: has_more });
  }, []);

  // Tells the server (and our other tabs) that we have seen everything in this room
  const markRead = useCallback((roomId, messageId) => {
    dispatch({ type: 'room/read', room_id: roomId });
    socketRef.current?.emit('room:read', { room_id: roomId, message_id: messageId });
  }, []);

  useEffect(() => { loadRooms(); }, [loadRooms]);

  // ---- the live connection ----
  useEffect(() => {
    if (!token) return undefined;
    const socket = io(SOCKET_URL, { auth: { token }, transports: ['websocket'] });
    socketRef.current = socket;
    let connectedBefore = false;

    socket.on('connect', () => {
      dispatch({ type: 'connection', status: 'connected' });
      // After a drop, catch up on anything we missed while offline
      if (connectedBefore) {
        const active = activeRef.current;
        Promise.all([loadRooms(), active ? loadMessages(active).catch(() => {}) : null]).then(() => {
          // The open room was on screen the whole time, so what we just caught up on counts as read
          if (activeRef.current && document.visibilityState === 'visible') markRead(activeRef.current);
        });
      }
      connectedBefore = true;
    });
    socket.on('disconnect', () => dispatch({ type: 'connection', status: 'disconnected' }));
    socket.on('connect_error', (err) => {
      if (err.message === 'Authentication required') logout();
      else dispatch({ type: 'connection', status: 'disconnected' });
    });

    socket.on('message:new', ({ message }) => {
      const known = stateRef.current.rooms?.some((r) => r.id === message.room_id);
      const isActive = activeRef.current === message.room_id && document.visibilityState === 'visible';
      dispatch({ type: 'message/added', message, meId: user.id, isActive });
      if (!known) loadRooms();
      else if (isActive && message.user_id !== user.id) {
        socket.emit('room:read', { room_id: message.room_id, message_id: message.id });
      }
    });
    socket.on('message:deleted', (data) => dispatch({ type: 'message/deleted', ...data }));
    socket.on('room:new', ({ room }) => dispatch({ type: 'room/upsert', room }));
    socket.on('room:read', ({ room_id }) => dispatch({ type: 'room/read', room_id }));

    // Coming back to this tab counts as reading the open room
    const onVisible = () => {
      if (document.visibilityState === 'visible' && activeRef.current) markRead(activeRef.current);
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token, user.id, logout, loadRooms, loadMessages, markRead]);

  // ---- actions used by the screens ----
  const openRoom = useCallback(async (roomId) => {
    activeRef.current = roomId;
    if (!stateRef.current.messages[roomId]?.loaded) await loadMessages(roomId);
    if (activeRef.current === roomId && document.visibilityState === 'visible') markRead(roomId);
  }, [loadMessages, markRead]);

  const closeRoom = useCallback((roomId) => {
    if (activeRef.current === roomId) activeRef.current = null;
  }, []);

  const sendMessage = useCallback((roomId, content) => new Promise((resolve, reject) => {
    const socket = socketRef.current;
    if (!socket?.connected) return reject(new Error("You're offline. Reconnecting..."));
    socket.timeout(8000).emit('message:send', { room_id: roomId, content }, (err, res) => {
      if (err) return reject(new Error('The server did not answer. Please try again.'));
      if (!res.ok) return reject(new Error(res.error));
      resolve(res.message);
    });
  }), []);

  const deleteMessage = useCallback(async (message) => {
    await api.deleteMessage(message.id);
    dispatch({ type: 'message/deleted', room_id: message.room_id, message_id: message.id });
  }, []);

  const createRoom = useCallback(async (name) => {
    const room = await api.createRoom(name);
    dispatch({ type: 'room/upsert', room });
    return room;
  }, []);

  const joinRoom = useCallback(async (roomId) => {
    const room = await api.joinRoom(roomId);
    dispatch({ type: 'room/upsert', room });
    return room;
  }, []);

  const leaveRoom = useCallback(async (roomId) => {
    await api.leaveRoom(roomId);
    dispatch({ type: 'room/removed', roomId });
  }, []);

  const value = {
    rooms: state.rooms,
    messages: state.messages,
    connection: state.connection,
    openRoom, closeRoom, sendMessage, deleteMessage, createRoom, joinRoom, leaveRoom, loadRooms,
  };
  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export const useChat = () => useContext(ChatContext);
