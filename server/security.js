'use strict';
/**
 * Shared security helpers: session secret, rate limiting, security headers,
 * CORS policy, file-type sniffing and small input-cleaning utilities.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

/**
 * Session signing secret. Uses ADMIN_SESSION_SECRET when set (recommended in production);
 * otherwise a random 64-byte secret is generated once and kept in data/.session-secret,
 * which is never served (the /data path is blocked) and is gitignored.
 */
function loadSessionSecret(dataDir) {
  const fromEnv = String(process.env.ADMIN_SESSION_SECRET || '').trim();
  if (fromEnv.length >= 32) return fromEnv;
  const file = path.join(dataDir, '.session-secret');
  try {
    const existing = fs.readFileSync(file, 'utf8').trim();
    if (existing.length >= 64) return existing;
  } catch {
    /* not created yet */
  }
  const fresh = crypto.randomBytes(64).toString('hex');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(file, fresh, { mode: 0o600 });
  return fresh;
}

/** Fixed-window in-memory rate limiter keyed by IP (plus an optional extra key). */
function createRateLimiter({ windowMs, max, message, keyFn }) {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
  }, Math.min(windowMs, 60 * 1000)).unref();

  function key(req) {
    const ip = req.ip || (req.socket && req.socket.remoteAddress) || 'unknown';
    return keyFn ? `${ip}|${keyFn(req)}` : ip;
  }
  const middleware = (req, res, next) => {
    const k = key(req);
    const now = Date.now();
    let entry = hits.get(k);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(k, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      const retry = Math.ceil((entry.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(retry));
      return res.status(429).json({
        success: false,
        code: 'TOO_MANY_REQUESTS',
        message: message || `Too many attempts. Please wait ${Math.ceil(retry / 60)} minute(s) and try again.`,
      });
    }
    next();
  };
  middleware.reset = (req) => hits.delete(key(req));
  return middleware;
}

/** Baseline browser security headers for every response. */
function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  if (req.path.startsWith('/api/admin')) res.setHeader('Cache-Control', 'no-store');
  next();
}

/**
 * CORS: same-origin requests always work. Other origins are allowed only if listed in
 * CORS_ORIGINS (comma separated), or are localhost during development.
 */
function corsOptions() {
  const allowed = String(process.env.CORS_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const isProd = String(process.env.NODE_ENV || '').toLowerCase() === 'production';
  return {
    credentials: true,
    origin(origin, cb) {
      if (!origin) return cb(null, true); // same-origin / server-to-server
      if (allowed.includes(origin)) return cb(null, true);
      if (!isProd && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return cb(null, true);
      return cb(null, false);
    },
  };
}

/** Detect real file type from the first bytes. Returns { ext, mime } or null. */
function sniffFile(buf) {
  if (!buf || buf.length < 4) return null;
  const b = buf;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg', kind: 'image' };
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: 'png', mime: 'image/png', kind: 'image' };
  if (b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP')
    return { ext: 'webp', mime: 'image/webp', kind: 'image' };
  if (b.toString('ascii', 0, 5) === '%PDF-') return { ext: 'pdf', mime: 'application/pdf', kind: 'pdf' };
  if (b.length >= 12 && b.toString('ascii', 4, 8) === 'ftyp') return { ext: 'mp4', mime: 'video/mp4', kind: 'video' };
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { ext: 'webm', mime: 'video/webm', kind: 'video' };
  return null;
}

/** Read only the first bytes of a file on disk and sniff it. */
function sniffFileOnDisk(filePath) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(16);
    const n = fs.readSync(fd, buf, 0, 16, 0);
    return sniffFile(buf.subarray(0, n));
  } finally {
    fs.closeSync(fd);
  }
}

/** Decode a data: URL into a buffer (null when malformed). */
function decodeDataUrl(raw) {
  if (typeof raw !== 'string') return null;
  const m = raw.match(/^data:([\w.+/-]+)?(;[\w=-]+)*;base64,([A-Za-z0-9+/=\s]+)$/);
  if (!m) return null;
  try {
    return Buffer.from(m[3], 'base64');
  } catch {
    return null;
  }
}

/** Trim + length-cap a value to a plain string. */
function str(v, max = 200) {
  if (v === undefined || v === null) return '';
  return String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
}

/** Digits only, last N. */
function digits(v, keep = 10) {
  return String(v || '').replace(/\D/g, '').slice(-keep);
}

function isEmail(v) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || ''));
}

/** Allow only same-site paths or https URLs for anything rendered as a link/image. */
function safeUrl(v) {
  const s = str(v, 500);
  if (!s) return '';
  if (s.startsWith('/') && !s.startsWith('//')) return s;
  if (/^https:\/\//i.test(s)) return s;
  return '';
}

module.exports = {
  loadSessionSecret,
  createRateLimiter,
  securityHeaders,
  corsOptions,
  sniffFile,
  sniffFileOnDisk,
  decodeDataUrl,
  str,
  digits,
  isEmail,
  safeUrl,
};
