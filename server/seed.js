// Fills the database with a demo team and realistic conversations (handy for trying the app and for screenshots).
// WARNING: this deletes ALL existing users, messages and extra rooms first.
// Run from the server folder:  node seed.js
require('dotenv').config({ quiet: true });

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to run: this script deletes every user, room and message.');
  process.exit(1);
}

const bcrypt = require('bcryptjs');
const db = require('./db');

const PASSWORD = 'password123';
const USERS = ['alice', 'bob', 'carol', 'dave'];

// Message times are "minutes ago", so the demo always looks fresh ("Yesterday", "Today")
const stamp = (minutesAgo) => new Date(Date.now() - minutesAgo * 60_000).toISOString().replace('T', ' ').slice(0, 19);

// [minutes ago, who, text]
const CHATS = {
  general: [
    [1560, 'alice', 'Welcome to the team chat, everyone! 👋'],
    [1555, 'bob', 'Thanks Alice! Excited to be here.'],
    [1550, 'carol', 'Hi all! Quick question: where do we keep the brand assets?'],
    [1548, 'alice', 'They are in the shared drive under Design > Brand. I will pin the link.'],
    [1540, 'dave', 'Morning! Standup is at 10, see you there.'],
    [240, 'bob', 'Pushed the new login page, ready for review.'],
    [235, 'bob', 'https://example.com/pull/42'],
    [220, 'alice', 'Looks great! Left two small comments.'],
    [180, 'carol', 'Can someone test the mobile layout? I only have my laptop here.'],
    [175, 'dave', 'On it, I will check on my phone after lunch.'],
    [60, 'dave', 'Mobile looks good. One button is a bit small on the settings page.'],
    [55, 'carol', 'Nice catch, I will fix that today.'],
    [20, 'alice', 'Great work, team. Demo is on Friday at 3 pm.'],
    [8, 'bob', 'Friday works for me!'],
  ],
  random: [
    [1400, 'carol', 'Anyone up for a coffee run?'],
    [1395, 'dave', 'Yes please, flat white for me ☕'],
    [200, 'bob', 'Found a great article on keyboard shortcuts: https://example.com/shortcuts'],
    [150, 'carol', 'Bookmarked, thanks Bob!'],
    [30, 'dave', 'Who is bringing snacks on Friday?'],
    [25, 'carol', 'I can bring fruit 🍎'],
  ],
  'design-team': [
    [300, 'carol', 'Sharing the first draft of the new icons.'],
    [290, 'bob', 'The rounded style is nice. Can we try a thicker outline?'],
    [280, 'carol', 'Sure, I will upload a second version.'],
    [100, 'alice', 'Both look good. Let us go with the thicker one.'],
    [95, 'carol', 'Perfect, exporting the final set now.'],
    [40, 'bob', 'The icons look sharp on dark backgrounds too.'],
  ],
  'project-alpha': [
    [500, 'alice', 'Kick-off notes are in the doc. Deadline is the end of the month.'],
    [480, 'dave', 'Thanks! I will start with the API sketch.'],
  ],
};

const MEMBERS = {
  general: USERS,
  random: ['alice', 'bob', 'carol', 'dave'],
  'design-team': ['alice', 'bob', 'carol'],
  'project-alpha': ['alice', 'dave'],
};

// Private conversations: [person, person, messages]
const DMS = [
  ['alice', 'bob', [
    [130, 'bob', 'Hey Alice, do you have 5 minutes to go over the review comments?'],
    [125, 'alice', 'Sure, give me a moment.'],
    [120, 'alice', 'Free now. Call?'],
    [118, 'bob', 'Yes, calling you.'],
    [90, 'bob', 'Thanks, that cleared it up!'],
  ]],
  ['alice', 'carol', [
    [70, 'carol', 'Do you want to pair on the icon export tomorrow?'],
    [15, 'carol', 'Also, I added you to the design-team doc.'],
  ]],
];

// How many of the newest messages alice has NOT read yet (gives the sidebar some unread badges)
const ALICE_UNREAD = { random: 2, 'design-team': 1, 'alice:carol': 2 };

db.transaction(() => {
  db.exec(`
    DELETE FROM messages;
    DELETE FROM room_members;
    DELETE FROM rooms WHERE name IS NULL OR name NOT IN ('general', 'random');
    DELETE FROM users;
    DELETE FROM sqlite_sequence WHERE name IN ('users', 'messages');
  `);

  const hash = bcrypt.hashSync(PASSWORD, 10);
  const ids = {};
  for (const name of USERS) {
    ids[name] = Number(db.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(name, hash).lastInsertRowid);
  }

  const addMessage = db.prepare('INSERT INTO messages (room_id, user_id, content, created_at) VALUES (?, ?, ?, ?)');
  const addMember = db.prepare('INSERT INTO room_members (room_id, user_id, last_read_message_id) VALUES (?, ?, 0)');
  const markRead = db.prepare('UPDATE room_members SET last_read_message_id = ? WHERE room_id = ? AND user_id = ?');

  // Create every room and its members first...
  const rooms = {}; // key -> { id, members }
  for (const [name, members] of Object.entries(MEMBERS)) {
    let room = db.prepare('SELECT id FROM rooms WHERE name = ?').get(name);
    if (!room) {
      room = { id: Number(db.prepare("INSERT INTO rooms (name, type, created_by) VALUES (?, 'public', ?)").run(name, ids.alice).lastInsertRowid) };
    }
    rooms[name] = { id: room.id, members };
  }
  for (const [a, b] of DMS) {
    const key = `${Math.min(ids[a], ids[b])}:${Math.max(ids[a], ids[b])}`;
    const id = Number(db.prepare("INSERT INTO rooms (type, dm_key, created_by) VALUES ('dm', ?, ?)").run(key, ids[a]).lastInsertRowid);
    rooms[`${a}:${b}`] = { id, members: [a, b] };
  }
  for (const { id, members } of Object.values(rooms)) members.forEach((name) => addMember.run(id, ids[name]));

  // ...then add ALL messages oldest first, so message numbers follow real time
  // (the room list is ordered by the newest message, so this keeps it realistic)
  const everything = [
    ...Object.entries(CHATS).flatMap(([key, list]) => list.map(([ago, who, text]) => ({ ago, key, who, text }))),
    ...DMS.flatMap(([a, b, list]) => list.map(([ago, who, text]) => ({ ago, key: `${a}:${b}`, who, text }))),
  ].sort((x, y) => y.ago - x.ago);

  const idsByRoom = {};
  for (const { ago, key, who, text } of everything) {
    const id = Number(addMessage.run(rooms[key].id, ids[who], text, stamp(ago)).lastInsertRowid);
    (idsByRoom[key] ??= []).push(id);
  }

  // Everyone has read everything, except the newest few messages in some of alice's rooms
  for (const [key, { id, members }] of Object.entries(rooms)) {
    for (const name of members) {
      const unread = name === 'alice' ? ALICE_UNREAD[key] ?? 0 : 0;
      markRead.run(idsByRoom[key][idsByRoom[key].length - 1 - unread] ?? 0, id, ids[name]);
    }
  }
})();

const count = (table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
console.log(`Demo data added: ${count('users')} users, ${count('rooms')} rooms, ${count('messages')} messages.\n`);
console.log(`Log in with any of these (password for all: ${PASSWORD}):`);
USERS.forEach((name) => console.log(`  ${name}`));
