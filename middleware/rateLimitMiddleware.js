function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim() !== '') {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 10, message } = {}) {
  const hits = new Map();

  return (req, res, next) => {
    const now = Date.now();
    const key = getClientIp(req);

    // Bersihkan entri lama saat map membesar (tanpa setInterval agar ramah serverless & test)
    if (hits.size > 500) {
      for (const [k, entry] of hits.entries()) {
        if (entry.resetAt <= now) hits.delete(k);
      }
    }

    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }

    entry.count += 1;

    if (entry.count > max) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        status: 'error',
        message: message || 'Terlalu banyak permintaan. Silakan coba lagi beberapa menit lagi.'
      });
    }

    return next();
  };
}

module.exports = { createRateLimiter };