// All the chat rules live here, so the REST API and the sockets behave exactly the same.
const db = require('../db');
const presence = require('../presence');
const { allowMessage } = require('./flood');

class ChatError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const MAX_MESSAGE_LENGTH = 2000;
const toIso = (sqliteTime) => (sqliteTime ? `${sqliteTime.replace(' ', 'T')}Z` : null);

// ---------- messages ----------
const MESSAGE_SELECT = `
  SELECT m.id, m.room_id, m.user_id, u.username, m.content, m.deleted, m.created_at
  FROM messages m JOIN users u ON u.id = m.user_id
`;

const toMessage = (row) => ({
  id: row.id,
  room_id: row.room_id,
  user_id: row.user_id,
  username: row.username,
  content: row.deleted ? '' : row.content,
  deleted: Boolean(row.deleted),
  created_at: toIso(row.created_at),
});

const getMessage = (id) => {
  const row = db.prepare(`${MESSAGE_SELECT} WHERE m.id = ?`).get(id);
  return row ? toMessage(row) : null;
};

function validateContent(content) {
  const text = typeof content === 'string' ? content.trim() : '';
  if (!text) throw new ChatError(400, 'Message cannot be empty');
  if (text.length > MAX_MESSAGE_LENGTH) {
    throw new ChatError(400, `Message must be ${MAX_MESSAGE_LENGTH} characters or less`);
  }
  return text;
}

// ---------- rooms and membership ----------
const getRoom = (id) => db.prepare('SELECT * FROM rooms WHERE id = ?').get(id);

const isMember = (userId, roomId) =>
  Boolean(db.prepare('SELECT 1 FROM room_members WHERE room_id = ? AND user_id = ?').get(roomId, userId));

// The room, but only if this user is in it. Anyone else gets "not found" (rooms stay private).
function requireMemberRoom(userId, roomId) {
  const room = getRoom(roomId);
  if (!room || !isMember(userId, room.id)) throw new ChatError(404, 'Room not found');
  return room;
}

const latestMessageId = (roomId) =>
  db.prepare('SELECT COALESCE(MAX(id), 0) AS id FROM messages WHERE room_id = ?').get(roomId).id;

const roomIdsForUser = (userId) =>
  db.prepare('SELECT room_id FROM room_members WHERE user_id = ?').all(userId).map((r) => r.room_id);

const userView = (row) => ({
  id: row.id,
  username: row.username,
  online: presence.isOnline(row.id),
  last_seen: toIso(row.last_seen),
});

// Rooms a user belongs to, with unread counts, last message and (for DMs) the other person.
function queryRooms(userId, onlyRoomId = null) {
  const rows = db
    .prepare(`
      SELECT r.id, r.name, r.type, m.last_read_message_id,
        (SELECT COUNT(*) FROM messages x
          WHERE x.room_id = r.id AND x.id > m.last_read_message_id AND x.user_id != @me AND x.deleted = 0) AS unread_count,
        (SELECT MAX(id) FROM messages x WHERE x.room_id = r.id) AS last_message_id
      FROM rooms r
      JOIN room_members m ON m.room_id = r.id AND m.user_id = @me
      ${onlyRoomId ? 'WHERE r.id = @room' : ''}
    `)
    .all({ me: userId, ...(onlyRoomId ? { room: onlyRoomId } : {}) });

  const rooms = rows.map((r) => {
    let dmUser = null;
    if (r.type === 'dm') {
      const other = db
        .prepare(`
          SELECT u.id, u.username, u.last_seen FROM room_members m
          JOIN users u ON u.id = m.user_id WHERE m.room_id = ? AND m.user_id != ?
        `)
        .get(r.id, userId);
      dmUser = other ? userView(other) : null;
    }
    return {
      id: r.id,
      type: r.type,
      name: r.type === 'dm' ? dmUser?.username ?? 'Deleted user' : r.name,
      unread_count: r.unread_count,
      last_read_message_id: r.last_read_message_id,
      last_message: r.last_message_id ? getMessage(r.last_message_id) : null,
      dm_user: dmUser,
      _sort: r.last_message_id ?? 0,
    };
  });

  return rooms
    .sort((a, b) => b._sort - a._sort || String(a.name).localeCompare(String(b.name)))
    .map(({ _sort, ...room }) => room);
}

const roomsForUser = (userId) => queryRooms(userId);
const roomSummary = (userId, roomId) => queryRooms(userId, roomId)[0] ?? null;

function browseRooms(userId) {
  return db
    .prepare(`
      SELECT r.id, r.name,
        (SELECT COUNT(*) FROM room_members WHERE room_id = r.id) AS member_count,
        EXISTS (SELECT 1 FROM room_members WHERE room_id = r.id AND user_id = ?) AS joined
      FROM rooms r WHERE r.type = 'public' ORDER BY r.name
    `)
    .all(userId)
    .map((r) => ({ ...r, joined: Boolean(r.joined) }));
}

function createPublicRoom(userId, rawName) {
  const name = typeof rawName === 'string' ? rawName.trim().toLowerCase().replace(/\s+/g, '-') : '';
  if (!/^[a-z0-9][a-z0-9_-]{1,29}$/.test(name)) {
    throw new ChatError(400, 'Room names use 2 to 30 letters, numbers, dashes or underscores');
  }
  if (db.prepare('SELECT 1 FROM rooms WHERE name = ?').get(name)) {
    throw new ChatError(409, 'A room with that name already exists');
  }
  const roomId = db.transaction(() => {
    const id = Number(
      db.prepare("INSERT INTO rooms (name, type, created_by) VALUES (?, 'public', ?)").run(name, userId).lastInsertRowid
    );
    db.prepare('INSERT INTO room_members (room_id, user_id) VALUES (?, ?)').run(id, userId);
    return id;
  })();
  return roomSummary(userId, roomId);
}

