const jwt = require('jsonwebtoken');
const db = require('../db');

function getSecret() {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not set. Add it to server/.env');
  return process.env.JWT_SECRET;
}

const signToken = (user) => jwt.sign({ id: user.id }, getSecret(), { expiresIn: '7d' });

// Turns a token into the user it belongs to (or null). Used by both the REST API and the sockets.
function userFromToken(token) {
  if (!token || typeof token !== 'string') return null;
  const secret = getSecret();
  try {
    const payload = jwt.verify(token, secret);
    return db.prepare('SELECT id, username FROM users WHERE id = ?').get(payload.id) ?? null;
  } catch {
    return null;
  }
}

function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const user = userFromToken(header.startsWith('Bearer ') ? header.slice(7) : null);
  if (!user) return res.status(401).json({ error: 'Authentication required' });
  req.user = user;
  next();
}

module.exports = { signToken, userFromToken, authenticate };
