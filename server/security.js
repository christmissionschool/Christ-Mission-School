'use strict';
/**
 * Shared security helpers: session secret, bounded rate limiting, security headers,
 * CORS policy, file-type magic-byte sniffing, strict HTML allowlist sanitization,
 * and URL/key validation utilities.
 */
const crypto = require('crypto');
const net = require('net');
const fs = require('fs');
const path = require('path');

/**
 * Session signing secret. Uses ADMIN_SESSION_SECRET when set (recommended in production);
 * otherwise a random 64-byte secret is generated once and kept in data/.session-secret,
 * which is never served publicly and is gitignored.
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

/**
 * The visitor's IP address.
 * Requests forwarded by Vercel (vercel.json rewrites of /api, /uploads, /admin) reach this server from
 * Vercel's machines, so req.ip would be Vercel's address and every visitor would share one rate-limit bucket.
 * Vercel replaces X-Forwarded-For with the real visitor IP and, through a vercel.json transform, adds the
 * secret header x-cms-origin-secret. That header is trusted only when it matches RENDER_ORIGIN_SECRET;
 * anyone calling the Render address directly cannot fake it, so for them req.ip is used as before.
 */
const ORIGIN_SECRET_HEADER = 'x-cms-origin-secret';
const ORIGIN_SECRET = String(process.env.RENDER_ORIGIN_SECRET || '').trim();
const ORIGIN_SECRET_DIGEST =
  ORIGIN_SECRET.length >= 32 ? crypto.createHash('sha256').update(ORIGIN_SECRET).digest() : null;

function isFromVercel(req) {
  if (!ORIGIN_SECRET_DIGEST) return false;
  const sent = req.headers && req.headers[ORIGIN_SECRET_HEADER];
  if (typeof sent !== 'string' || !sent) return false;
  const sentDigest = crypto.createHash('sha256').update(sent).digest();
  return crypto.timingSafeEqual(sentDigest, ORIGIN_SECRET_DIGEST);
}

function firstIp(value) {
  const first = String(value || '').split(',')[0].trim();
  return net.isIP(first) ? first : '';
}

function clientIp(req) {
  if (isFromVercel(req)) {
    const h = req.headers;
    const ip = firstIp(h['x-vercel-forwarded-for']) || firstIp(h['x-real-ip']) || firstIp(h['x-forwarded-for']);
    if (ip) return ip;
  }
  return String(req.ip || (req.socket && req.socket.remoteAddress) || 'unknown').slice(0, 64);
}

/** Fixed-window in-memory rate limiter keyed by IP (plus an optional extra key) with a hard Map size cap. */
function createRateLimiter({ windowMs, max, message, keyFn, maxEntries = 20000 }) {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
  }, Math.min(windowMs, 60 * 1000)).unref();

  function key(req) {
    const ip = clientIp(req);
    if (!keyFn) return ip;
    const extra = String(keyFn(req) || '').slice(0, 120);
    return `${ip}|${extra}`;
  }

  const middleware = (req, res, next) => {
    const k = key(req);
    const now = Date.now();
    let entry = hits.get(k);
    if (!entry || entry.resetAt <= now) {
      if (hits.size >= maxEntries) {
        // Evict oldest entry to prevent unbounded RAM growth under unique-key floods
        const oldestKey = hits.keys().next().value;
        if (oldestKey !== undefined) hits.delete(oldestKey);
      }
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
  // Razorpay Checkout opens bank / UPI steps in a popup and must be able to report back to the payment page
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader(
    'Content-Security-Policy',
    "frame-ancestors 'self'; object-src 'none'; base-uri 'self'"
  );
  const isProd = String(process.env.NODE_ENV || '').toLowerCase() === 'production';
  if (req.secure || isProd) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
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

/** Detect real file type from the first bytes. Returns { ext, mime, kind } or null. */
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

/** Detect real resume document types (PDF, legacy Word .doc OLE2, modern Word .docx OOXML). */
function sniffDocument(buf) {
  if (!buf || buf.length < 8) return null;
  if (buf.toString('ascii', 0, 5) === '%PDF-') {
    return { ext: '.pdf', mime: 'application/pdf' };
  }
  // Legacy MS Word OLE2 compound document: D0 CF 11 E0 A1 B1 1A E1
  if (
    buf[0] === 0xd0 &&
    buf[1] === 0xcf &&
    buf[2] === 0x11 &&
    buf[3] === 0xe0 &&
    buf[4] === 0xa1 &&
    buf[5] === 0xb1 &&
    buf[6] === 0x1a &&
    buf[7] === 0xe1
  ) {
    return { ext: '.doc', mime: 'application/msword' };
  }
  // OOXML .docx (PKZIP header + OOXML markers in archive entries)
  if (buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05) && (buf[3] === 0x04 || buf[3] === 0x06)) {
    const head = buf.subarray(0, Math.min(buf.length, 4096)).toString('latin1');
    if (head.includes('[Content_Types].xml') || head.includes('word/')) {
      return {
        ext: '.docx',
        mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      };
    }
  }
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
  if (v === undefined || v === null || typeof v === 'object') return '';
  return String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
}

/** Digits only, last N. */
function digits(v, keep = 10) {
  return String(v || '').replace(/\D/g, '').slice(-keep);
}

function isEmail(v) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || ''));
}

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
function isSafeKey(k) {
  return typeof k === 'string' && k.length > 0 && !UNSAFE_KEYS.has(k);
}

