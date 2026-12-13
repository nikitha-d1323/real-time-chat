// Who is online right now. A person can have several tabs open, so we count sockets per user.
const sockets = new Map(); // userId -> Set of socket ids

// Returns true when this is the user's first open connection (they just came online)
function connect(userId, socketId) {
  const set = sockets.get(userId) ?? new Set();
  const first = set.size === 0;
  set.add(socketId);
  sockets.set(userId, set);
  return first;
}

// Returns true when the user has no connections left (they just went offline)
function disconnect(userId, socketId) {
  const set = sockets.get(userId);
  if (!set) return false;
  set.delete(socketId);
  if (set.size > 0) return false;
  sockets.delete(userId);
  return true;
}

const isOnline = (userId) => sockets.has(userId);

module.exports = { connect, disconnect, isOnline };
