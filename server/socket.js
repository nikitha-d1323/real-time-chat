const db = require('./db');
const chat = require('./services/chat');
const presence = require('./presence');
const rt = require('./realtime');
const { userFromToken } = require('./middleware/auth');

const { ChatError } = chat;

// Runs a handler and always answers the client's callback, even when something fails
function handle(socket, fn) {
  return (payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    try {
      reply({ ok: true, ...(fn(payload || {}) ?? {}) });
    } catch (err) {
      if (!(err instanceof ChatError)) console.error(err);
      reply({ ok: false, error: err instanceof ChatError ? err.message : 'Something went wrong' });
    }
  };
}

function registerSockets(io) {
  // Only logged-in people may connect: the browser sends its token when it connects
  io.use((socket, next) => {
    const user = userFromToken(socket.handshake.auth?.token);
    if (!user) return next(new Error('Authentication required'));
    socket.user = user;
    next();
  });

  io.on('connection', (socket) => {
    const user = socket.user;

    // One group for all of this person's tabs, plus one for every room they are in
    socket.join(`user:${user.id}`);
    for (const roomId of chat.roomIdsForUser(user.id)) socket.join(`room:${roomId}`);

    if (presence.connect(user.id, socket.id)) io.emit('presence', { user_id: user.id, online: true });

    // Send a message: socket.emit('message:send', { room_id, content }, (res) => ...)
    socket.on('message:send', handle(socket, ({ room_id, content }) => {
      const message = chat.createMessage(user, room_id, content);
      rt.emitMessage(io, message);
      return { message };
      
    }));

    // "Alice is typing..." goes to everyone else in the room
    for (const [event, typing] of [['typing:start', true], ['typing:stop', false]]) {
      socket.on(event, handle(socket, ({ room_id }) => {
        chat.requireMemberRoom(user.id, room_id);
        socket.to(`room:${room_id}`).emit('typing', { room_id: Number(room_id), user_id: user.id, username: user.username, typing });
      }));
    }

    // Mark a room as read (message_id is optional: leaving it out means "everything")
    socket.on('room:read', handle(socket, ({ room_id, message_id }) => {
      const result = chat.markRead(user.id, room_id, message_id);
      rt.emitRead(io, user.id, result);
      return result;
    }));

    socket.on('disconnect', () => {
      if (!presence.disconnect(user.id, socket.id)) return;
      db.prepare('UPDATE users SET last_seen = CURRENT_TIMESTAMP WHERE id = ?').run(user.id);
      const { last_seen } = db.prepare('SELECT last_seen FROM users WHERE id = ?').get(user.id);
      io.emit('presence', { user_id: user.id, online: false, last_seen: chat.toIso(last_seen) });
    });
  });
}

module.exports = { registerSockets };