function joinRoom(userId, roomId) {
  const room = getRoom(roomId);
  if (!room || room.type !== 'public') throw new ChatError(404, 'Room not found');
  // Start "caught up", so the room's old history does not show up as unread
  db.prepare('INSERT OR IGNORE INTO room_members (room_id, user_id, last_read_message_id) VALUES (?, ?, ?)')
    .run(room.id, userId, latestMessageId(room.id));
  return roomSummary(userId, room.id);
}

function leaveRoom(userId, roomId) {
  const room = getRoom(roomId);
  if (!room || room.type !== 'public' || !isMember(userId, room.id)) throw new ChatError(404, 'Room not found');
  db.prepare('DELETE FROM room_members WHERE room_id = ? AND user_id = ?').run(room.id, userId);
  return room;
}

// Finds the private conversation between two people, or creates it.
function getOrCreateDm(userId, otherId) {
  const other = Number(otherId);
  if (!Number.isInteger(other) || !db.prepare('SELECT 1 FROM users WHERE id = ?').get(other)) {
    throw new ChatError(404, 'User not found');
  }
  if (other === userId) throw new ChatError(400, 'You cannot message yourself');

  const key = `${Math.min(userId, other)}:${Math.max(userId, other)}`;
  const existing = db.prepare('SELECT id FROM rooms WHERE dm_key = ?').get(key);
  if (existing) return { room: roomSummary(userId, existing.id), created: false, otherId: other };

  const roomId = db.transaction(() => {
    const id = Number(
      db.prepare("INSERT INTO rooms (type, dm_key, created_by) VALUES ('dm', ?, ?)").run(key, userId).lastInsertRowid
    );
    const add = db.prepare('INSERT INTO room_members (room_id, user_id) VALUES (?, ?)');
    add.run(id, userId);
    add.run(id, other);
    return id;
  })();
  return { room: roomSummary(userId, roomId), created: true, otherId: other };
}

function membersOf(userId, roomId) {
  const room = requireMemberRoom(userId, roomId);
  return db
    .prepare(`
      SELECT u.id, u.username, u.last_seen FROM room_members m
      JOIN users u ON u.id = m.user_id WHERE m.room_id = ? ORDER BY u.username
    `)
    .all(room.id)
    .map(userView);
}

function listUsers() {
  return db.prepare('SELECT id, username, last_seen FROM users ORDER BY username').all().map(userView);
}

// ---------- sending, reading, deleting ----------
function createMessage(user, roomId, content) {
  const room = requireMemberRoom(user.id, roomId);
  const text = validateContent(content);
  if (!allowMessage(user.id)) throw new ChatError(429, 'You are sending messages too fast. Slow down a little.');

  const id = Number(
    db.prepare('INSERT INTO messages (room_id, user_id, content) VALUES (?, ?, ?)').run(room.id, user.id, text)
      .lastInsertRowid
  );
  // Your own message counts as read for you
  db.prepare('UPDATE room_members SET last_read_message_id = ? WHERE room_id = ? AND user_id = ?')
    .run(id, room.id, user.id);
  return getMessage(id);
}

// History in pages: newest first from the database, returned oldest first for display.
function listMessages(userId, roomId, { before, limit } = {}) {
  const room = requireMemberRoom(userId, roomId);
  const size = Math.min(Math.max(parseInt(limit, 10) || 30, 1), 100);
  const beforeId = before === undefined || before === '' ? null : Number(before);
  if (beforeId !== null && !Number.isInteger(beforeId)) throw new ChatError(400, 'before must be a message id');

  const rows = db
    .prepare(`${MESSAGE_SELECT} WHERE m.room_id = ? ${beforeId !== null ? 'AND m.id < ?' : ''} ORDER BY m.id DESC LIMIT ?`)
    .all(...[room.id, ...(beforeId !== null ? [beforeId] : []), size + 1]);

  return { messages: rows.slice(0, size).reverse().map(toMessage), has_more: rows.length > size };
}

function markRead(userId, roomId, messageId) {
  const room = requireMemberRoom(userId, roomId);
  const latest = latestMessageId(room.id);
  const wanted = messageId === undefined || messageId === null ? latest : Number(messageId);
  if (!Number.isInteger(wanted) || wanted < 0) throw new ChatError(400, 'message_id must be a number');

  db.prepare('UPDATE room_members SET last_read_message_id = MAX(last_read_message_id, ?) WHERE room_id = ? AND user_id = ?')
    .run(Math.min(wanted, latest), room.id, userId);
  const { last_read_message_id } = db
    .prepare('SELECT last_read_message_id FROM room_members WHERE room_id = ? AND user_id = ?')
    .get(room.id, userId);
  return { room_id: room.id, last_read_message_id };
}

// Deleting keeps the row (so history order and unread counts stay stable) but blanks the text
function deleteMessage(user, messageId) {
  const row = db.prepare('SELECT * FROM messages WHERE id = ?').get(messageId);
  if (!row || !isMember(user.id, row.room_id)) throw new ChatError(404, 'Message not found');
  if (row.user_id !== user.id) throw new ChatError(403, 'You can only delete your own messages');
  db.prepare("UPDATE messages SET deleted = 1, content = '' WHERE id = ?").run(row.id);
  return { room_id: row.room_id, message_id: row.id };
}

module.exports = {
  ChatError, toIso, getMessage, createMessage, listMessages, markRead, deleteMessage,
  roomsForUser, roomSummary, browseRooms, createPublicRoom, joinRoom, leaveRoom, getOrCreateDm,
  membersOf, listUsers, roomIdsForUser, isMember, requireMemberRoom,
};
