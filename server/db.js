const Database = require('better-sqlite3');

const db = new Database(process.env.DATABASE_FILE || './chat.db');
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    last_seen TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  -- Public rooms have a name. Direct messages (dm) have no name and a unique dm_key like "3:7".
  CREATE TABLE IF NOT EXISTS rooms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE COLLATE NOCASE,
    type TEXT NOT NULL CHECK (type IN ('public', 'dm')),
    dm_key TEXT UNIQUE,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS room_members (
    room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    last_read_message_id INTEGER NOT NULL DEFAULT 0,
    joined_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (room_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    deleted INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_messages_room ON messages (room_id, id);
`);

// Every new user lands in #general, and #random is there from the start.
const DEFAULT_ROOM = 'general';
for (const name of [DEFAULT_ROOM, 'random']) {
  db.prepare("INSERT OR IGNORE INTO rooms (name, type) VALUES (?, 'public')").run(name);
}

module.exports = db;
module.exports.DEFAULT_ROOM = DEFAULT_ROOM;
