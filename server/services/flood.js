// Stops one person from flooding a room: by default 20 messages per 10 seconds.
// The limit is read on every call so tests can change it with MESSAGE_LIMIT.
const sent = new Map(); // userId -> timestamps of recent messages
const WINDOW_MS = 10_000;

// Returns true if the user may send another message right now
function allowMessage(userId) {
  const limit = Number(process.env.MESSAGE_LIMIT) || 20;
  const now = Date.now();
  const recent = (sent.get(userId) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= limit) {
    sent.set(userId, recent);
    return false;
  }
  recent.push(now);
  sent.set(userId, recent);
  return true;
}

module.exports = { allowMessage };
