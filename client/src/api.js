const BASE = import.meta.env.VITE_API_URL || '/api';
const TOKEN_KEY = 'chat_token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) =>
  token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY);

// Called when the server says our token is no longer valid
let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

async function request(path, options = {}) {
  const token = getToken();
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  if (res.status === 204) return null;

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized();
    throw new Error(data.errors?.join(', ') || data.error || 'Request failed');
  }
  return data;
}

const send = (method, body) => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });

export const api = {
  // auth
  login: (body) => request('/auth/login', send('POST', body)),
  register: (body) => request('/auth/register', send('POST', body)),
  me: () => request('/auth/me'),

  // rooms
  getRooms: () => request('/rooms'),
  browseRooms: () => request('/rooms/browse'),
  createRoom: (name) => request('/rooms', send('POST', { name })),
  joinRoom: (id) => request(`/rooms/${id}/join`, send('POST')),
  leaveRoom: (id) => request(`/rooms/${id}/leave`, send('POST')),
  getMembers: (id) => request(`/rooms/${id}/members`),

  // messages
  getMessages: (roomId, before) =>
    request(`/rooms/${roomId}/messages${before ? `?before=${before}` : ''}`),
  deleteMessage: (id) => request(`/messages/${id}`, send('DELETE')),

  // people and private messages
  getUsers: () => request('/users'),
  startDm: (userId) => request('/dm', send('POST', { user_id: userId })),
};