/** Allow only same-site paths or https URLs (plus optional mailto:/tel:/http:) for links/images. */
function safeUrl(v, { allowHttp = false, allowMailtoTel = false } = {}) {
  const s = str(v, 600);
  if (!s || /[\s"'<>`]/.test(s)) return '';
  if (s.startsWith('/') && !s.startsWith('//') && !s.includes('..')) return s;
  if (allowMailtoTel && /^(mailto:[^\s]+|tel:[+\d().\-\s]+)$/i.test(s)) return s;
  try {
    const u = new URL(s);
    if (u.protocol === 'https:') return u.toString();
    if (allowHttp && u.protocol === 'http:') return u.toString();
  } catch {
    return '';
  }
  return '';
}

/** Strict allowlist for video embeds (YouTube & Vimeo only). */
function safeEmbedUrl(v) {
  const s = str(v, 600);
  if (!s) return '';
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:') return '';
    const host = u.hostname.toLowerCase();
    // YouTube embed or watch/short links
    if (host === 'www.youtube.com' || host === 'youtube.com' || host === 'www.youtube-nocookie.com') {
      if (u.pathname.startsWith('/embed/')) {
        const vid = u.pathname.slice('/embed/'.length).split('/')[0];
        if (/^[A-Za-z0-9_-]{6,20}$/.test(vid)) return `https://www.youtube-nocookie.com/embed/${vid}`;
      }
      const watchId = u.searchParams.get('v');
      if (watchId && /^[A-Za-z0-9_-]{6,20}$/.test(watchId)) {
        return `https://www.youtube-nocookie.com/embed/${watchId}`;
      }
    }
    if (host === 'youtu.be') {
      const vid = u.pathname.replace(/^\/+/, '').split('/')[0];
      if (/^[A-Za-z0-9_-]{6,20}$/.test(vid)) return `https://www.youtube-nocookie.com/embed/${vid}`;
    }
    // Vimeo embed or video link
    if (host === 'player.vimeo.com' && /^\/video\/\d+/.test(u.pathname)) {
      const id = u.pathname.match(/^\/video\/(\d+)/)[1];
      return `https://player.vimeo.com/video/${id}`;
    }
    if ((host === 'vimeo.com' || host === 'www.vimeo.com') && /^\/\d+/.test(u.pathname)) {
      const id = u.pathname.match(/^\/(\d+)/)[1];
      return `https://player.vimeo.com/video/${id}`;
    }
  } catch {
    return '';
  }
  return '';
}

function escapeHtmlAttr(v) {
  return String(v || '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

const ALLOWED_HTML_TAGS = new Set([
  'p', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'u', 's',
  'blockquote', 'pre', 'code', 'a', 'img', 'figure', 'figcaption',
  'div', 'span', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'iframe',
]);
const VOID_HTML_TAGS = new Set(['br', 'hr', 'img']);

/**
 * Strict server-side allowlist HTML sanitizer for News articles.
 * Removes scripts, styles, SVGs, event handlers, javascript: URLs, and unsafe iframes.
 */
function sanitizeHtml(raw, maxLen = 100000) {
  if (typeof raw !== 'string') return '';
  let html = raw.slice(0, maxLen);
  // Strip HTML comments and dangerous container tags together with their contents
  html = html.replace(/<!--[\s\S]*?-->/g, '');
  html = html.replace(
    /<(script|style|svg|math|object|embed|applet|form|input|button|textarea|select|option|meta|link|base|noscript|template)\b[^>]*>[\s\S]*?<\/\1>/gi,
    ''
  );
  html = html.replace(
    /<\/?(script|style|svg|math|object|embed|applet|form|input|button|textarea|select|option|meta|link|base|noscript|template)\b[^>]*\/?>/gi,
    ''
  );

  // Filter every remaining HTML tag against strict allowlist and safe attribute rules
  html = html.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)([^>]*)>/g, (_match, slash, rawTag, rawAttrs) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_HTML_TAGS.has(tag)) return '';
    if (slash) {
      return VOID_HTML_TAGS.has(tag) ? '' : `</${tag}>`;
    }

    // Parse attributes safely (double-quoted, single-quoted, or unquoted)
    const attrs = Object.create(null);
    const attrRe = /([a-zA-Z0-9:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    let m;
    while ((m = attrRe.exec(rawAttrs || '')) !== null) {
      const k = m[1].toLowerCase();
      if (k.startsWith('on') || k === 'style' || k === 'srcdoc' || k === 'formaction') continue;
      const val = m[2] !== undefined ? m[2] : m[3] !== undefined ? m[3] : m[4] !== undefined ? m[4] : '';
      attrs[k] = val;
    }

    const out = [];
    if (tag === 'a') {
      const href = safeUrl(attrs.href || '', { allowHttp: true, allowMailtoTel: true });
      if (href) {
        out.push(`href="${escapeHtmlAttr(href)}"`);
        if (/^https?:/i.test(href) || attrs.target === '_blank') {
          out.push('target="_blank"', 'rel="noopener noreferrer"');
        }
      }
      if (attrs.title) out.push(`title="${escapeHtmlAttr(str(attrs.title, 120))}"`);
    } else if (tag === 'img') {
      const src = safeUrl(attrs.src || '');
      if (!src) return '';
      out.push(`src="${escapeHtmlAttr(src)}"`);
      out.push(`alt="${escapeHtmlAttr(str(attrs.alt || '', 200))}"`);
      out.push('loading="lazy"');
    } else if (tag === 'iframe') {
      const src = safeEmbedUrl(attrs.src || '');
      if (!src) return '';
      out.push(
        `src="${escapeHtmlAttr(src)}"`,
        `title="${escapeHtmlAttr(str(attrs.title || 'Embedded video', 120))}"`,
        'allowfullscreen',
        'loading="lazy"',
        'referrerpolicy="strict-origin-when-cross-origin"'
      );
    } else if ((tag === 'td' || tag === 'th') && (attrs.colspan || attrs.rowspan)) {
      if (attrs.colspan && /^\d{1,2}$/.test(attrs.colspan)) out.push(`colspan="${attrs.colspan}"`);
      if (attrs.rowspan && /^\d{1,2}$/.test(attrs.rowspan)) out.push(`rowspan="${attrs.rowspan}"`);
    }

    const attrStr = out.length ? ` ${out.join(' ')}` : '';
    return VOID_HTML_TAGS.has(tag) ? `<${tag}${attrStr} />` : `<${tag}${attrStr}>`;
  });

  return html.trim();
}

module.exports = {
  loadSessionSecret,
  clientIp,
  createRateLimiter,
  securityHeaders,
  corsOptions,
  sniffFile,
  sniffDocument,
  sniffFileOnDisk,
  decodeDataUrl,
  str,
  digits,
  isEmail,
  isSafeKey,
  safeUrl,
  safeEmbedUrl,
  sanitizeHtml,
};
