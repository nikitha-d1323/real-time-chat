const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { signToken, authenticate } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');
const { ChatError } = require('../services/chat');

const router = express.Router();
const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;

router.post('/register', authLimiter, async (req, res, next) => {
  try {
    const body = req.body || {};
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    const errors = [];
    if (!USERNAME_RE.test(username)) errors.push('username must be 3 to 20 letters, numbers or underscores');
    if (password.length < 6) errors.push('password must be at least 6 characters');
    if (errors.length) return res.status(400).json({ errors });

    if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(username)) {
      throw new ChatError(409, 'That username is already taken');
    }

    const hash = await bcrypt.hash(password, 10);
    const userId = Number(
      db.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(username, hash).lastInsertRowid
    );
    // New users start in #general
    const general = db.prepare('SELECT id FROM rooms WHERE name = ?').get(db.DEFAULT_ROOM);
    db.prepare('INSERT OR IGNORE INTO room_members (room_id, user_id) VALUES (?, ?)').run(general.id, userId);

    const user = { id: userId, username };
    res.status(201).json({ token: signToken(user), user });
  } catch (err) {
    next(err);
  }
});

router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const body = req.body || {};
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    const row = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    const valid = row && (await bcrypt.compare(password, row.password_hash));
    if (!valid) return res.status(401).json({ error: 'Invalid username or password' });

    const user = { id: row.id, username: row.username };
    res.json({ token: signToken(user), user });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, (req, res) => res.json(req.user));

module.exports = router;
