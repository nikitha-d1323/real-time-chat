// Small helpers for pushing events to connected browsers.
// Every socket joins "user:<id>" (all of that person's tabs) and "room:<id>" for each room they are in.
const emitMessage = (io, message) => io.to(`room:${message.room_id}`).emit('message:new', { message });

const emitDeleted = (io, { room_id, message_id }) =>
  io.to(`room:${room_id}`).emit('message:deleted', { room_id, message_id });

// Tells all of one person's tabs that a room was read, so unread badges stay in sync
const emitRead = (io, userId, data) => io.to(`user:${userId}`).emit('room:read', data);

// Make every open tab of a user start (or stop) receiving a room's events
const subscribe = (io, userId, roomId) => io.in(`user:${userId}`).socketsJoin(`room:${roomId}`);
const unsubscribe = (io, userId, roomId) => io.in(`user:${userId}`).socketsLeave(`room:${roomId}`);

module.exports = { emitMessage, emitDeleted, emitRead, subscribe, unsubscribe };
