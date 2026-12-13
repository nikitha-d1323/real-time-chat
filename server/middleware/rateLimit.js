// Small in-memory rate limiter (no extra packages).
// Counts requests per IP address inside a time window and answers 429 once the limit is passed.
function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 30, message = 'Too many attempts.' } = {}) {
  const hits = new Map(); // ip -> { count, resetAt }

  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) if (entry.resetAt <= now) hits.delete(key);
  }, windowMs);
  cleanup.unref();

  return function rateLimiter(req, res, next) {
    const key = req.ip;
    const now = Date.now();
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;

    if (entry.count > max) {
      const seconds = Math.ceil((entry.resetAt - now) / 1000);
      res.set('Retry-After', String(seconds));
      return res.status(429).json({
        error: `${message} Please try again in ${Math.ceil(seconds / 60)} minute(s).`,
      });
    }
    next();
  };
}

// Login and registration: 30 attempts per 15 minutes per IP address (off while tests run).
const authLimiter =
  process.env.NODE_ENV === 'test'
    ? (req, res, next) => next()
    : createRateLimiter({ max: Number(process.env.AUTH_RATE_LIMIT) || 30, message: 'Too many login attempts.' });

module.exports = { createRateLimiter, authLimiter };
