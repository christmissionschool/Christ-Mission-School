require('dotenv').config({ quiet: true }); // before the modules below read process.env
const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const store = require('./server/store');
const { createVisualPages } = require('./server/visual-pages');
const { registerSiteEnquiries } = require('./server/site-enquiries');
const { createGatewayEngine } = require('./server/payment-gateway');
const security = require('./server/security');
const {
  PERMISSIONS,
  effectivePermissions,
  hasPermission,
  cleanPermissions,
  createAuditLog,
  createSettingsStore,
  cleanSettings,
  publicSettings,
  admissionsState,
  admissionsClosedReason,
  maintenanceGate,
  registerMaintenanceCheck,
} = require('./server/control-center');
const admissionsEngine = require('./server/admissions-engine');
const retention = require('./server/retention');
const { registerSmartAdminRoutes, createLedger } = require('./server/smart-admin');
const { registerContentRoutes, cleanNewsPayload } = require('./server/content-admin');
const images = require('./server/images');
const { getCloudSync } = require('./server/cloud-sync');
const { createBackupZip } = require('./server/backup');
const cloudSync = getCloudSync(); // copies saved data to Supabase when configured (see server/boot.js)
const { registerAdmissionEntryRoutes } = require('./server/admission-entry');


const app = express();
app.disable('x-powered-by');
const PORT = process.env.PORT || 3000;
// STORAGE_DIR: folder on a persistent disk for all saved data and uploads (default: beside the code)
const STORAGE_DIR = process.env.STORAGE_DIR || __dirname;
const DATA_DIR = path.join(STORAGE_DIR, 'data');
const gatewayEngine = createGatewayEngine(DATA_DIR);
const auditLog = createAuditLog(DATA_DIR);
const settingsStore = createSettingsStore(DATA_DIR);
const ledger = createLedger(store);
const DUMMY_PASSWORD_HASH = store.hashPassword('dummy-timing-shield-never-matches-0000');

/** Today's date (YYYY-MM-DD) in India, whatever time zone the server runs in. */
function todayIST() {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function getRequestOrigin(req) {
  const configured = String(process.env.BASE_URL || '').trim().replace(/\/+$/, '');
  if (configured) {
    try {
      const u = new URL(configured);
      if (u.protocol === 'https:' || u.protocol === 'http:') return u.origin;
    } catch {
      /* ignore invalid BASE_URL */
    }
  }
  const rawProto = (req.protocol || 'http').toString().split(',')[0].trim().toLowerCase();
  const proto = rawProto === 'https' ? 'https' : 'http';
  const rawHost = (req.get('host') || `localhost:${PORT}`).toString().split(',')[0].trim();
  const safeHost = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(rawHost) ? rawHost : `localhost:${PORT}`;
  return `${proto}://${safeHost}`;
}

// Random per-install secret (or ADMIN_SESSION_SECRET from the environment). It used to be derived from the
// default admin password, which let anyone who knew that password forge sign-in tokens.
const SESSION_SECRET = security.loadSessionSecret(DATA_DIR);

// Node 22 ends the process on an unhandled promise rejection. Log it instead: a restart would lose
// everything kept only on local disk (Render free plan). Request errors are handled by Express itself.
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason instanceof Error ? reason.stack || reason.message : reason);
});

// Ensure uploads directory exists
const UPLOADS_DIR = path.join(STORAGE_DIR, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Middleware: configurable trust proxy (default: 1 in production behind Render/reverse proxy, false locally)
const trustProxyEnv = String(process.env.TRUST_PROXY || '').trim().toLowerCase();
if (trustProxyEnv === 'false' || trustProxyEnv === '0') {
  app.set('trust proxy', false);
} else if (/^\d+$/.test(trustProxyEnv)) {
  app.set('trust proxy', Number(trustProxyEnv));
} else if (trustProxyEnv) {
  app.set('trust proxy', trustProxyEnv);
} else {
  app.set('trust proxy', String(process.env.NODE_ENV || '').toLowerCase() === 'production' ? 1 : false);
}
app.use(security.securityHeaders);
app.use(cors(security.corsOptions()));
app.use(cloudSync.middleware());

const webhookRawVerify = (req, _res, buf) => {
  if (req.originalUrl && req.originalUrl.toLowerCase().startsWith('/api/webhooks/') && !req.rawBody) {
    req.rawBody = buf.toString('utf8');
  }
};
const LARGE_UPLOAD_PATHS = new Set([
  '/api/public/admissions',
  '/api/admin/admissions/entry',
  '/api/public/careers',
]);
const jsonDefaultParser = express.json({ limit: '1mb', verify: webhookRawVerify });
const jsonLargeParser = express.json({ limit: '15mb', verify: webhookRawVerify });
app.use((req, res, next) =>
  LARGE_UPLOAD_PATHS.has(req.path) ? jsonLargeParser(req, res, next) : jsonDefaultParser(req, res, next)
);
// Admin data changes from many computers at once: never let a browser or proxy serve a stale API answer
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});
app.use(
  express.urlencoded({
    extended: true,
    limit: '1mb',
    verify: webhookRawVerify,
  })
);
// Express 5 leaves req.body undefined when a request has no body; normalise it so handlers never crash
app.use((req, _res, next) => {
  if (req.body === undefined) req.body = {};
  next();
});

const loginLimiter = security.createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many sign-in attempts. Please wait 15 minutes and try again.',
  keyFn: (req) => String((req.body && (req.body.username || req.body.email)) || '').trim().toLowerCase().slice(0, 120),
});
// Second, network-wide limit so one computer cannot try many different usernames
const loginIpLimiter = security.createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 40,
  message: 'Too many sign-in attempts from this network. Please wait 15 minutes and try again.',
});
const passwordChangeLimiter = security.createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many password change attempts. Please wait 15 minutes and try again.',
});
const paymentInitLimiter = security.createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 30,
  message: 'Too many payment attempts. Please wait a few minutes and try again.',
});
const publicSubmitLimiter = security.createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 20,
  message: 'Too many submissions from this network. Please try again in a few minutes.',
});
const statusLookupLimiter = security.createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 30,
  message: 'Too many status lookups. Please wait a few minutes and try again.',
});
const webhookLimiter = security.createRateLimiter({
  windowMs: 60 * 1000,
  max: 120,
  message: 'Too many webhook notifications received.',
});

// Defense-in-depth CSRF Origin/Referer check on state-changing Admin API routes
const EXTRA_ALLOWED_ORIGINS = new Set(
  String(process.env.CORS_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
);
app.use('/api/admin', (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  // Requests authenticated explicitly with an Authorization header are not vulnerable to cookie CSRF
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) return next();
  const originHeader = req.headers.origin;
  const refererHeader = req.headers.referer;
  const sourceOrigin = originHeader || (refererHeader ? (() => { try { return new URL(refererHeader).origin; } catch { return ''; } })() : '');
  if (!sourceOrigin) return next(); // non-browser / same-origin clients omitting Origin
  const isProd = String(process.env.NODE_ENV || '').toLowerCase() === 'production';
  const reqHost = String(req.get('host') || '').toLowerCase();
  try {
    const parsed = new URL(sourceOrigin);
    if (parsed.host.toLowerCase() === reqHost) return next();
    if (EXTRA_ALLOWED_ORIGINS.has(parsed.origin)) return next();
    if (!isProd && /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(parsed.host)) return next();
  } catch {
    /* invalid origin */
  }
  return res.status(403).json({
    success: false,
    code: 'CSRF_ORIGIN_MISMATCH',
    message: 'Cross-site request rejected.',
  });
});

/* ============================================================================
 * RBAC AUTHENTICATION HELPERS (Signed Token + Live User & Role Verification)
 * ========================================================================== */

function signToken(user) {
  const payload = Buffer.from(
    JSON.stringify({
      id: user.id,
      u: user.username,
      r: user.role,
      v: Number(user.sessionVersion || 0),
      jti: crypto.randomBytes(9).toString('base64url'),
      iat: Date.now(),
      exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

// Tokens signed out on one computer stay unusable until they would have expired anyway
const REVOKED_FILE = path.join(DATA_DIR, 'revoked-sessions.json');
let revokedTokens = new Map();
try {
  const saved = JSON.parse(fs.readFileSync(REVOKED_FILE, 'utf8'));
  if (saved && typeof saved === 'object') revokedTokens = new Map(Object.entries(saved));
} catch {
  revokedTokens = new Map();
}
function revokeToken(payload) {
  if (!payload || !payload.jti) return;
  const now = Date.now();
  for (const [k, exp] of revokedTokens) if (exp <= now) revokedTokens.delete(k);
  revokedTokens.set(payload.jti, payload.exp || now + 1000 * 60 * 60 * 24 * 7);
  try {
    const tmp = `${REVOKED_FILE}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(Object.fromEntries(revokedTokens)), 'utf8');
    fs.renameSync(tmp, REVOKED_FILE);
  } catch (err) {
    console.warn('Could not save signed-out session list:', err.message);
  }
}
function isRevoked(payload) {
  return Boolean(payload && payload.jti && revokedTokens.has(payload.jti));
}

function authCookie(req, token, maxAgeSeconds) {
  const isProd = String(process.env.NODE_ENV || '').toLowerCase() === 'production';
  const secure = req.secure || isProd ? '; Secure' : '';
  return `cms_admin_token=${token ? encodeURIComponent(token) : ''}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`;
}

function parseCookies(req) {
  const raw = req.headers.cookie || '';
  const map = Object.create(null);
  raw.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      if (!k || !security.isSafeKey(k)) return;
      const rawVal = part.slice(idx + 1).trim();
      try {
        map[k] = decodeURIComponent(rawVal);
      } catch {
        map[k] = rawVal;
      }
    }
  });
  return map;
}

function extractTokenCandidates(req) {
  const candidates = [];
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) candidates.push(authHeader.slice(7).trim());
  const cookies = parseCookies(req);
  if (cookies.cms_admin_token) candidates.push(cookies.cms_admin_token);
  return candidates;
}

/** Returns the signed-in, still-active account and the token payload that proved it, or null. */
function resolveSession(req) {
  const candidates = extractTokenCandidates(req);
  if (candidates.length === 0) return null;

  const users = store.getAdminUsers();
  for (const token of candidates) {
    const payload = verifyToken(token);
    if (!payload || !payload.id || isRevoked(payload)) continue;
    // Match on the account id only: a deleted account's token must never unlock a new account with the same username
    const found = users.find((u) => u.id === payload.id);
    if (!found || found.status !== 'Active') continue;
    // A password change signs the account out on every other computer
    if (Number(payload.v || 0) !== Number(found.sessionVersion || 0)) continue;
    return { user: found, payload };
  }
  return null;
}

function resolveLiveUserFromReq(req) {
  const session = resolveSession(req);
  return session ? session.user : null;
}

function requireAdmin(req, res, next) {
  const user = resolveLiveUserFromReq(req);
  if (!user) {
    return res.status(401).json({
      success: false,
      code: 'UNAUTHORIZED',
      message: 'Unauthorized or account suspended. Please sign in.',
    });
  }
  req.adminAccount = user;
  req.adminUser = user.fullName || user.username;
  next();
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.adminAccount) {
      return res.status(401).json({ success: false, message: 'Unauthorized.' });
    }
    if (!allowedRoles.includes(req.adminAccount.role)) {
      return res.status(403).json({
        success: false,
        code: 'FORBIDDEN',
        message: 'Access denied. Super Admin privileges are required for this resource.',
      });
    }
    next();
  };
}

function requirePermission(key) {
  return (req, res, next) => {
    if (!req.adminAccount) return res.status(401).json({ success: false, message: 'Unauthorized.' });
    if (!hasPermission(req.adminAccount, key)) {
      return res.status(403).json({
        success: false,
        code: 'FORBIDDEN',
        message: 'Your account does not have permission for this action. Please ask the Super Admin.',
      });
    }
    next();
  };
}

const requireSuperAdmin = [requireAdmin, requireRole('super_admin')];
const requireAdmissionsAccess = [requireAdmin, requireRole('super_admin', 'admission_admin')];
const requireAdmissionsView = [...requireAdmissionsAccess, requirePermission('admissions.view')];
const requireAdmissionsEdit = [...requireAdmissionsAccess, requirePermission('admissions.edit')];
const requireAdmissionsDelete = [...requireAdmissionsAccess, requirePermission('admissions.delete')];
const requireContentAccess = [requireAdmin, requireRole('super_admin', 'admission_admin'), requirePermission('content.edit')];

/** Admin user as sent to the browser: no password hash, plus the effective permission list. */
function publicUser(u) {
  const clean = store.sanitizeAdminUser(u);
  return clean ? { ...clean, permissions: effectivePermissions(u) } : null;
}

// Maintenance mode. The flag is settings.json -> maintenance.enabled, read from disk on every request.
// 1) Vercel (production domain) asks /api/public/maintenance-check from middleware.ts before serving any page.
// 2) Requests that reach this server directly go through maintenanceGate.
// Admin portal, /api, /uploads, /assets and static files are never blocked. Public pages show the notice to everyone.
// Visual Page Editor: published page edits are served in place of the page's editable region
const visualPages = createVisualPages({ store, auditLog });
registerMaintenanceCheck(app, settingsStore, { getPageOverride: visualPages.publishedHtmlForPath });
// Health check that is never affected by maintenance mode (point Render's health check path here)
app.get('/healthz', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true });
});
app.use(maintenanceGate(settingsStore));
app.use(visualPages.middleware());
visualPages.register(app, requireSuperAdmin);
registerSiteEnquiries(app, { store, auditLog, submitLimiter: publicSubmitLimiter, requireStaff: requireAdmissionsAccess });

function makeAuditEntry(actor, action, details) {
  return {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    actorId: actor ? actor.id : 'system',
    actorName: actor ? actor.fullName || actor.username : 'System',
    actorRole: actor ? actor.role : 'admission_admin',
    action,
    details,
  };
}

/* ============================================================================
 * MULTER MEDIA UPLOAD CONFIGURATION
 * ========================================================================== */

const ALLOWED_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'video/mp4',
  'video/webm',
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '';
    const base = path
      .basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9-_]/g, '-')
      .slice(0, 48);
    cb(null, `${Date.now()}-${base}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50 MB max
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIMES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file type: ${file.mimetype}. Allowed: JPG, PNG, WEBP, MP4, WEBM.`));
    }
  },
});

/* ============================================================================
 * ADMIN AUTH ROUTES (Username OR Email + Role-Based Session)
 * ========================================================================== */

app.post('/api/admin/login', loginIpLimiter, loginLimiter, (req, res) => {
  const identifier = security.str(req.body && (req.body.username || req.body.email), 160).toLowerCase();
  const password = typeof (req.body && req.body.password) === 'string' ? req.body.password : '';

  if (!identifier || !password || password.length > 128) {
    return res.status(400).json({ success: false, message: 'Please enter your username/email and password.' });
  }

  const users = store.getAdminUsers();
  const idx = users.findIndex(
    (u) =>
      String(u.username || '').toLowerCase() === identifier ||
      String(u.email || '').toLowerCase() === identifier
  );

  if (idx === -1) {
    // Constant-time dummy hash check prevents timing-based username enumeration
    store.verifyPassword(password, DUMMY_PASSWORD_HASH);
    return res.status(401).json({ success: false, message: 'Invalid username/email or password.' });
  }

  const account = users[idx];
  // Check exact password first; fall back to trimmed password for backwards compatibility with earlier saved accounts
  const validPass =
    store.verifyPassword(password, account.passwordHash) ||
    (password.trim() !== password && store.verifyPassword(password.trim(), account.passwordHash));
  if (!validPass) {
    return res.status(401).json({ success: false, message: 'Invalid username/email or password.' });
  }

  if (account.status !== 'Active') {
    return res.status(401).json({
      success: false,
      message: 'Invalid username/email or password, or account inactive.',
    });
  }

  users[idx].lastLoginAt = new Date().toISOString();
  store.saveAdminUsers(users);
  loginLimiter.reset(req);
  auditLog.record({ ...req, adminAccount: users[idx], ip: security.clientIp(req) }, {
    action: 'Signed In',
    module: 'auth',
    target: users[idx].username,
    details: `${users[idx].fullName || users[idx].username} signed in to the Admin Console.`,
  });

  const token = signToken(users[idx]);
  res.setHeader('Set-Cookie', authCookie(req, token, 60 * 60 * 24 * 7));
  // SECURITY: Authenticate browsers via HttpOnly cookie only — do not expose raw session token in JSON body
  return res.json({
    success: true,
    user: publicUser(users[idx]),
  });
});

app.post('/api/admin/logout', (req, res) => {
  // Revoke every valid candidate token presented on this request (cookie and/or bearer)
  for (const token of extractTokenCandidates(req)) {
    const payload = verifyToken(token);
    if (payload && !isRevoked(payload)) revokeToken(payload);
  }
  res.setHeader('Set-Cookie', authCookie(req, '', 0));
  res.json({ success: true });
});

/** Any signed-in staff member changes their own password; every other computer is signed out. */
app.post('/api/admin/me/password', passwordChangeLimiter, requireAdmin, (req, res) => {
  const currentPassword = typeof (req.body && req.body.currentPassword) === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof (req.body && req.body.newPassword) === 'string' ? req.body.newPassword : '';
  const users = store.getAdminUsers();
  const idx = users.findIndex((u) => u.id === req.adminAccount.id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Account not found.' });
  if (!store.verifyPassword(currentPassword, users[idx].passwordHash)) {
    return res.status(400).json({ success: false, message: 'Your current password is not correct.' });
  }
  if (newPassword.length < 8 || newPassword.length > 128) {
    return res.status(400).json({ success: false, message: 'New password must be between 8 and 128 characters.' });
  }
  if (store.verifyPassword(newPassword, users[idx].passwordHash)) {
    return res.status(400).json({ success: false, message: 'New password must be different from the current one.' });
  }
  users[idx].passwordHash = store.hashPassword(newPassword);
  users[idx].sessionVersion = Number(users[idx].sessionVersion || 0) + 1;
  users[idx].passwordChangedAt = new Date().toISOString();
  store.saveAdminUsers(users);
  auditLog.record(req, {
    action: 'Password Changed',
    module: 'users',
    target: users[idx].username,
    details: `${users[idx].fullName || users[idx].username} changed their own password. Other sessions were signed out.`,
  });
  const token = signToken(users[idx]);
  res.setHeader('Set-Cookie', authCookie(req, token, 60 * 60 * 24 * 7));
  res.json({ success: true, message: 'Password changed. You were signed out on other computers.' });
});

app.get('/api/admin/session', (req, res) => {
  const user = resolveLiveUserFromReq(req);
  if (!user) {
    return res.json({ authenticated: false, user: null });
  }
  return res.json({
    authenticated: true,
    user: publicUser(user),
  });
});

app.get('/api/admin/permissions', requireAdmin, (_req, res) => {
  res.json({ success: true, data: PERMISSIONS });
});

/* ============================================================================
 * MODULE 7: STAFF & ADMIN ACCOUNT MANAGEMENT API (Super Admin Only)
 * ========================================================================== */

app.get('/api/admin/users', requireSuperAdmin, (_req, res) => {
  const users = store.getAdminUsers().map(publicUser);
  res.json({ success: true, data: users });
});

app.post('/api/admin/users', requireSuperAdmin, (req, res) => {
  const { fullName, username, email, phone, password, role, status, permissions } = req.body || {};
  const cleanName = security.str(fullName, 120);
  const cleanUser = security.str(username, 40).toLowerCase();
  const cleanEmail = security.str(email, 160).toLowerCase();
  const cleanPass = typeof password === 'string' ? password : '';

  if (!cleanName || !cleanUser || !cleanEmail) {
    return res.status(400).json({ success: false, message: 'Full name, username, and email are required.' });
  }
  if (!/^[a-z0-9._-]{3,40}$/.test(cleanUser)) {
    return res.status(400).json({ success: false, message: 'Username must be 3–40 characters (letters, numbers, ".", "_", "-").' });
  }
  if (!security.isEmail(cleanEmail)) {
    return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
  }
  if (cleanPass.length < 8 || cleanPass.length > 128) {
    return res.status(400).json({ success: false, message: 'Password must be between 8 and 128 characters.' });
  }

  const users = store.getAdminUsers();
  if (users.some((u) => u.username.toLowerCase() === cleanUser)) {
    return res.status(409).json({ success: false, message: `Username "${cleanUser}" is already taken.` });
  }
  if (users.some((u) => u.email.toLowerCase() === cleanEmail)) {
    return res.status(409).json({ success: false, message: `Email "${cleanEmail}" is already registered.` });
  }

  const created = {
    id: `usr-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    username: cleanUser,
    email: cleanEmail,
    fullName: cleanName,
    phone: security.str(phone, 30),
    role: role === 'super_admin' ? 'super_admin' : 'admission_admin',
    status: status === 'Suspended' ? 'Suspended' : 'Active',
    passwordHash: store.hashPassword(cleanPass),
    sessionVersion: 0,
    lastLoginAt: null,
    createdAt: new Date().toISOString(),
  };
  const cleanPerms = cleanPermissions(permissions);
  if (created.role === 'admission_admin' && cleanPerms) created.permissions = cleanPerms;

  users.push(created);
  store.saveAdminUsers(users);
  auditLog.record(req, {
    action: 'Staff Account Created',
    module: 'users',
    target: created.username,
    details: `Created ${created.role === 'super_admin' ? 'Super Admin' : 'Admin'} account for ${created.fullName}.`,
  });
  res.status(201).json({ success: true, data: publicUser(created) });
});

app.patch('/api/admin/users/:id', requireSuperAdmin, (req, res) => {
  const users = store.getAdminUsers();
  const idx = users.findIndex((u) => u.id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Staff account not found.' });

  const target = users[idx];
  const isSelf = req.adminAccount.id === target.id;
  const { fullName, username, email, phone, role, status, permissions } = req.body || {};
  const before = publicUser(target);
  const prevRole = target.role;
  const prevStatus = target.status;

  if (isSelf) {
    if (role && role !== 'super_admin') {
      return res.status(400).json({
        success: false,
        message: 'You cannot demote your own active Super Admin account.',
      });
    }
    if (status && status !== 'Active') {
      return res.status(400).json({
        success: false,
        message: 'You cannot suspend your own active Super Admin account.',
      });
    }
  }

  if (username !== undefined && security.str(username, 40)) {
    const cleanU = security.str(username, 40).toLowerCase();
    if (!/^[a-z0-9._-]{3,40}$/.test(cleanU)) {
      return res.status(400).json({ success: false, message: 'Username must be 3–40 valid characters.' });
    }
    if (users.some((u) => u.id !== target.id && u.username.toLowerCase() === cleanU)) {
      return res.status(409).json({ success: false, message: 'Username is already in use.' });
    }
    target.username = cleanU;
  }
  if (email !== undefined && security.str(email, 160)) {
    const cleanE = security.str(email, 160).toLowerCase();
    if (!security.isEmail(cleanE)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
    }
    if (users.some((u) => u.id !== target.id && u.email.toLowerCase() === cleanE)) {
      return res.status(409).json({ success: false, message: 'Email is already in use.' });
    }
    target.email = cleanE;
  }
  if (fullName !== undefined) target.fullName = security.str(fullName, 120);
  if (phone !== undefined) target.phone = security.str(phone, 30);
  if (role === 'super_admin' || role === 'admission_admin') target.role = role;
  if (status === 'Active' || status === 'Suspended') target.status = status;
  const cleanPerms = cleanPermissions(permissions);
  if (cleanPerms) target.permissions = cleanPerms;

  // Invalidate existing tokens if the account was suspended or demoted so stolen tokens cannot resurrect later
  if ((prevStatus === 'Active' && target.status === 'Suspended') || (prevRole === 'super_admin' && target.role !== 'super_admin')) {
    target.sessionVersion = Number(target.sessionVersion || 0) + 1;
  }

  // Never leave the school without an active Super Admin
  const activeSupers = users.filter((u) => u.role === 'super_admin' && u.status === 'Active');
  if (activeSupers.length === 0) {
    return res.status(400).json({ success: false, message: 'At least one active Super Admin account is required.' });
  }

  users[idx] = target;
  store.saveAdminUsers(users);
  auditLog.record(req, {
    action: 'Staff Account Updated',
    module: 'users',
    target: target.username,
    details: `Updated account details for ${target.fullName || target.username}.`,
    before,
    after: publicUser(target),
  });
  res.json({ success: true, data: publicUser(target) });
});

app.post('/api/admin/users/:id/reset-password', requireSuperAdmin, (req, res) => {
  const users = store.getAdminUsers();
  const idx = users.findIndex((u) => u.id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Staff account not found.' });

  const nextPassword = typeof (req.body && req.body.password) === 'string' ? req.body.password : '';
  if (nextPassword.length < 8 || nextPassword.length > 128) {
    return res.status(400).json({ success: false, message: 'New password must be between 8 and 128 characters.' });
  }
  users[idx].passwordHash = store.hashPassword(nextPassword);
  users[idx].sessionVersion = Number(users[idx].sessionVersion || 0) + 1;
  users[idx].passwordChangedAt = new Date().toISOString();
  store.saveAdminUsers(users);
  if (users[idx].id === req.adminAccount.id) {
    // Resetting your own password keeps this computer signed in via rotated HttpOnly cookie
    const freshToken = signToken(users[idx]);
    res.setHeader('Set-Cookie', authCookie(req, freshToken, 60 * 60 * 24 * 7));
  }
  auditLog.record(req, {
    action: 'Password Reset',
    module: 'users',
    target: users[idx].username,
    details: `Reset the password for ${users[idx].fullName || users[idx].username}.`,
  });
  res.json({
    success: true,
    message: 'Password reset successfully. That account was signed out on all computers.',
  });
});

app.delete('/api/admin/users/:id', requireSuperAdmin, (req, res) => {
  const users = store.getAdminUsers();
  const target = users.find((u) => u.id === req.params.id);
  if (!target) return res.status(404).json({ success: false, message: 'Staff account not found.' });
  if (target.id === req.adminAccount.id) {
    return res.status(400).json({
      success: false,
      message: 'You cannot delete your own active Super Admin account.',
    });
  }
  store.saveAdminUsers(users.filter((u) => u.id !== target.id));
  if (target.avatarUrl) images.deleteUpload(UPLOADS_DIR, target.avatarUrl);
  auditLog.record(req, {
    action: 'Staff Account Deleted',
    module: 'users',
    target: target.username,
    details: `Deleted the account of ${target.fullName || target.username}.`,
  });
  res.json({ success: true });
});

/* Profile picture: any signed-in admin may change their own; the Super Admin may change anyone's. */
const avatarUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });

function canEditAvatar(req, res) {
  if (req.adminAccount.id !== req.params.id && req.adminAccount.role !== 'super_admin') {
    res.status(403).json({ success: false, message: 'You can only change your own profile picture.' });
    return false;
  }
  return true;
}

app.post('/api/admin/users/:id/avatar', requireAdmin, (req, res) => {
  if (!canEditAvatar(req, res)) return;
  avatarUpload.single('avatar')(req, res, async (err) => {
    try {
      if (err) {
        const tooBig = err.code === 'LIMIT_FILE_SIZE';
        return res.status(400).json({ success: false, message: tooBig ? 'Picture must be under 5 MB.' : err.message });
      }
      if (!req.file) return res.status(400).json({ success: false, message: 'No picture received.' });
      if (!security.sniffFile(req.file.buffer) || security.sniffFile(req.file.buffer).kind !== 'image') {
        return res.status(400).json({ success: false, message: 'Only JPG, PNG or WEBP pictures are allowed.' });
      }
      let crop = null;
      try {
        crop = req.body && req.body.crop ? JSON.parse(req.body.crop) : null;
      } catch {
        crop = null;
      }
      let avatar;
      try {
        avatar = await images.makeAvatar(req.file.buffer, crop);
      } catch {
        return res.status(400).json({ success: false, message: 'That picture could not be read. Please try another file.' });
      }
      const users = store.getAdminUsers();
      const idx = users.findIndex((u) => u.id === req.params.id);
      if (idx === -1) return res.status(404).json({ success: false, message: 'Staff account not found.' });
      const fileName = `avatar-${String(users[idx].id).replace(/[^A-Za-z0-9-]/g, '')}-${Date.now()}.${avatar.ext}`;
      fs.writeFileSync(path.join(UPLOADS_DIR, fileName), avatar.buffer);
      const oldUrl = users[idx].avatarUrl;
      users[idx].avatarUrl = `/uploads/${fileName}`;
      store.saveAdminUsers(users);
      if (oldUrl) images.deleteUpload(UPLOADS_DIR, oldUrl);
      auditLog.record(req, { action: 'Profile Photo Updated', module: 'users', target: users[idx].username, details: `Updated profile photo for ${users[idx].fullName || users[idx].username}.` });
      res.json({ success: true, data: publicUser(users[idx]) });
    } catch (e) {
      console.error('Avatar upload failed:', e);
      if (!res.headersSent) res.status(500).json({ success: false, message: 'Could not save the picture.' });
    }
  });
});

app.delete('/api/admin/users/:id/avatar', requireAdmin, (req, res) => {
  if (!canEditAvatar(req, res)) return;
  const users = store.getAdminUsers();
  const idx = users.findIndex((u) => u.id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Staff account not found.' });
  const oldUrl = users[idx].avatarUrl;
  users[idx].avatarUrl = null;
  store.saveAdminUsers(users);
  if (oldUrl) images.deleteUpload(UPLOADS_DIR, oldUrl);
  auditLog.record(req, { action: 'Profile Photo Removed', module: 'users', target: users[idx].username, details: `Removed profile photo for ${users[idx].fullName || users[idx].username}.` });
  res.json({ success: true, data: publicUser(users[idx]) });
});

/* ============================================================================
 * MODULE 1: ADMISSIONS API (Super Admin + Admin)
 * ========================================================================== */

/** Adds a staff-only link to every stored document so the admin console can open it. */
function withDocUrls(a) {
  if (!a || !Array.isArray(a.documents)) return a;
  return {
    ...a,
    documents: a.documents.map((d) =>
      d && d.storedName
        ? { ...d, url: `/api/admin/admissions/${encodeURIComponent(a.id)}/documents/${encodeURIComponent(d.id)}` }
        : d
    ),
  };
}

app.get('/api/admin/admissions', requireAdmissionsView, (_req, res) => {
  res.json({ success: true, data: store.getAdmissions().map(withDocUrls) });
});

// Lightweight counter for sidebar follow-up badge (avoids loading all admissions on every page nav)
app.get('/api/admin/admissions/due-count', requireAdmissionsView, (_req, res) => {
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dueCount = store.getAdmissions().filter((a) => {
    if (!a || !a.followUpAt) return false;
    if (a.status === 'Rejected' || a.status === 'Confirmed / Enrolled') return false;
    return String(a.followUpAt).slice(0, 10) <= today;
  }).length;
  res.json({ success: true, data: { dueCount } });
});

// Server-enforced permission check & audit trail before exporting student PII
app.post(
  '/api/admin/admissions/export-audit',
  ...requireAdmissionsView,
  requirePermission('admissions.export'),
  (req, res) => {
    const format = security.str(req.body && req.body.format, 20) || 'csv';
    const count = Math.max(0, Math.min(50000, Math.round(Number(req.body && req.body.count) || 0)));
    auditLog.record(req, {
      action: 'Admissions Data Exported',
      module: 'admissions',
      target: `${count} record(s)`,
      details: `Exported ${count} admission record(s) as ${format.toUpperCase()}.`,
    });
    res.json({ success: true });
  }
);

app.get('/api/admin/admissions/confirmed', requireAdmissionsView, (_req, res) => {
  const now = new Date();
  const confirmed = store
    .getAdmissions()
    .filter((a) => admissionsEngine.isConfirmedOrApprovedStatus(a && a.status))
    .map(withDocUrls);
  const eligibleCount = confirmed.filter((a) =>
    retention.isConfirmedEnrollmentEligibleForCleanup(a, now)
  ).length;
  res.json({
    success: true,
    data: confirmed,
    meta: {
      retentionYears: retention.ENROLLMENT_RETENTION_YEARS,
      cutoffDate: retention.getEnrollmentCutoff(now).toISOString(),
      eligibleCount,
    },
  });
});

app.post('/api/admin/admissions/confirmed/cleanup', requireAdmissionsDelete, (req, res) => {
  const now = new Date();
  const cutoff = retention.getEnrollmentCutoff(now);
  const body = req.body || {};
  const mode = body.mode === 'selected' || Array.isArray(body.ids) ? 'selected' : 'all_eligible';
  const list = store.getAdmissions();

  let toDelete = [];
  if (mode === 'selected') {
    const rawIds = Array.isArray(body.ids) ? body.ids : [];
    const uniqueIds = Array.from(new Set(rawIds.map((x) => String(x || '').trim()).filter(Boolean)));
    if (uniqueIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Select at least one confirmed enrollment older than 1 year to delete.',
      });
    }
    const idSet = new Set(uniqueIds);
    const matched = list.filter((a) => idSet.has(a.id));
    const blocked = matched.filter(
      (a) => !retention.isConfirmedEnrollmentEligibleForCleanup(a, now)
    );
    if (blocked.length > 0) {
      return res.status(403).json({
        success: false,
        message: 'Only confirmed enrollments older than 1 year can be deleted via retention cleanup.',
      });
    }
    toDelete = matched;
  } else {
    toDelete = list.filter((a) => retention.isConfirmedEnrollmentEligibleForCleanup(a, now));
  }

  const deletedIds = toDelete.map((a) => a.id);
  let kept = list;
  if (deletedIds.length > 0) {
    const delSet = new Set(deletedIds);
    kept = list.filter((a) => !delSet.has(a.id));
    store.saveAdmissions(kept);
    for (const adm of toDelete) {
      retention.removePrivateAdmissionDocs(DATA_DIR, adm.id, adm, UPLOADS_DIR);
    }
    const sampleIds = deletedIds.slice(0, 5).join(', ');
    auditLog.record(req, {
      action: 'Manual Confirmed Enrollments Cleanup',
      module: 'admissions',
      target: `${deletedIds.length} confirmed enrollment(s)`,
      details: `${req.adminUser || 'Administrator'} permanently deleted ${deletedIds.length} confirmed enrollment record(s) older than ${retention.ENROLLMENT_RETENTION_YEARS} year (${mode === 'selected' ? 'manual selection' : 'all eligible'}; ${sampleIds}${deletedIds.length > 5 ? ', …' : ''}).`,
    });
  }

  const remainingConfirmed = kept.filter((a) =>
    admissionsEngine.isConfirmedOrApprovedStatus(a && a.status)
  );
  const eligibleCount = remainingConfirmed.filter((a) =>
    retention.isConfirmedEnrollmentEligibleForCleanup(a, now)
  ).length;

  res.json({
    success: true,
    data: {
      deletedCount: deletedIds.length,
      deletedIds,
      remainingConfirmedCount: remainingConfirmed.length,
      eligibleCount,
      cutoffDate: cutoff.toISOString(),
    },
  });
});

app.get('/api/admin/admissions/confirmed/:id', requireAdmissionsView, (req, res) => {
  const found = store
    .getAdmissions()
    .find(
      (a) =>
        String(a.id) === String(req.params.id) &&
        admissionsEngine.isConfirmedOrApprovedStatus(a && a.status)
    );
  if (!found) {
    return res.status(404).json({
      success: false,
      message: 'Confirmed enrollment record not found.',
    });
  }
  res.json({ success: true, data: withDocUrls(found) });
});

// Cloud copy status (Super Admin): shows whether saved data is reaching Supabase
app.get('/api/admin/storage-status', requireSuperAdmin, (_req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({ success: true, data: cloudSync.status() });
});

// Full backup (Super Admin): one zip with all saved data and uploaded files, built one at a time
let backupRunning = false;
app.get('/api/admin/backup', requireSuperAdmin, async (req, res) => {
  if (backupRunning) {
    return res.status(429).json({ success: false, message: 'A backup is already being prepared. Please wait a moment.' });
  }
  backupRunning = true;
  let zip = null;
  try {
    zip = await createBackupZip({ storageDir: STORAGE_DIR, cloudSync });
    auditLog.record(req, {
      action: 'Full Backup Downloaded',
      module: 'settings',
      target: zip.name,
      details: `Downloaded a full backup (${zip.count} files).`,
    });
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Backup-Files', String(zip.count));
    res.download(zip.file, zip.name, { headers: { 'Content-Type': 'application/zip' } }, () => {
      fs.rm(zip.file, { force: true }, () => {});
      backupRunning = false;
    });
  } catch (err) {
    backupRunning = false;
    if (zip) fs.rm(zip.file, { force: true }, () => {});
    console.error('Backup failed:', err.message);
    res.status(500).json({ success: false, message: 'The backup could not be made. Please try again.' });
  }
});

// Uploaded application documents are private: only signed-in admissions staff can open them
app.get('/api/admin/admissions/:id/documents/:docId', requireAdmissionsView, async (req, res) => {
  const a = store.getAdmissions().find((x) => String(x.id) === String(req.params.id));
  const doc = a && Array.isArray(a.documents) ? a.documents.find((d) => d && d.id === req.params.docId) : null;
  const candidate = doc ? admissionsEngine.documentCandidatePath(DATA_DIR, a.id, doc) : null;
  if (candidate) await cloudSync.ensureLocal(candidate);
  const file = doc ? admissionsEngine.documentFilePath(DATA_DIR, a.id, doc) : null;
  if (!file) return res.status(404).json({ success: false, message: 'This document file was not found.' });
  const safeName = String(doc.fileName || doc.storedName).replace(/[^\w.\- ]+/g, '_').slice(0, 120);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader(
    'Content-Disposition',
    `${req.query.download ? 'attachment' : 'inline'}; filename="${safeName}"`
  );
  res.type(doc.type || path.extname(file));
  res.sendFile(file);
});

app.get('/api/admin/admissions/seats', requireAdmissionsView, (_req, res) => {
  res.json({
    success: true,
    data: admissionsEngine.seatSummary(store.getAdmissions(), store.getAdmissionFormConfig()),
  });
});

app.post('/api/admin/admissions', requireAdmissionsEdit, (req, res) => {
  const list = store.getAdmissions();
  const raw = req.body || {};
  // Strictly clean & whitelist fields — never allow client-forged id, status, payment, documents, or auditLog
  const cleaned = admissionsEngine.cleanPublicSubmission(raw);
  if (cleaned.error) return res.status(400).json({ success: false, message: cleaned.error });
  const clean = cleaned.value;

  const formCfg = store.getAdmissionFormConfig();
  const activeSess =
    formCfg.sessions.find((s) => s.id === formCfg.activeSessionId) || formCfg.sessions[0];
  const nextId = allocateApplicationId(list, formCfg, activeSess);
  const allowedEnquiryTypes = ['Online Application', 'Walk-in Enquiry', 'Phone / WhatsApp Enquiry'];
  const enquiryType = allowedEnquiryTypes.includes(raw.enquiryType) ? raw.enquiryType : 'Walk-in Enquiry';
  const gradeRule =
    activeSess && Array.isArray(activeSess.grades)
      ? activeSess.grades.find((g) => g.name === clean.student.classApplying)
      : null;
  const authoritativeFee = gradeRule
    ? Number(gradeRule.fee || 0)
    : Number((activeSess && activeSess.submission && activeSess.submission.defaultFeeAmount) || 150);

  const entry = makeAuditEntry(
    req.adminAccount,
    'Enquiry Created',
    `Logged ${enquiryType} for ${clean.student.fullName} (${clean.student.classApplying}).`
  );

  const item = {
    id: nextId,
    checkoutToken: crypto.randomBytes(18).toString('base64url'),
    submittedAt: new Date().toISOString(),
    status: 'New Enquiry',
    submissionState: authoritativeFee > 0 ? 'Payment Pending' : 'Submitted (No Fee Required)',
    enquiryType,
    sessionYear: (activeSess && activeSess.academicYear) || clean.sessionYear || '2026–2027',
    schemaVersion: (activeSess && activeSess.version) || 1,
    customFields: clean.customFields,
    student: { ...clean.student, photoUrl: '' },
    parent: clean.parent,
    address: clean.address,
    previousSchool: clean.previousSchool,
    payment: {
      amount: authoritativeFee,
      currency: 'INR',
      status: authoritativeFee > 0 ? 'Pending' : 'Free',
      method: authoritativeFee > 0 ? '' : 'No Fee Required',
      reference: '',
    },
    documents: [],
    notes: security.str(raw.notes, 2000),
    interview: null,
    auditLog: [entry],
  };
  list.unshift(item);
  store.saveAdmissions(list);
  auditLog.record(req, {
    action: 'Enquiry Created',
    module: 'admissions',
    target: `${item.id} (${item.student.fullName})`,
    details: entry.details,
  });
  res.status(201).json({ success: true, data: withDocUrls(item) });
});

app.patch('/api/admin/admissions/:id', requireAdmissionsEdit, (req, res) => {
  const list = store.getAdmissions();
  const idx = list.findIndex((item) => item.id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Application not found.' });

  const prev = list[idx];
  // Only whitelisted fields can be changed (id, audit trail, documents etc. are protected)
  const cleaned = admissionsEngine.cleanAdminPatch(req.body || {});
  if (cleaned.error) return res.status(400).json({ success: false, message: cleaned.error });
  const patch = cleaned.value;

  const targetStatus = patch.status || prev.status;
  const targetClass = (patch.student && patch.student.classApplying) || (prev.student && prev.student.classApplying);
  if (patch.status && patch.status !== prev.status) {
    // Require admissions.approve when entering OR leaving a decision status (prevents un-enrolling to bypass delete lock)
    const touchesDecision =
      admissionsEngine.DECISION_STATUSES.includes(patch.status) ||
      admissionsEngine.DECISION_STATUSES.includes(prev.status);
    if (touchesDecision && !hasPermission(req.adminAccount, 'admissions.approve')) {
      return res.status(403).json({
        success: false,
        message: 'Your account cannot approve, enrol, waitlist, reject, or alter finalized decisions. Please ask the Super Admin.',
      });
    }
  }
  if ((patch.status && patch.status !== prev.status) || (patch.student && patch.student.classApplying && patch.student.classApplying !== (prev.student && prev.student.classApplying))) {
    const seat = admissionsEngine.seatCheck(list, store.getAdmissionFormConfig(), prev, targetStatus, targetClass);
    if (!seat.ok) return res.status(409).json({ success: false, message: seat.message });
  }
  if (patch.payment) {
    const prevPay = prev.payment || {};
    const payChanged = Object.keys(patch.payment).some((k) => patch.payment[k] !== prevPay[k]);
    if (payChanged && !hasPermission(req.adminAccount, 'admissions.approve')) {
      return res.status(403).json({ success: false, message: 'Your account cannot confirm or modify fee payments.' });
    }
    patch.payment = { ...prevPay, ...patch.payment };
    if (patch.payment.status === 'Paid' && prevPay.status !== 'Paid') {
      patch.payment.paidAt = prevPay.paidAt || new Date().toISOString();
      patch.payment.verifiedBy = req.adminUser;
      patch.payment.verifiedAt = new Date().toISOString();
      patch.submissionState = 'Submitted (Paid)';
      // Office admissions keep running totals: confirming the payment settles the balance
      if (patch.payment.amountTotal !== undefined) {
        patch.payment.amountPaid = Number(patch.payment.amountTotal) || 0;
        patch.payment.balanceDue = 0;
      }
    } else if (patch.payment.status === 'Pending' && prevPay.status === 'Verification Pending') {
      patch.submissionState = 'Payment Pending';
      // A part-paid office admission goes back to part-paid, keeping its office receipt
      if (Number(prevPay.amountPaid) > 0 && Number(prevPay.balanceDue) > 0) {
        patch.payment.status = 'Partially Paid';
        patch.payment.reference = prevPay.receiptNumber || '';
        patch.payment.method = prevPay.channel === 'Cash' ? 'Cash' : prevPay.mode || '';
        patch.submissionState = 'Submitted (Partially Paid)';
      }
    }
  }
  if (patch.student) patch.student = { ...(prev.student || {}), ...patch.student };
  if (patch.parent) patch.parent = { ...(prev.parent || {}), ...patch.parent };
  if (
    patch.status &&
    patch.status !== prev.status &&
    admissionsEngine.isConfirmedOrApprovedStatus(patch.status) &&
    !prev.confirmedAt
  ) {
    patch.confirmedAt = new Date().toISOString();
  }
  const newLogs = [];

  if (patch.payment && patch.payment.status !== (prev.payment || {}).status) {
    newLogs.push(
      makeAuditEntry(
        req.adminAccount,
        patch.payment.status === 'Paid' ? 'Fee Payment Confirmed' : 'Fee Payment Status Updated',
        `Payment status changed from "${(prev.payment || {}).status || 'Pending'}" to "${patch.payment.status}"${
          patch.payment.reference ? ` (Ref: ${patch.payment.reference})` : ''
        }.`
      )
    );
  }

  if (patch.status && patch.status !== prev.status) {
    newLogs.push(
      makeAuditEntry(
        req.adminAccount,
        patch.status === 'Confirmed / Enrolled' || patch.status === 'Approved'
          ? 'Enrollment Confirmed'
          : 'Status Updated',
        `Changed status from "${prev.status}" to "${patch.status}".`
      )
    );
  }
  if (patch.notes !== undefined && patch.notes !== prev.notes) {
    newLogs.push(
      makeAuditEntry(
        req.adminAccount,
        'Follow-up Notes Updated',
        patch.notes ? `Saved note: "${String(patch.notes).slice(0, 120)}${String(patch.notes).length > 120 ? '…' : ''}"` : 'Cleared internal notes.'
      )
    );
  }
  if (patch.interview && JSON.stringify(patch.interview) !== JSON.stringify(prev.interview)) {
    newLogs.push(
      makeAuditEntry(
        req.adminAccount,
        'Interview Scheduled',
        `Scheduled for ${patch.interview.date} at ${patch.interview.time} (${patch.interview.location || 'Campus'}).`
      )
    );
  }
  if (patch.followUpAt !== undefined && patch.followUpAt !== prev.followUpAt) {
    newLogs.push(
      makeAuditEntry(
        req.adminAccount,
        patch.followUpAt ? 'Follow-Up Callback Set' : 'Follow-Up Cleared',
        patch.followUpAt
          ? `Reminder set for ${patch.followUpAt}${patch.followUpNote ? ` — "${patch.followUpNote}"` : ''}.`
          : 'Cleared scheduled follow-up reminder.'
      )
    );
  }

  const existingLogs = Array.isArray(prev.auditLog) ? prev.auditLog : [];
  const updated = {
    ...prev,
    ...patch,
    id: prev.id,
    auditLog: [...newLogs, ...existingLogs],
  };
  list[idx] = updated;
  store.saveAdmissions(list);
  if (newLogs.length) {
    auditLog.record(req, {
      action: newLogs.map((l) => l.action).join(', '),
      module: 'admissions',
      target: `${prev.id} (${(prev.student && prev.student.fullName) || 'Applicant'})`,
      details: newLogs.map((l) => l.details).join(' '),
    });
  }
  res.json({ success: true, data: withDocUrls(updated) });
});

app.post('/api/admin/admissions/:id/audit', requireAdmissionsEdit, (req, res) => {
  const list = store.getAdmissions();
  const idx = list.findIndex((item) => item.id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Application not found.' });

  const { action, details } = req.body || {};
  const cleanAction = security.str(action, 120) || 'Parent Follow-up';
  const cleanDetails = security.str(details, 600) || 'Contacted parent / guardian.';
  const entry = makeAuditEntry(req.adminAccount, cleanAction, cleanDetails);
  const existingLogs = Array.isArray(list[idx].auditLog) ? list[idx].auditLog : [];
  list[idx] = { ...list[idx], auditLog: [entry, ...existingLogs] };
  store.saveAdmissions(list);
  auditLog.record(req, {
    action: cleanAction,
    module: 'admissions',
    target: `${list[idx].id} (${(list[idx].student && list[idx].student.fullName) || 'Applicant'})`,
    details: cleanDetails,
  });
  res.status(201).json({ success: true, data: withDocUrls(list[idx]) });
});

app.post('/api/admin/admissions/bulk-status', requireAdmissionsEdit, (req, res) => {
  const { ids, status } = req.body || {};
  if (!Array.isArray(ids) || ids.length === 0 || !status) {
    return res.status(400).json({ success: false, message: 'Provide application IDs and target status.' });
  }
  if (!admissionsEngine.ADMISSION_STATUSES.includes(status)) {
    return res.status(400).json({ success: false, message: `Unknown status "${String(status).slice(0, 40)}".` });
  }
  const idSet = new Set(ids);
  const list = store.getAdmissions();
  const canApprove = hasPermission(req.adminAccount, 'admissions.approve');
  const touchesExistingDecision = list.some(
    (item) => idSet.has(item.id) && item.status !== status && admissionsEngine.DECISION_STATUSES.includes(item.status)
  );
  if ((admissionsEngine.DECISION_STATUSES.includes(status) || touchesExistingDecision) && !canApprove) {
    return res.status(403).json({
      success: false,
      message: 'Your account cannot approve, enrol, waitlist, reject, or change finalized admission decisions.',
    });
  }
  const formCfg = store.getAdmissionFormConfig();
  const skipped = [];
  const working = list.slice();
  const nowIso = new Date().toISOString();
  const updatedList = list.map((item, i) => {
    if (!idSet.has(item.id) || item.status === status) return item;
    const seat = admissionsEngine.seatCheck(working, formCfg, item, status);
    if (!seat.ok) {
      skipped.push(`${item.id}: ${seat.message}`);
      return item;
    }
    working[i] = { ...item, status };
    const entry = makeAuditEntry(
      req.adminAccount,
      status === 'Confirmed / Enrolled' || status === 'Approved'
        ? 'Enrollment Confirmed (Bulk)'
        : 'Status Updated (Bulk)',
      `Bulk-updated status from "${item.status}" to "${status}".`
    );
    return {
      ...item,
      status,
      ...(admissionsEngine.isConfirmedOrApprovedStatus(status) && !item.confirmedAt ? { confirmedAt: nowIso } : {}),
      auditLog: [entry, ...(Array.isArray(item.auditLog) ? item.auditLog : [])],
    };
  });
  store.saveAdmissions(updatedList);
  auditLog.record(req, {
    action: 'Bulk Status Update',
    module: 'admissions',
    target: `${ids.length} application(s)`,
    details: `Set status to "${status}".${skipped.length ? ` Skipped (class full): ${skipped.join('; ')}` : ''}`,
  });
  res.json({ success: true, data: updatedList.map(withDocUrls), skipped });
});

app.delete('/api/admin/admissions/:id', requireAdmissionsDelete, (req, res) => {
  const list = store.getAdmissions();
  const target = list.find((item) => item.id === req.params.id);
  if (!target) {
    return res.status(404).json({ success: false, message: 'Application not found.' });
  }
  if (admissionsEngine.isConfirmedOrApprovedStatus(target.status)) {
    return res.status(403).json({
      success: false,
      message: 'Confirmed or approved enrollments cannot be deleted.',
    });
  }
  const next = list.filter((item) => item.id !== req.params.id);
  store.saveAdmissions(next);
  retention.removePrivateAdmissionDocs(DATA_DIR, target.id, target, UPLOADS_DIR);
  auditLog.record(req, {
    action: 'Application Deleted',
    module: 'admissions',
    target: req.params.id,
    details: `Deleted application ${req.params.id}.`,
  });
  res.json({ success: true });
});

// Office Admission Entry endpoint
registerAdmissionEntryRoutes(app, {
  store,
  engine: admissionsEngine,
  security,
  dataDir: DATA_DIR,
  requireAdmissionsEdit,
  hasPermission,
  makeAuditEntry,
  auditLog,
  withDocUrls,
  allocateApplicationId: (...a) => allocateApplicationId(...a),
  persistPassportDataUrl: (...a) => persistPassportDataUrl(...a),
  getRequestOrigin,
});

/** Next Application ID from the session prefix and counter (never reuses an existing ID). Saves the counter. */
function allocateApplicationId(list, formCfg, draftSess) {
  let generatedId = '';
  if (draftSess) {
    let seq = Number(draftSess.nextSequenceNumber || list.length + 1);
    const prefix = draftSess.applicationIdPrefix || 'CMS-';
    const taken = new Set(list.map((a) => String(a.id).toLowerCase()));
    generatedId = `${prefix}${String(seq).padStart(4, '0')}`;
    while (taken.has(generatedId.toLowerCase())) {
      seq += 1;
      generatedId = `${prefix}${String(seq).padStart(4, '0')}`;
    }
    draftSess.nextSequenceNumber = seq + 1;
    if (formCfg.publishedSessions && formCfg.publishedSessions[draftSess.id]) {
      formCfg.publishedSessions[draftSess.id].nextSequenceNumber = seq + 1;
    }
    store.saveAdmissionFormConfig(formCfg);
  }
  return generatedId || `CMS-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;
}

/** Save a cropped passport photo (real JPG/PNG/WEBP only, max 3 MB) to uploads/. Returns its URL or ''. */
function persistPassportDataUrl(rawUrl, prefixTag, appId) {
  if (typeof rawUrl !== 'string' || !rawUrl.startsWith('data:image/')) return '';
  const buf = security.decodeDataUrl(rawUrl);
  const kind = buf && security.sniffFile(buf);
  if (!kind || kind.kind !== 'image' || buf.length > 3 * 1024 * 1024) return '';
  const safeId = String(appId).replace(/[^a-zA-Z0-9-_]/g, '');
  // Photos of children are served from the public uploads folder: the random part makes their address unguessable
  const filename = `${prefixTag}-${safeId}-${Date.now()}-${crypto.randomBytes(12).toString('hex')}.${kind.ext}`;
  try {
    fs.writeFileSync(path.join(UPLOADS_DIR, filename), buf);
    return `/uploads/${filename}`;
  } catch (err) {
    console.warn(`Could not save ${prefixTag} to disk:`, err.message);
    return '';
  }
}

app.post('/api/public/admissions', publicSubmitLimiter, (req, res) => {
  const raw = req.body || {};
  if (!raw.student || !raw.student.fullName) {
    return res.status(400).json({ success: false, message: 'Missing student details.' });
  }
  // Site Settings: admission page hidden, or "Online admissions" set to Closed -> refuse new applications
  const siteAdmissions = admissionsState(settingsStore.get());
  if (siteAdmissions === 'closed') {
    return res.status(403).json({ success: false, message: 'Admissions are currently closed.' });
  }
  // Never trust the browser for id, status or payment: clean and validate every field
  const cleaned = admissionsEngine.cleanPublicSubmission(raw);
  if (cleaned.error) return res.status(400).json({ success: false, message: cleaned.error });
  const clean = cleaned.value;

  const list = store.getAdmissions();
  const formCfg = store.getAdmissionFormConfig();
  const activeSess =
    (formCfg.publishedSessions && formCfg.publishedSessions[formCfg.activeSessionId]) ||
    formCfg.sessions.find((s) => s.id === formCfg.activeSessionId) ||
    formCfg.sessions[0];
  const draftSess = formCfg.sessions.find((s) => s.id === formCfg.activeSessionId) || activeSess;

  // Refuse submissions while the admission window is closed; derive waitlist strictly server-side
  let isWaitlistWindow = false;
  if (activeSess && activeSess.window) {
    const today = todayIST();
    const w = activeSess.window;
    const closed =
      w.status === 'closed' ||
      (w.status === 'open' && ((w.startDate && today < w.startDate) || (w.closingDate && today > w.closingDate)));
    if (closed) {
      return res.status(403).json({ success: false, message: 'Admissions are currently closed for this session.' });
    }
    isWaitlistWindow = w.status === 'waitlist';
  }
  if (siteAdmissions === 'waitlist') isWaitlistWindow = true;

  // Fee & grade eligibility are always validated on the server from the Super Admin's settings
  const chosenClass = clean.student.classApplying;
  const gradeRule =
    activeSess && Array.isArray(activeSess.grades) ? activeSess.grades.find((g) => g.name === chosenClass) : null;
  if (activeSess && Array.isArray(activeSess.grades) && activeSess.grades.length && (!gradeRule || gradeRule.enabled === false)) {
    return res.status(400).json({ success: false, message: `Admissions are not open for "${chosenClass}".` });
  }
  if (
    gradeRule &&
    clean.student.dob &&
    ((gradeRule.minDob && clean.student.dob < gradeRule.minDob) || (gradeRule.maxDob && clean.student.dob > gradeRule.maxDob))
  ) {
    return res.status(400).json({
      success: false,
      message: `Date of birth is outside the eligible range for ${gradeRule.name} (${gradeRule.minDob || 'any'} to ${gradeRule.maxDob || 'any'}).`,
    });
  }

  const paymentEnabled = Boolean(activeSess && activeSess.submission && activeSess.submission.paymentEnabled);
  const authoritativeFee = gradeRule
    ? Number(gradeRule.fee || 0)
    : Number((activeSess && activeSess.submission && activeSess.submission.defaultFeeAmount) || 150);

  const generatedId = allocateApplicationId(list, formCfg, draftSess);

  // Uploaded documents are stored privately (data/admission-docs), never in the public uploads folder
  let documents = [];
  try {
    const storedDocs = admissionsEngine.storeDocuments(DATA_DIR, generatedId, raw.documents);
    if (storedDocs.errors && storedDocs.errors.length > 0) {
      retention.removePrivateAdmissionDocs(DATA_DIR, generatedId);
      return res.status(400).json({ success: false, message: storedDocs.errors[0] });
    }
    documents = storedDocs.docs;
  } catch (err) {
    console.warn('Could not store admission documents:', err.message);
    return res.status(400).json({ success: false, message: 'Uploaded documents could not be processed.' });
  }

  const savedPhotoUrl = persistPassportDataUrl(raw.student.photoUrl, 'student-photo', generatedId);
  const savedFatherPhotoUrl = persistPassportDataUrl(
    (raw.parent && raw.parent.fatherPhotoUrl) || (raw.father && raw.father.photoUrl),
    'father-photo',
    generatedId
  );
  const savedMotherPhotoUrl = persistPassportDataUrl(
    (raw.parent && raw.parent.motherPhotoUrl) || (raw.mother && raw.mother.photoUrl),
    'mother-photo',
    generatedId
  );

  let normalizedPayment;
  let submissionState;
  let initialAuditAction;
  let initialAuditDetails;
  let checkoutToken = '';

  if (!paymentEnabled || authoritativeFee <= 0) {
    normalizedPayment = { amount: 0, currency: 'INR', status: 'Free', method: 'No Fee Required', reference: 'FEE-DISABLED' };
    submissionState = 'Submitted (No Fee Required)';
    initialAuditAction = 'Application Submitted (No Fee Required)';
    initialAuditDetails = `Online admission form submitted for ${chosenClass} (no application fee).`;
  } else {
    normalizedPayment = { amount: authoritativeFee, currency: 'INR', status: 'Pending', method: '', reference: '' };
    submissionState = 'Payment Pending';
    initialAuditAction = 'Draft Saved — Payment Pending';
    initialAuditDetails = `Application draft recorded for ${chosenClass}. Redirected to Payment Checkout (Fee: ₹${authoritativeFee}).`;
    checkoutToken = crypto.randomBytes(18).toString('base64url');
  }

  const nowIso = new Date().toISOString();
  const normalized = {
    id: generatedId,
    ...(checkoutToken ? { checkoutToken } : {}),
    submittedAt: nowIso,
    status: isWaitlistWindow ? 'Under Review' : paymentEnabled && authoritativeFee > 0 ? 'Pending' : 'New Enquiry',
    submissionState,
    enquiryType: 'Online Application',
    sessionYear: clean.sessionYear || (activeSess && activeSess.academicYear) || '2026–2027',
    schemaVersion: clean.schemaVersion || (activeSess && activeSess.version) || 1,
    customFields: clean.customFields,
    student: { ...clean.student, photoUrl: savedPhotoUrl },
    parent: { ...clean.parent, fatherPhotoUrl: savedFatherPhotoUrl, motherPhotoUrl: savedMotherPhotoUrl },
    address: clean.address,
    previousSchool: clean.previousSchool,
    payment: normalizedPayment,
    documents,
    notes: isWaitlistWindow ? 'Submitted during Waitlist Only window.' : '',
    interview: null,
    auditLog: [
      {
        id: `aud-${Date.now()}`,
        timestamp: nowIso,
        actorId: 'public-portal',
        actorName: 'Website Admission Portal',
        actorRole: 'admission_admin',
        action: initialAuditAction,
        details: initialAuditDetails,
      },
    ],
  };

  list.unshift(normalized);
  store.saveAdmissions(list);
  res.status(201).json({
    success: true,
    data: {
      id: normalized.id,
      checkoutToken: checkoutToken || undefined,
      submittedAt: normalized.submittedAt,
      sessionYear: normalized.sessionYear,
      status: normalized.status,
      submissionState: normalized.submissionState,
      student: { fullName: normalized.student.fullName, classApplying: normalized.student.classApplying },
      payment: normalized.payment,
    },
  });
});

function hasValidCheckoutAccess(record, token, phone) {
  if (!record) return false;
  if (token && record.checkoutToken) {
    const a = Buffer.from(String(token));
    const b = Buffer.from(String(record.checkoutToken));
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) return true;
  }
  const phone10 = String(phone || '').replace(/\D/g, '').slice(-10);
  if (phone10.length === 10) {
    const registered = [
      record.parent && record.parent.phone,
      record.parent && record.parent.alternatePhone,
      record.student && record.student.mobile,
    ]
      .filter(Boolean)
      .map((p) => String(p).replace(/\D/g, '').slice(-10));
    if (registered.some((p) => p.length === 10 && p === phone10)) return true;
  }
  return false;
}

// Public endpoint: load pending draft summary for payment checkout page (?appId=...&token=...)
app.get('/api/public/admissions/pending/:id', statusLookupLimiter, (req, res) => {
  const list = store.getAdmissions();
  const found = list.find(
    (item) => String(item.id || '').toLowerCase() === String(req.params.id || '').trim().toLowerCase()
  );
  if (!found) {
    return res.status(404).json({ success: false, message: 'Pending application not found.' });
  }
  const payObj = found.payment || {};
  if (['Paid', 'Free', 'Free / Waived'].includes(payObj.status) || found.status === 'Rejected') {
    return res.status(409).json({ success: false, message: 'No pending fee payment is due for this application.' });
  }
  // Require the unguessable checkout token or the registered parent phone, also for records created without a
  // token (older records, or a fee switched back to Pending): application IDs are sequential and guessable.
  if (!hasValidCheckoutAccess(found, req.query.token, req.query.phone)) {
    return res.status(403).json({
      success: false,
      message: 'Please open the payment link from your application confirmation or the Application Status Tracker.',
    });
  }
  const formCfg = store.getAdmissionFormConfig();
  const activeSess =
    (formCfg.publishedSessions && formCfg.publishedSessions[formCfg.activeSessionId]) ||
    formCfg.sessions.find((s) => s.id === formCfg.activeSessionId) ||
    formCfg.sessions[0];

  const st = found.student || {};
  const pa = found.parent || {};
  const due = payObj.status === 'Partially Paid' && Number(payObj.balanceDue) > 0 ? Number(payObj.balanceDue) : Number(payObj.amount || 0);

  res.json({
    success: true,
    data: {
      id: found.id,
      submittedAt: found.submittedAt,
      sessionYear: found.sessionYear,
      submissionState: found.submissionState,
      student: {
        fullName: st.fullName || 'Applicant',
        classApplying: st.classApplying || '',
      },
      parent: {
        fatherName: pa.fatherName || '',
        motherName: pa.motherName || '',
        phone: String(pa.phone || '').replace(/\D/g, '').slice(-10).replace(/^\d{6}/, '••••••'),
      },
      payment: {
        amount: due,
        currency: payObj.currency || 'INR',
        status: payObj.status || 'Pending',
        method: payObj.method || '',
      },
    },
    gatewayConfig: activeSess ? activeSess.submission : null,
  });
});

// Public endpoint: parent reports a fee payment (UPI UTR / office receipt) on a saved draft application.
app.post('/api/public/admissions/:id/complete-payment', publicSubmitLimiter, (req, res) => {
  const list = store.getAdmissions();
  const idx = list.findIndex(
    (item) => String(item.id || '').toLowerCase() === String(req.params.id || '').trim().toLowerCase()
  );
  if (idx === -1) {
    return res.status(404).json({ success: false, message: 'Application not found.' });
  }
  const prev = list[idx];
  const prevPay = prev.payment || {};
  if (prevPay.status === 'Paid' || prevPay.status === 'Free' || prevPay.status === 'Free / Waived') {
    return res.status(409).json({ success: false, message: 'The fee for this application is already settled.' });
  }
  if (prevPay.status === 'Verification Pending') {
    return res.status(409).json({
      success: false,
      message: 'A payment reference has already been submitted and is awaiting verification by the school office.',
    });
  }
  if (!hasValidCheckoutAccess(prev, req.body && req.body.checkoutToken, req.body && req.body.phone)) {
    return res.status(403).json({
      success: false,
      message: 'Payment verification token is missing or invalid. Please use your checkout link or Track Application Status.',
    });
  }

  const { method, reference } = req.body || {};
  const ALLOWED_METHODS = ['UPI QR', 'Manual Offline'];
  const payMethod = ALLOWED_METHODS.includes(String(method || '').trim()) ? String(method).trim() : '';
  if (!payMethod) {
    return res.status(400).json({ success: false, message: 'Please choose UPI QR or Pay at School Office.' });
  }
  const txnRef = security.str(reference, 60);
  if (payMethod === 'UPI QR' && !/^[A-Za-z0-9]{10,30}$/.test(txnRef)) {
    return res.status(400).json({ success: false, message: 'Please enter the 12-digit UPI Transaction / UTR number shown in your UPI app.' });
  }
  if (payMethod === 'Manual Offline' && txnRef.length < 3) {
    return res.status(400).json({ success: false, message: 'Please enter the receipt / challan number given by the school office.' });
  }
  const txnLower = txnRef.toLowerCase();
  const duplicateInAdmissions = list.some(
    (a, i) =>
      i !== idx &&
      a.payment &&
      [a.payment.reference, a.payment.transactionRef].some((r) => r && String(r).toLowerCase() === txnLower)
  );
  const duplicateInLedger = store
    .getPayments()
    .some((p) => p && p.reference && String(p.reference).toLowerCase() === txnLower && p.admissionId !== prev.id);
  if (duplicateInAdmissions || duplicateInLedger) {
    return res.status(409).json({ success: false, message: 'This transaction reference has already been used for another application.' });
  }

  const reportedAt = new Date().toISOString();
  const paidAmount =
    prevPay.status === 'Partially Paid' && Number(prevPay.balanceDue) > 0 ? Number(prevPay.balanceDue) : Number(prevPay.amount || 0);
  const paymentAudit = {
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 999)}`,
    timestamp: reportedAt,
    actorId: 'public-portal',
    actorName: 'Online Payment Checkout',
    actorRole: 'admission_admin',
    action: 'Payment Reported — Verification Pending',
    details: `Parent reported application fee ₹${paidAmount} via ${payMethod} (Ref: ${txnRef}). Awaiting office verification.`,
  };

  const updated = {
    ...prev,
    status: prev.status === 'Pending' ? 'New Enquiry' : prev.status,
    submissionState: 'Submitted (Payment Verification Pending)',
    payment: {
      ...prevPay,
      amount: Number(prevPay.amount || paidAmount),
      reportedAmount: paidAmount,
      currency: prevPay.currency || 'INR',
      status: 'Verification Pending',
      method: payMethod,
      reference: txnRef,
      reportedAt,
    },
    auditLog: [paymentAudit, ...(Array.isArray(prev.auditLog) ? prev.auditLog : [])],
  };

  list[idx] = updated;
  store.saveAdmissions(list);

  // Return strictly whitelisted public fields (never expose internal office adjustment/receipt metadata)
  res.json({
    success: true,
    data: {
      id: updated.id,
      status: updated.status,
      submissionState: updated.submissionState,
      payment: {
        amount: paidAmount,
        currency: updated.payment.currency,
        status: updated.payment.status,
        method: updated.payment.method,
        reference: updated.payment.reference,
        reportedAt,
      },
      studentName: (updated.student && updated.student.fullName) || 'Applicant',
      classApplying: (updated.student && updated.student.classApplying) || '',
    },
  });
});

// Public endpoint: Parent Application Status Tracker (/admission-status)
app.post('/api/public/admission-status', statusLookupLimiter, (req, res) => {
  const rawId = String((req.body && req.body.applicationId) || '').trim().toLowerCase();
  const rawPhone = String((req.body && req.body.phone) || '').replace(/\D/g, '');
  const last10 = rawPhone.slice(-10);

  if (!rawId || last10.length < 10) {
    return res.status(400).json({
      success: false,
      message: 'Please enter both your Application ID and Registered Mobile Number.',
    });
  }

  const list = store.getAdmissions();
  const matchIdx = list.findIndex((item) => {
    if (String(item.id || '').trim().toLowerCase() !== rawId) return false;
    const phones = [
      item.parent && item.parent.phone,
      item.parent && item.parent.alternatePhone,
      item.student && item.student.mobile,
    ]
      .filter(Boolean)
      .map((p) => String(p).replace(/\D/g, '').slice(-10));
    return phones.some((p) => p && p.length >= 10 && p === last10);
  });

  if (matchIdx === -1) {
    return res.status(404).json({
      success: false,
      message:
        'No matching application was found. Please double-check your Application ID and the registered mobile number.',
    });
  }

  const match = list[matchIdx];
  const maskPhone = (p) => {
    const d = String(p || '').replace(/\D/g, '');
    if (d.length < 4) return '—';
    return `+91 ••••• •${d.slice(-4)}`;
  };

  const payObj = match.payment || { amount: 0, status: 'Pending', method: '', reference: '' };
  const isFeeWaived =
    payObj.status === 'Free' ||
    payObj.status === 'Free / Waived' ||
    payObj.method === 'Waived' ||
    payObj.method === 'No Fee Required' ||
    (payObj.amount === 0 && payObj.status !== 'Pending');

  // Ensure unpaid/partially-paid records have a checkout token so the verified parent can complete payment
  let checkoutToken = '';
  if (!isFeeWaived && !['Paid', 'Verification Pending'].includes(payObj.status) && match.status !== 'Rejected') {
    if (!match.checkoutToken) {
      list[matchIdx] = { ...match, checkoutToken: crypto.randomBytes(18).toString('base64url') };
      store.saveAdmissions(list);
    }
    checkoutToken = list[matchIdx].checkoutToken;
  }

  const st = match.student || {};
  const pa = match.parent || {};

  res.json({
    success: true,
    data: {
      id: match.id,
      checkoutToken: checkoutToken || undefined,
      sessionYear: match.sessionYear || '2026–2027',
      submittedAt: match.submittedAt,
      status: match.status,
      submissionState:
        match.submissionState ||
        (isFeeWaived
          ? 'Submitted (No Fee Required)'
          : payObj.status === 'Paid'
            ? 'Submitted (Paid)'
            : payObj.status === 'Verification Pending'
              ? 'Submitted (Payment Verification Pending)'
              : 'Payment Pending'),
      student: {
        fullName: st.fullName || 'Applicant',
        classApplying: st.classApplying || '',
        dob: st.dob || '',
        gender: st.gender || '',
        photoUrl: st.photoUrl || '',
      },
      parent: {
        fatherName: pa.fatherName || '',
        motherName: pa.motherName || '',
        maskedPhone: maskPhone(pa.phone),
      },
      payment: {
        amount: payObj.amount || 0,
        status: isFeeWaived ? 'Free' : payObj.status || 'Pending',
        method: payObj.method || '',
        reference: payObj.reference || '',
        paidAt: payObj.paidAt || null,
        amountPaid: Number(payObj.amountPaid || 0),
        balanceDue: Number(payObj.balanceDue || 0),
      },
      statusText: admissionsEngine.PARENT_STATUS_TEXT[match.status] || match.status,
      remarks: match.publicRemarks || '',
      interview: match.interview || null,
      documentsCount: Array.isArray(match.documents) ? match.documents.length : 0,
    },
  });
});

/* ============================================================================
 * MODULE 6: ADMISSION FORM EDITOR & SESSION SETTINGS API (Super Admin Only)
 * (Plus read-only active session summary for Admission Monitoring)
 * ========================================================================== */

app.get('/api/admin/admission-form/summary', requireAdmissionsView, (_req, res) => {
  const cfg = store.getAdmissionFormConfig();
  const sess =
    (cfg.publishedSessions && cfg.publishedSessions[cfg.activeSessionId]) ||
    cfg.sessions.find((s) => s.id === cfg.activeSessionId) ||
    cfg.sessions[0];
  res.json({
    success: true,
    data: sess
      ? {
          id: sess.id,
          academicYear: sess.academicYear,
          applicationIdPrefix: sess.applicationIdPrefix,
          version: sess.version,
          window: sess.window,
          grades: sess.grades,
          submission: sess.submission
            ? {
                paymentEnabled: Boolean(sess.submission.paymentEnabled),
                defaultFeeAmount: Number(sess.submission.defaultFeeAmount || 0),
                paymentGateway: sess.submission.paymentGateway || 'all',
                paymentMethods: sess.submission.paymentMethods || {
                  razorpay: true,
                  upi: true,
                  qr: true,
                  manualOffline: true,
                },
              }
            : undefined,
        }
      : null,
  });
});

// Super Admin ONLY: instant master toggle & payment settings sync
app.patch('/api/admin/admission-form/sessions/:sessionId/payment-settings', requireSuperAdmin, (req, res) => {
  const cfg = store.getAdmissionFormConfig();
  const idx = cfg.sessions.findIndex((s) => s.id === req.params.sessionId);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Session not found.' });

  const now = new Date().toISOString();
  const patch = req.body || {};
  const target = cfg.sessions[idx];
  const nextSubmission = {
    ...target.submission,
    ...(patch.paymentEnabled !== undefined ? { paymentEnabled: Boolean(patch.paymentEnabled) } : {}),
    ...(patch.defaultFeeAmount !== undefined
      ? { defaultFeeAmount: Math.max(0, Number(patch.defaultFeeAmount) || 0) }
      : {}),
    ...(patch.paymentGateway !== undefined ? { paymentGateway: patch.paymentGateway } : {}),
    ...(patch.paymentMethods !== undefined ? { paymentMethods: patch.paymentMethods } : {}),
    ...(patch.upiId !== undefined ? { upiId: String(patch.upiId || '').trim() } : {}),
    ...(patch.paymentInstructions !== undefined
      ? { paymentInstructions: String(patch.paymentInstructions || '') }
      : {}),
  };

  cfg.sessions[idx] = {
    ...target,
    submission: nextSubmission,
    lastSavedAt: now,
  };

  // Sync directly to published snapshot when requested (or when session is currently live)
  if (patch.publishLive !== false) {
    cfg.publishedSessions = cfg.publishedSessions || {};
    const existingPub = cfg.publishedSessions[target.id] || JSON.parse(JSON.stringify(cfg.sessions[idx]));
    cfg.publishedSessions[target.id] = {
      ...existingPub,
      submission: JSON.parse(JSON.stringify(nextSubmission)),
      lastSavedAt: now,
      lastPublishedAt: now,
    };
    cfg.sessions[idx].schemaStatus = 'Published';
    cfg.sessions[idx].lastPublishedAt = now;
  }

  store.saveAdmissionFormConfig(cfg);
  auditLog.record(req, {
    action: 'Admission Payment Settings Updated',
    module: 'settings',
    target: target.academicYear || target.id,
    details: `Payment enabled: ${nextSubmission.paymentEnabled ? 'Yes' : 'No'}, default fee: ₹${nextSubmission.defaultFeeAmount}.`,
  });
  res.json({ success: true, data: cfg });
});

// Admissions Open / Waitlist / Closed applies to the live site at once (other unpublished edits stay in the draft)
app.patch('/api/admin/admission-form/sessions/:sessionId/window-status', requireSuperAdmin, (req, res) => {
  const cfg = store.getAdmissionFormConfig();
  const idx = cfg.sessions.findIndex((x) => x.id === req.params.sessionId);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Session not found.' });
  const b = req.body || {};
  if (!['open', 'waitlist', 'closed'].includes(b.status)) {
    return res.status(400).json({ success: false, message: 'Status must be open, waitlist or closed.' });
  }
  const now = new Date().toISOString();
  const target = cfg.sessions[idx];
  const windowPatch = { status: b.status };
  if (typeof b.closedBannerMessage === 'string') windowPatch.closedBannerMessage = b.closedBannerMessage.slice(0, 600);
  cfg.sessions[idx] = { ...target, window: { ...(target.window || {}), ...windowPatch }, lastSavedAt: now };
  cfg.publishedSessions = cfg.publishedSessions || {};
  const pub = cfg.publishedSessions[target.id];
  if (pub) {
    cfg.publishedSessions[target.id] = { ...pub, window: { ...(pub.window || {}), ...windowPatch }, lastPublishedAt: now };
  } else {
    // never published: publish this session as it stands so the status reaches the public site
    cfg.publishedSessions[target.id] = { ...JSON.parse(JSON.stringify(cfg.sessions[idx])), lastPublishedAt: now };
  }
  store.saveAdmissionFormConfig(cfg);
  auditLog.record(req, {
    action: 'Admissions Status Changed',
    module: 'settings',
    target: target.academicYear || target.id,
    details: `Admissions set to ${b.status.toUpperCase()} for ${target.academicYear || target.id} (live).`,
  });
  res.json({ success: true, data: cfg });
});

app.get('/api/admin/admission-form', requireSuperAdmin, (_req, res) => {
  res.json({ success: true, data: store.getAdmissionFormConfig() });
});

app.post('/api/admin/admission-form/sessions', requireSuperAdmin, (req, res) => {
  const cfg = store.getAdmissionFormConfig();
  const { academicYear, applicationIdPrefix, cloneFromSessionId } = req.body || {};
  if (!academicYear || !String(academicYear).trim()) {
    return res.status(400).json({ success: false, message: 'Academic year label is required.' });
  }
  const cleanYear = String(academicYear).trim();
  const id = `sess-${cleanYear.replace(/[^0-9a-zA-Z]+/g, '-').toLowerCase()}-${Date.now().toString().slice(-4)}`;
  const prefix =
    (applicationIdPrefix && String(applicationIdPrefix).trim()) ||
    `CMS-${cleanYear.slice(0, 4)}-`;

  const source = cloneFromSessionId
    ? cfg.sessions.find((s) => s.id === cloneFromSessionId)
    : null;

  const created = source
    ? {
        ...JSON.parse(JSON.stringify(source)),
        id,
        academicYear: cleanYear,
        applicationIdPrefix: prefix,
        nextSequenceNumber: 1,
        version: 1,
        schemaStatus: 'Draft',
        lastSavedAt: new Date().toISOString(),
        lastPublishedAt: undefined,
        header: {
          ...source.header,
          subtitle: `Academic Session ${cleanYear}`,
        },
      }
    : store.createDefaultAdmissionSession(cleanYear, id, prefix, false);

  cfg.sessions.push(created);
  store.saveAdmissionFormConfig(cfg);
  auditLog.record(req, {
    action: 'Admission Session Created',
    module: 'settings',
    target: created.academicYear,
    details: `Created admission session "${created.academicYear}" (${created.id}).`,
  });
  res.status(201).json({ success: true, data: cfg, createdSessionId: created.id });
});

/**
 * Two Super Admins editing the same form on different computers must not silently overwrite each other.
 * The editor sends back the lastSavedAt it loaded; if the server copy changed since, refuse with 409.
 */
function formEditConflict(current, incoming) {
  const base = incoming && incoming.lastSavedAt;
  return Boolean(base && current.lastSavedAt && String(base) !== String(current.lastSavedAt));
}
const FORM_CONFLICT_MESSAGE =
  'Someone else saved this admission form a moment ago. Reload the page to see their changes, then make yours again.';
/** Fields the server owns: the application counter keeps counting while the form is being edited. */
function keepServerFormFields(prev) {
  return {
    id: prev.id,
    nextSequenceNumber: Math.max(1, Number(prev.nextSequenceNumber || 1)),
  };
}

app.put('/api/admin/admission-form/sessions/:sessionId/draft', requireSuperAdmin, (req, res) => {
  const cfg = store.getAdmissionFormConfig();
  const idx = cfg.sessions.findIndex((s) => s.id === req.params.sessionId);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Session not found.' });
  if (formEditConflict(cfg.sessions[idx], req.body)) {
    return res.status(409).json({ success: false, code: 'EDIT_CONFLICT', message: FORM_CONFLICT_MESSAGE });
  }
  const now = new Date().toISOString();
  cfg.sessions[idx] = {
    ...cfg.sessions[idx],
    ...req.body,
    ...keepServerFormFields(cfg.sessions[idx]),
    version: cfg.sessions[idx].version,
    lastPublishedAt: cfg.sessions[idx].lastPublishedAt,
    schemaStatus: 'Draft',
    lastSavedAt: now,
  };
  store.saveAdmissionFormConfig(cfg);
  res.json({ success: true, data: cfg });
});

app.post('/api/admin/admission-form/sessions/:sessionId/publish', requireSuperAdmin, (req, res) => {
  const cfg = store.getAdmissionFormConfig();
  const idx = cfg.sessions.findIndex((s) => s.id === req.params.sessionId);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Session not found.' });

  const now = new Date().toISOString();
  const prev = cfg.sessions[idx];
  const incoming = req.body && req.body.session ? req.body.session : req.body || {};
  if (formEditConflict(prev, incoming)) {
    return res.status(409).json({ success: false, code: 'EDIT_CONFLICT', message: FORM_CONFLICT_MESSAGE });
  }
  const nextVersion = prev.lastPublishedAt ? Number(prev.version || 1) + 1 : Number(prev.version || 1);
  const publishedSession = {
    ...prev,
    ...incoming,
    ...keepServerFormFields(prev),
    version: nextVersion,
    schemaStatus: 'Published',
    lastSavedAt: now,
    lastPublishedAt: now,
  };
  cfg.sessions[idx] = publishedSession;
  cfg.publishedSessions = cfg.publishedSessions || {};
  cfg.publishedSessions[prev.id] = JSON.parse(JSON.stringify(publishedSession));
  cfg.versionHistory = cfg.versionHistory || [];
  cfg.versionHistory.unshift({
    snapshotId: `${prev.id}@v${nextVersion}`,
    sessionId: prev.id,
    academicYear: publishedSession.academicYear,
    version: nextVersion,
    publishedAt: now,
    session: JSON.parse(JSON.stringify(publishedSession)),
  });
  // Cap version history to prevent unbounded JSON file growth
  if (cfg.versionHistory.length > 25) cfg.versionHistory.length = 25;
  if (req.body && req.body.setAsActive) {
    cfg.activeSessionId = prev.id;
  }
  store.saveAdmissionFormConfig(cfg);
  auditLog.record(req, {
    action: 'Admission Form Published',
    module: 'settings',
    target: `${publishedSession.academicYear} (v${nextVersion})`,
    details: `Published admission form schema version ${nextVersion}.`,
  });
  res.json({ success: true, data: cfg });
});

app.post('/api/admin/admission-form/sessions/:sessionId/activate', requireSuperAdmin, (req, res) => {
  const cfg = store.getAdmissionFormConfig();
  const target = cfg.sessions.find((s) => s.id === req.params.sessionId);
  if (!target) return res.status(404).json({ success: false, message: 'Session not found.' });
  cfg.activeSessionId = target.id;
  cfg.publishedSessions = cfg.publishedSessions || {};
  // Ensure there is a published snapshot when activating so public page immediately reflects it
  if (!cfg.publishedSessions[target.id]) {
    const now = new Date().toISOString();
    target.schemaStatus = 'Published';
    target.lastPublishedAt = now;
    cfg.publishedSessions[target.id] = JSON.parse(JSON.stringify(target));
  }
  store.saveAdmissionFormConfig(cfg);
  auditLog.record(req, {
    action: 'Active Admission Session Changed',
    module: 'settings',
    target: target.academicYear,
    details: `Set "${target.academicYear}" as the active admission session.`,
  });
  res.json({ success: true, data: cfg });
});

app.post('/api/admin/admission-form/sessions/:sessionId/reset', requireSuperAdmin, (req, res) => {
  const cfg = store.getAdmissionFormConfig();
  const idx = cfg.sessions.findIndex((s) => s.id === req.params.sessionId);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Session not found.' });
  const current = cfg.sessions[idx];
  const fresh = store.createDefaultAdmissionSession(
    current.academicYear,
    current.id,
    current.applicationIdPrefix,
    false
  );
  fresh.version = current.version;
  fresh.nextSequenceNumber = current.nextSequenceNumber;
  fresh.lastSavedAt = new Date().toISOString();
  cfg.sessions[idx] = fresh;
  store.saveAdmissionFormConfig(cfg);
  auditLog.record(req, {
    action: 'Admission Form Reset',
    module: 'settings',
    target: current.academicYear,
    details: `Reset admission form fields to defaults for ${current.academicYear}.`,
  });
  res.json({ success: true, data: cfg });
});

app.delete('/api/admin/admission-form/sessions/:sessionId', requireSuperAdmin, (req, res) => {
  const cfg = store.getAdmissionFormConfig();
  if (cfg.activeSessionId === req.params.sessionId) {
    return res.status(400).json({ success: false, message: 'Cannot delete the currently active academic session.' });
  }
  cfg.sessions = cfg.sessions.filter((s) => s.id !== req.params.sessionId);
  if (cfg.publishedSessions) delete cfg.publishedSessions[req.params.sessionId];
  store.saveAdmissionFormConfig(cfg);
  auditLog.record(req, {
    action: 'Admission Session Deleted',
    module: 'settings',
    target: req.params.sessionId,
    details: `Deleted admission session ${req.params.sessionId}.`,
  });
  res.json({ success: true, data: cfg });
});

// Public endpoint consumed by admissions.html to render the active published admission form
app.get('/api/public/admission-form', (_req, res) => {
  const cfg = store.getAdmissionFormConfig();
  const activeSession =
    (cfg.publishedSessions && cfg.publishedSessions[cfg.activeSessionId]) ||
    (Array.isArray(cfg.sessions) && cfg.sessions.find((s) => s.id === cfg.activeSessionId)) ||
    (Array.isArray(cfg.sessions) && cfg.sessions[0]) ||
    null;

  if (!activeSession) {
    return res.status(503).json({ success: false, message: 'Admission form is currently unavailable.' });
  }

  const today = todayIST();
  const win = activeSession.window || { status: 'open' };
  let effectiveWindowStatus = win.status || 'open';
  if (effectiveWindowStatus === 'open') {
    if (win.startDate && today < win.startDate) {
      effectiveWindowStatus = 'closed';
    } else if (win.closingDate && today > win.closingDate) {
      effectiveWindowStatus = 'closed';
    }
  }

  // Compute current application counts per grade for seat availability hints
  const admissions = store.getAdmissions();
  const countsByGrade = {};
  admissions.forEach((a) => {
    const g = a.student && a.student.classApplying;
    if (g && a.status !== 'Rejected') {
      countsByGrade[g] = (countsByGrade[g] || 0) + 1;
    }
  });

  // Omit internal counters (nextSequenceNumber) and edit metadata from public response
  const { nextSequenceNumber: _omitSeq, lastSavedAt: _omitSaved, ...publicSession } = activeSession;

  res.json({
    success: true,
    session: publicSession,
    effectiveWindowStatus,
    countsByGrade,
  });
});

/* ============================================================================
 * MODULE 2: WEB CONTROL (VISUAL PAGE BUILDER) API
 * ========================================================================== */

function isValidPageSlug(slug) {
  return typeof slug === 'string' && /^[a-z0-9-]{1,64}$/.test(slug) && security.isSafeKey(slug);
}

function sanitizePageBlocks(blocks) {
  if (!Array.isArray(blocks)) return [];
  return blocks.slice(0, 100).map((b) => {
    if (!b || typeof b !== 'object') return b;
    const next = { ...b };
    if (next.content && typeof next.content === 'object') {
      const c = { ...next.content };
      if (typeof c.videoUrl === 'string' && c.videoUrl.trim()) {
        c.videoUrl = security.safeEmbedUrl(c.videoUrl) || '';
      }
      if (typeof c.ctaHref === 'string' && c.ctaHref.trim()) {
        c.ctaHref = security.safeUrl(c.ctaHref, { allowHttp: true, allowMailtoTel: true }) || '#';
      }
      if (typeof c.imageUrl === 'string' && c.imageUrl.trim()) {
        c.imageUrl = security.safeUrl(c.imageUrl) || '';
      }
      next.content = c;
    }
    if (next.style && typeof next.style === 'object' && typeof next.style.backgroundImage === 'string' && next.style.backgroundImage.trim()) {
      next.style = { ...next.style, backgroundImage: security.safeUrl(next.style.backgroundImage) || '' };
    }
    return next;
  });
}

app.get('/api/admin/pages', requireSuperAdmin, (_req, res) => {
  res.json({ success: true, data: store.getPages() });
});

app.get('/api/admin/pages/:slug', requireSuperAdmin, (req, res) => {
  const slug = req.params.slug;
  if (!isValidPageSlug(slug)) return res.status(400).json({ success: false, message: 'Invalid page slug.' });
  const pages = store.getPages();
  const page = Object.prototype.hasOwnProperty.call(pages, slug) ? pages[slug] : null;
  if (!page) return res.status(404).json({ success: false, message: 'Page not found.' });
  res.json({ success: true, data: page });
});

app.put('/api/admin/pages/:slug', requireSuperAdmin, (req, res) => {
  const slug = req.params.slug;
  if (!isValidPageSlug(slug)) return res.status(400).json({ success: false, message: 'Invalid page slug.' });
  const pages = store.getPages();
  const existing = Object.prototype.hasOwnProperty.call(pages, slug)
    ? pages[slug]
    : { slug, title: slug, route: `/${slug}.html` };
  const now = new Date().toISOString();
  const cleanBlocks = Array.isArray(req.body.blocks) ? sanitizePageBlocks(req.body.blocks) : existing.blocks || [];
  const nextPage = {
    ...existing,
    title: req.body.title !== undefined ? security.str(req.body.title, 120) : existing.title,
    route: existing.route || `/${slug}.html`,
    blocks: cleanBlocks,
    slug,
    lastSavedAt: now,
    status: req.body.status === 'Published' ? 'Published' : 'Draft',
  };
  pages[slug] = nextPage;
  store.savePages(pages);
  auditLog.record(req, { action: 'Page Draft Saved', module: 'content', target: slug, details: `Saved draft layout for "${nextPage.title || slug}".` });
  res.json({ success: true, data: nextPage });
});

app.post('/api/admin/pages/:slug/publish', requireSuperAdmin, (req, res) => {
  const slug = req.params.slug;
  if (!isValidPageSlug(slug)) return res.status(400).json({ success: false, message: 'Invalid page slug.' });
  const pages = store.getPages();
  const existing = Object.prototype.hasOwnProperty.call(pages, slug)
    ? pages[slug]
    : { slug, title: slug, route: `/${slug}.html` };
  const now = new Date().toISOString();
  const cleanBlocks = Array.isArray(req.body.blocks) ? sanitizePageBlocks(req.body.blocks) : existing.blocks || [];
  const nextPage = {
    ...existing,
    title: req.body.title !== undefined ? security.str(req.body.title, 120) : existing.title,
    route: existing.route || `/${slug}.html`,
    slug,
    blocks: cleanBlocks,
    publishedBlocks: cleanBlocks,
    lastSavedAt: now,
    lastPublishedAt: now,
    status: 'Published',
  };
  pages[slug] = nextPage;
  store.savePages(pages);
  auditLog.record(req, { action: 'Page Published', module: 'content', target: slug, details: `Published page layout for "${nextPage.title || slug}".` });
  res.json({ success: true, data: nextPage });
});

/* ============================================================================
 * MODULE 3: MEDIA MANAGER API
 * ========================================================================== */

app.get('/api/admin/media', requireSuperAdmin, (_req, res) => {
  const media = store.getMedia();
  const pages = store.getPages();
  const news = store.getNews();
  res.json({ success: true, data: store.computeMediaUsage(media, pages, news) });
});

app.post('/api/admin/media/upload', requireSuperAdmin, (req, res) => {
  upload.array('files', 15)(req, res, async (err) => {
    try {
      if (err) {
        return res.status(400).json({ success: false, message: err.message || 'Upload failed.' });
      }
      const files = req.files || [];
      if (!files.length) {
        return res.status(400).json({ success: false, message: 'No files received.' });
      }

      const category = security.str(req.body.category, 60) || 'Campus';
      const showOnWebsite = req.body.showOnWebsite !== 'false';
      const customTitle = security.str(req.body.title, 120);
      const customAlt = security.str(req.body.altText, 200);

      // Verify real magic bytes on every uploaded file and force safe extensions (blocks spoofed HTML/SVG XSS)
      const verifiedFiles = [];
      const cleanupPaths = [];
      for (const file of files) {
        const sniffed = security.sniffFileOnDisk(file.path);
        if (!sniffed || !['image', 'video'].includes(sniffed.kind)) {
          cleanupPaths.push(file.path);
          continue;
        }
        const safeBase = path
          .basename(file.originalname || 'media', path.extname(file.originalname || ''))
          .replace(/[^a-zA-Z0-9-_]/g, '-')
          .slice(0, 48);

        if (sniffed.kind === 'image') {
          try {
            const rawBuf = fs.readFileSync(file.path);
            const optimized = await images.optimizeImage(rawBuf, sniffed.ext);
            const finalName = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}-${safeBase}.${optimized.ext}`;
            fs.writeFileSync(path.join(UPLOADS_DIR, finalName), optimized.buffer);
            cleanupPaths.push(file.path);
            verifiedFiles.push({
              fileName: finalName,
              mime: optimized.mime,
              size: optimized.buffer.length,
              isVideo: false,
              baseTitle: safeBase.replace(/[-_]+/g, ' '),
            });
          } catch {
            cleanupPaths.push(file.path);
          }
        } else {
          const finalName = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}-${safeBase}.${sniffed.ext}`;
          const destPath = path.join(UPLOADS_DIR, finalName);
          fs.renameSync(file.path, destPath);
          verifiedFiles.push({
            fileName: finalName,
            mime: sniffed.mime,
            size: file.size,
            isVideo: true,
            baseTitle: safeBase.replace(/[-_]+/g, ' '),
          });
        }
      }

      for (const p of cleanupPaths) {
        try { if (fs.existsSync(p)) fs.unlinkSync(p); } catch { /* ignore */ }
      }

      if (!verifiedFiles.length) {
        return res.status(400).json({
          success: false,
          message: 'No valid JPG, PNG, WEBP, MP4, or WEBM files were received.',
        });
      }

      const list = store.getMedia();
      const created = verifiedFiles.map((vf, index) => {
        const url = `/uploads/${vf.fileName}`;
        return {
          id: `med-${Date.now()}-${index}`,
          title: verifiedFiles.length === 1 && customTitle ? customTitle : vf.baseTitle,
          altText: verifiedFiles.length === 1 && customAlt ? customAlt : vf.baseTitle,
          caption: '',
          type: vf.isVideo ? 'video' : 'image',
          source: 'local',
          url,
          thumbnailUrl: vf.isVideo ? '/assets/homepage-hero-school.png' : url,
          mimeType: vf.mime,
          size: vf.size,
          category,
          showOnWebsite,
          uploadedAt: new Date().toISOString(),
        };
      });

      const nextList = [...created, ...list];
      store.saveMedia(nextList);
      auditLog.record(req, {
        action: 'Media Uploaded',
        module: 'content',
        target: `${created.length} file(s)`,
        details: `Uploaded ${created.map((c) => c.title).slice(0, 3).join(', ')}.`,
      });
      const enriched = store.computeMediaUsage(created, store.getPages(), store.getNews());
      res.status(201).json({ success: true, data: enriched });
    } catch (uploadErr) {
      console.error('Media upload failed:', uploadErr);
      if (!res.headersSent) {
        res.status(500).json({ success: false, message: 'Media upload failed. Please try again.' });
      }
    }
  });
});

app.post('/api/admin/media/external', requireSuperAdmin, (req, res) => {
  const { title, altText, caption, url, embedUrl, thumbnailUrl, source, category, showOnWebsite } = req.body || {};
  const cleanUrl = security.safeUrl(url, { allowHttp: false });
  const cleanEmbed = security.safeEmbedUrl(embedUrl || url);
  if (!cleanUrl || !cleanEmbed) {
    return res.status(400).json({
      success: false,
      message: 'Enter a valid HTTPS YouTube or Vimeo video link.',
    });
  }
  const cleanThumb = security.safeUrl(thumbnailUrl) || '/assets/homepage-hero-school.png';
  const cleanTitle = security.str(title, 120) || 'External School Video';
  const cleanSource = ['youtube', 'vimeo'].includes(source) ? source : cleanEmbed.includes('vimeo') ? 'vimeo' : 'youtube';

  const list = store.getMedia();
  const created = {
    id: `med-${Date.now()}`,
    title: cleanTitle,
    altText: security.str(altText, 200) || cleanTitle,
    caption: security.str(caption, 400),
    type: 'video',
    source: cleanSource,
    url: cleanUrl,
    embedUrl: cleanEmbed,
    thumbnailUrl: cleanThumb,
    mimeType: `video/${cleanSource}`,
    size: 0,
    category: security.str(category, 60) || 'Events',
    showOnWebsite: showOnWebsite !== false,
    uploadedAt: new Date().toISOString(),
  };
  list.unshift(created);
  store.saveMedia(list);
  auditLog.record(req, { action: 'External Video Added', module: 'content', target: created.title, details: `Added ${cleanSource} video.` });
  const [enriched] = store.computeMediaUsage([created], store.getPages(), store.getNews());
  res.status(201).json({ success: true, data: enriched });
});

app.patch('/api/admin/media/:id', requireSuperAdmin, (req, res) => {
  const list = store.getMedia();
  const idx = list.findIndex((m) => m.id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Media asset not found.' });
  const { title, altText, caption, category, showOnWebsite } = req.body || {};
  list[idx] = {
    ...list[idx],
    ...(title !== undefined ? { title: security.str(title, 120) } : {}),
    ...(altText !== undefined ? { altText: security.str(altText, 200) } : {}),
    ...(caption !== undefined ? { caption: security.str(caption, 400) } : {}),
    ...(category !== undefined ? { category: security.str(category, 60) } : {}),
    ...(showOnWebsite !== undefined ? { showOnWebsite: Boolean(showOnWebsite) } : {}),
  };
  store.saveMedia(list);
  const [enriched] = store.computeMediaUsage([list[idx]], store.getPages(), store.getNews());
  res.json({ success: true, data: enriched });
});

function removeLocalUpload(asset) {
  if (asset && asset.url && asset.url.startsWith('/uploads/')) {
    if (images.urlInUse(store, asset.url)) return;
    const filePath = path.join(UPLOADS_DIR, path.basename(asset.url));
    cloudSync.forget(filePath);
    if (fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch (e) {
        console.warn('Could not unlink uploaded file:', e.message);
      }
    }
  }
}

app.delete('/api/admin/media/:id', requireSuperAdmin, (req, res) => {
  const list = store.getMedia();
  const target = list.find((m) => m.id === req.params.id);
  if (!target) return res.status(404).json({ success: false, message: 'Media asset not found.' });
  store.saveMedia(list.filter((m) => m.id !== req.params.id));
  removeLocalUpload(target);
  auditLog.record(req, { action: 'Media Deleted', module: 'content', target: target.title || target.id, details: `Removed media asset "${target.title || target.id}".` });
  res.json({ success: true });
});

app.post('/api/admin/media/bulk-delete', requireSuperAdmin, (req, res) => {
  const ids = Array.isArray(req.body && req.body.ids) ? req.body.ids : [];
  const idSet = new Set(ids);
  const list = store.getMedia();
  const removed = list.filter((m) => idSet.has(m.id));
  store.saveMedia(list.filter((m) => !idSet.has(m.id)));
  removed.forEach((m) => removeLocalUpload(m));
  if (removed.length > 0) {
    auditLog.record(req, { action: 'Media Bulk Deleted', module: 'content', target: `${removed.length} asset(s)`, details: `Deleted ${removed.length} media asset(s).` });
  }
  res.json({ success: true, deletedCount: removed.length });
});

/* ============================================================================
 * MODULE 4: NEWS & ANNOUNCEMENTS API
 * ========================================================================== */

app.get('/api/admin/news', requireContentAccess, (_req, res) => {
  res.json({ success: true, data: store.getNews() });
});

function newsSlug(raw, list, selfId) {
  const base =
    String(raw || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || `post-${Date.now()}`;
  let slug = base;
  let n = 2;
  while (list.some((p) => p.slug === slug && p.id !== selfId)) slug = `${base}-${n++}`;
  return slug;
}

app.post('/api/admin/news', requireContentAccess, (req, res) => {
  const list = store.getNews();
  const payload = cleanNewsPayload(req.body || {}, true);
  if (!payload.title) {
    return res.status(400).json({ success: false, message: 'Headline title is required.' });
  }
  const item = {
    id: `news-${Date.now()}`,
    ...payload,
    slug: newsSlug(payload.slug || payload.title, list),
    author: security.str(req.body.author, 120) || req.adminUser || 'Administrator',
    updatedAt: new Date().toISOString(),
  };
  list.unshift(item);
  store.saveNews(list);
  auditLog.record(req, { action: 'News Post Created', module: 'content', target: item.title, details: `Status: ${item.status}.` });
  res.status(201).json({ success: true, data: item });
});

app.patch('/api/admin/news/:id', requireContentAccess, (req, res) => {
  const list = store.getNews();
  const idx = list.findIndex((n) => n.id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'News post not found.' });
  const patch = cleanNewsPayload(req.body || {}, false);
  if (patch.title !== undefined && !patch.title) {
    return res.status(400).json({ success: false, message: 'Headline title cannot be empty.' });
  }
  if (patch.slug !== undefined) patch.slug = newsSlug(patch.slug || list[idx].title, list, list[idx].id);
  const oldCover = list[idx].coverImage;
  list[idx] = {
    ...list[idx],
    ...patch,
    id: list[idx].id,
    updatedAt: new Date().toISOString(),
  };
  store.saveNews(list);
  if (oldCover && oldCover !== list[idx].coverImage) images.releaseContentImage(store, UPLOADS_DIR, oldCover);
  auditLog.record(req, { action: 'News Post Updated', module: 'content', target: list[idx].title, details: `Status: ${list[idx].status}.` });
  res.json({ success: true, data: list[idx] });
});

app.delete('/api/admin/news/:id', requireContentAccess, (req, res) => {
  const list = store.getNews();
  const target = list.find((n) => n.id === req.params.id);
  if (!target) {
    return res.status(404).json({ success: false, message: 'News post not found.' });
  }
  store.saveNews(list.filter((n) => n.id !== req.params.id));
  if (target.coverImage) images.releaseContentImage(store, UPLOADS_DIR, target.coverImage);
  auditLog.record(req, { action: 'News Post Deleted', module: 'content', target: target.title, details: 'Deleted news post.' });
  res.json({ success: true });
});

/* ============================================================================
 * MODULE 5: SOCIAL MEDIA & INTEGRATIONS API
 * ========================================================================== */

app.get('/api/admin/social-links', requireSuperAdmin, (_req, res) => {
  res.json({ success: true, data: store.getSocial() });
});

app.put('/api/admin/social-links', requireSuperAdmin, (req, res) => {
  const current = store.getSocial();
  const body = req.body || {};
  const next = { ...current };

  if (body.platforms && typeof body.platforms === 'object') {
    const cleanPlatforms = { ...(current.platforms || {}) };
    for (const key of ['facebook', 'instagram', 'youtube', 'whatsapp', 'twitter', 'linkedin']) {
      if (!body.platforms[key] || typeof body.platforms[key] !== 'object') continue;
      const incoming = body.platforms[key];
      const rawUrl = security.str(incoming.url, 500);
      const validUrl = rawUrl ? security.safeUrl(rawUrl, { allowHttp: true, allowMailtoTel: true }) : '';
      if (rawUrl && !validUrl) {
        return res.status(400).json({
          success: false,
          message: `Invalid ${key} URL. Use an https:// link (or leave blank).`,
        });
      }
      cleanPlatforms[key] = {
        ...(cleanPlatforms[key] || {}),
        url: validUrl,
        enabled: Boolean(incoming.enabled),
        ...(incoming.label !== undefined ? { label: security.str(incoming.label, 80) } : {}),
        ...(incoming.number !== undefined ? { number: security.str(incoming.number, 30) } : {}),
        ...(incoming.defaultMessage !== undefined ? { defaultMessage: security.str(incoming.defaultMessage, 300) } : {}),
        ...(key === 'instagram' && incoming.embedCode !== undefined
          ? { embedCode: security.safeUrl(incoming.embedCode, { allowHttp: false }) || '' }
          : {}),
      };
    }
    next.platforms = cleanPlatforms;
  }

  if (Array.isArray(body.customLinks)) {
    const cleanedLinks = [];
    for (const item of body.customLinks.slice(0, 20)) {
      if (!item || typeof item !== 'object') continue;
      const rawUrl = security.str(item.url, 500);
      const validUrl = rawUrl ? security.safeUrl(rawUrl, { allowHttp: true, allowMailtoTel: true }) : '';
      if (rawUrl && !validUrl) {
        return res.status(400).json({
          success: false,
          message: `Invalid custom link URL "${rawUrl.slice(0, 60)}". Only https://, http://, mailto:, tel:, or site paths are allowed.`,
        });
      }
      cleanedLinks.push({
        id: security.str(item.id, 60) || `link-${Date.now()}-${cleanedLinks.length}`,
        label: security.str(item.label, 80) || 'Link',
        url: validUrl,
        enabled: item.enabled !== false,
      });
    }
    next.customLinks = cleanedLinks;
  }

  next.updatedAt = new Date().toISOString();
  store.saveSocial(next);
  auditLog.record(req, { action: 'Social Links Updated', module: 'settings', target: 'Social media & integrations', details: 'Saved social links.' });
  res.json({ success: true, data: next });
});

/* ============================================================================
 * SITE SETTINGS (maintenance mode, school contact details, banner) — Super Admin
 * ========================================================================== */

app.get('/api/admin/settings', requireSuperAdmin, (_req, res) => {
  res.json({ success: true, data: settingsStore.get() });
});

app.put('/api/admin/settings', requireSuperAdmin, (req, res) => {
  const current = settingsStore.get();
  const result = cleanSettings(req.body || {}, current);
  if (result.error) return res.status(400).json({ success: false, message: result.error });
  const next = { ...result.value, updatedAt: new Date().toISOString(), updatedBy: req.adminUser };
  settingsStore.save(next);
  auditLog.record(req, {
    action: 'Site Settings Updated',
    module: 'settings',
    target: 'Site settings',
    details: next.maintenance.enabled !== current.maintenance.enabled
      ? `Maintenance mode turned ${next.maintenance.enabled ? 'ON' : 'OFF'}.`
      : next.admissionsPage.enabled !== current.admissionsPage.enabled
        ? `Admissions page ${next.admissionsPage.enabled ? 'shown to the public' : 'hidden from the public'}.`
        : 'Saved site settings.',
  });
  res.json({ success: true, data: next });
});

/* Careers, payments ledger, Life at CMS & content picture uploads */
registerSmartAdminRoutes(app, { store, requireSuperAdmin, makeAuditEntry, auditLog });
registerContentRoutes(app, { store, requireContentAccess, makeAuditEntry, auditLog, uploadsDir: UPLOADS_DIR });

/* ============================================================================
 * PUBLIC CMS BRIDGE ENDPOINT (Consumed by live website pages)
 * ========================================================================== */

app.get('/api/public/cms-config', (_req, res) => {
  const today = todayIST();
  const social = store.getSocial();
  const news = store.getNews().filter((post) => {
    if (post.status !== 'Published' && post.status !== 'Scheduled') return false;
    if (post.publishDate && post.publishDate > today) return false;
    if (post.expiryDate && post.expiryDate < today) return false;
    return true;
  });
  const media = store.getMedia().filter((m) => m.showOnWebsite);
  // Expose ONLY published pages and their publishedBlocks — never unpublished drafts
  const rawPages = store.getPages();
  const publishedPages = {};
  for (const [slug, pg] of Object.entries(rawPages || {})) {
    if (!pg || pg.status !== 'Published') continue;
    publishedPages[slug] = {
      slug: pg.slug || slug,
      title: pg.title || slug,
      route: pg.route || `/${slug}.html`,
      blocks: Array.isArray(pg.publishedBlocks) ? pg.publishedBlocks : Array.isArray(pg.blocks) ? pg.blocks : [],
      lastPublishedAt: pg.lastPublishedAt || null,
    };
  }
  res.json({
    success: true,
    social,
    tickerNews: news.filter((p) => p.pinToTicker),
    featuredNews: news.filter((p) => p.featured).slice(0, 4),
    publishedNews: news,
    media,
    pages: publishedPages,
    settings: (() => {
      const cur = settingsStore.get();
      const pub = publicSettings(cur);
      // Hide Admissions links only when Site Settings closes the page. The Admission Form Editor's "Closed"
      // keeps the page and its links, and shows a closed notice in place of the form (script.js).
      pub.admissionsPage = { enabled: !admissionsClosedReason(cur) };
      return pub;
    })(),
  });
});

/* ============================================================================
 * MODULE 9: DYNAMIC PAYMENT GATEWAY INTEGRATIONS (Super Admin Only) + AUDIT LOG
 * ========================================================================== */

app.get('/api/admin/audit-log', requireSuperAdmin, (req, res) => {
  const eligibleOnly =
    req.query.eligibleOnly === '1' ||
    req.query.eligibleOnly === 'true' ||
    Number(req.query.olderThanMonths) >= retention.AUDIT_LOG_RETENTION_MONTHS;
  const result = auditLog.query({
    q: req.query.q,
    module: req.query.module,
    actor: req.query.actor,
    from: req.query.from,
    to: req.query.to,
    limit: req.query.limit,
    eligibleOnly,
  });
  res.json({ success: true, data: result });
});

app.post('/api/admin/audit-log/cleanup', requireSuperAdmin, (req, res) => {
  const body = req.body || {};
  const mode = body.mode === 'selected' || Array.isArray(body.ids) ? 'selected' : 'all_eligible';
  const result = auditLog.purgeEligible({
    ids: mode === 'selected' ? (Array.isArray(body.ids) ? body.ids : []) : undefined,
  });
  if (result.error) {
    return res.status(result.status || 400).json({ success: false, message: result.error });
  }
  if (result.deletedCount > 0) {
    auditLog.record(req, {
      action: 'Manual Audit Log Cleanup',
      module: 'retention',
      target: `${result.deletedCount} audit log(s)`,
      details: `${req.adminUser || 'Super Admin'} permanently deleted ${result.deletedCount} audit log record(s) older than ${retention.AUDIT_LOG_RETENTION_MONTHS} months (${mode === 'selected' ? 'manual selection' : 'all eligible'}).`,
    });
  }
  const latest = auditLog.query({ limit: 1 });
  res.json({
    success: true,
    data: {
      deletedCount: result.deletedCount,
      deletedIds: result.deletedIds,
      remainingTotal: latest.total,
      eligibleCount: latest.eligibleCount,
      cutoffDate: result.cutoffDate,
    },
  });
});

// Payment settings change only through the admin app's JSON requests: refuse HTML-form posts (CSRF hardening)
app.use('/api/admin/payment-gateways', (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.method === 'DELETE' && !req.headers['content-length'] && !req.headers['transfer-encoding']) return next();
  if (!req.is('application/json')) {
    return res.status(415).json({ success: false, message: 'Payment gateway changes must be sent as JSON.' });
  }
  next();
});

app.get('/api/admin/payment-gateways', requireSuperAdmin, (req, res) => {
  const origin = getRequestOrigin(req);
  const dashboard = gatewayEngine.getAdminDashboard(origin);
  const recentAudit = auditLog.query({ module: 'payments', limit: 15 }).rows;
  res.json({
    success: true,
    data: {
      ...dashboard,
      recentAudit,
    },
  });
});

/** The admission form keeps its own copy of the UPI ID; update it when the gateway's UPI ID is saved. */
function syncSchoolUpiId(upiId) {
  if (!upiId) return;
  const cfg = store.getAdmissionFormConfig();
  const sessions = [...(cfg.sessions || []), ...Object.values(cfg.publishedSessions || {})];
  for (const s of sessions) if (s && s.submission) s.submission.upiId = upiId;
  store.saveAdmissionFormConfig(cfg);
}

function handleUpdateGateway(req, res) {
  const origin = getRequestOrigin(req);
  const actorName = (req.adminAccount && (req.adminAccount.fullName || req.adminAccount.username)) || 'Super Admin';
  const result = gatewayEngine.updateGateway(req.params.id, req.body || {}, actorName, origin);
  if (result.error) {
    return res.status(result.status || 400).json({ success: false, message: result.error });
  }
  if (result.changes && result.changes.includes('Manual UPI / QR settings')) {
    syncSchoolUpiId(result.gateway.customMeta && result.gateway.customMeta.upiId);
  }
  if (result.changes && result.changes.length > 0) {
    auditLog.record(req, {
      action: 'Payment Gateway Updated',
      module: 'payments',
      target: `${result.gateway.displayName} (${result.gateway.providerName})`,
      details: `Updated: ${result.changes.join(', ')}.`,
      before: result.before,
      after: result.after,
    });
  }
  const recentAudit = auditLog.query({ module: 'payments', limit: 15 }).rows;
  res.json({
    success: true,
    data: {
      gateway: result.gateway,
      dashboard: { ...result.dashboard, recentAudit },
      changes: result.changes,
    },
  });
}

app.put('/api/admin/payment-gateways/:id', requireSuperAdmin, handleUpdateGateway);
app.patch('/api/admin/payment-gateways/:id', requireSuperAdmin, handleUpdateGateway);

app.patch('/api/admin/payment-gateways/:id/activate', requireSuperAdmin, (req, res) => {
  const origin = getRequestOrigin(req);
  const actorName = (req.adminAccount && (req.adminAccount.fullName || req.adminAccount.username)) || 'Super Admin';
  const wantActive = req.body && req.body.isActive !== undefined ? Boolean(req.body.isActive) : true;
  const result = gatewayEngine.updateGateway(req.params.id, { isActive: wantActive }, actorName, origin);
  if (result.error) {
    return res.status(result.status || 400).json({ success: false, message: result.error });
  }
  auditLog.record(req, {
    action: wantActive ? 'Primary Gateway Activated' : 'Primary Gateway Deactivated',
    module: 'payments',
    target: `${result.gateway.displayName} (${result.gateway.providerName})`,
    details: wantActive
      ? `Switched primary active gateway to ${result.gateway.displayName} (${result.gateway.isTestMode ? 'Sandbox/Test' : 'Live/Production'}).`
      : `Deactivated ${result.gateway.displayName}.`,
    before: result.before,
    after: result.after,
  });
  const recentAudit = auditLog.query({ module: 'payments', limit: 15 }).rows;
  res.json({
    success: true,
    data: {
      gateway: result.gateway,
      dashboard: { ...result.dashboard, recentAudit },
    },
  });
});

app.patch('/api/admin/payment-gateways/:id/fallback', requireSuperAdmin, (req, res) => {
  const origin = getRequestOrigin(req);
  const actorName = (req.adminAccount && (req.adminAccount.fullName || req.adminAccount.username)) || 'Super Admin';
  const wantFallback = req.body && req.body.isFallback !== undefined ? Boolean(req.body.isFallback) : true;
  const result = gatewayEngine.updateGateway(req.params.id, { isFallback: wantFallback }, actorName, origin);
  if (result.error) {
    return res.status(result.status || 400).json({ success: false, message: result.error });
  }
  auditLog.record(req, {
    action: wantFallback ? 'Fallback Gateway Set' : 'Fallback Gateway Cleared',
    module: 'payments',
    target: `${result.gateway.displayName} (${result.gateway.providerName})`,
    details: wantFallback
      ? `Configured ${result.gateway.displayName} as secondary automatic fallback gateway.`
      : `Cleared secondary fallback status for ${result.gateway.displayName}.`,
    before: result.before,
    after: result.after,
  });
  const recentAudit = auditLog.query({ module: 'payments', limit: 15 }).rows;
  res.json({
    success: true,
    data: {
      gateway: result.gateway,
      dashboard: { ...result.dashboard, recentAudit },
    },
  });
});

app.post('/api/admin/payment-gateways/custom', requireSuperAdmin, (req, res) => {
  const origin = getRequestOrigin(req);
  const actorName = (req.adminAccount && (req.adminAccount.fullName || req.adminAccount.username)) || 'Super Admin';
  const result = gatewayEngine.createCustomUpiGateway(req.body || {}, actorName, origin);
  if (result.error) {
    return res.status(result.status || 400).json({ success: false, message: result.error });
  }
  auditLog.record(req, {
    action: 'Custom UPI Gateway Added',
    module: 'payments',
    target: `${result.gateway.displayName} (${result.gateway.customMeta?.upiId || 'UPI'})`,
    details: `Created custom Manual UPI gateway "${result.gateway.displayName}" (UTR required: ${result.gateway.customMeta?.requireUtr ? 'Yes' : 'No'}).`,
  });
  const recentAudit = auditLog.query({ module: 'payments', limit: 15 }).rows;
  res.status(201).json({
    success: true,
    data: {
      gateway: result.gateway,
      dashboard: { ...result.dashboard, recentAudit },
    },
  });
});

app.delete('/api/admin/payment-gateways/:id', requireSuperAdmin, (req, res) => {
  const origin = getRequestOrigin(req);
  const result = gatewayEngine.deleteCustomGateway(req.params.id, origin);
  if (result.error) {
    return res.status(result.status || 400).json({ success: false, message: result.error });
  }
  auditLog.record(req, {
    action: 'Custom Gateway Deleted',
    module: 'payments',
    target: result.deletedName,
    details: `Removed custom payment gateway "${result.deletedName}".`,
  });
  const recentAudit = auditLog.query({ module: 'payments', limit: 15 }).rows;
  res.json({
    success: true,
    data: { dashboard: { ...result.dashboard, recentAudit } },
  });
});

app.post('/api/admin/payment-gateways/:id/test', requireSuperAdmin, async (req, res, next) => {
  try {
    const result = await gatewayEngine.testGatewayConnection(req.params.id, req.body || null);
    if (result.error) {
      return res.status(result.status || 400).json({ success: false, message: result.error });
    }
    auditLog.record(req, {
      action: 'Gateway Connection Tested',
      module: 'payments',
      target: `${result.displayName} (${result.mode})`,
      details: `${result.ok ? 'PASSED' : 'FAILED'} — ${result.summary}`,
    });
    const origin = getRequestOrigin(req);
    const dashboard = gatewayEngine.getAdminDashboard(origin);
    const recentAudit = auditLog.query({ module: 'payments', limit: 20 }).rows;
    res.json({ success: true, data: result, dashboard: { ...dashboard, recentAudit } });
  } catch (err) {
    next(err);
  }
});

app.post('/api/admin/payment-gateways/:id/test-webhook', requireSuperAdmin, (req, res) => {
  const result = gatewayEngine.testWebhookSignature(req.params.id, req.body || {});
  if (result.error) {
    return res.status(result.status || 400).json({ success: false, message: result.error });
  }
  auditLog.record(req, {
    action: result.action === 'verify' ? 'Webhook Signature Verified' : 'Webhook Test Executed',
    module: 'payments',
    target: `${result.displayName} (${result.mode})`,
    details: `${result.ok ? 'PASSED' : 'FAILED'} — ${result.reason}`,
  });
  res.json({ success: true, data: result });
});

app.post('/api/admin/payment-gateways/errors/:errorId/retry', requireSuperAdmin, async (req, res, next) => {
  try {
    const origin = getRequestOrigin(req);
    const result = await gatewayEngine.retryErrorLog(req.params.errorId, origin);
    if (result.error) {
      return res.status(result.status || 400).json({ success: false, message: result.error });
    }
    auditLog.record(req, {
      action: 'Payment Error Re-verified',
      module: 'payments',
      target: result.gatewayName,
      details: `${result.ok ? 'RESOLVED' : 'STILL FAILING'} (${result.kind}) — ${result.detail}`,
    });
    const recentAudit = auditLog.query({ module: 'payments', limit: 20 }).rows;
    res.json({
      success: true,
      data: {
        ok: result.ok,
        gatewayName: result.gatewayName,
        kind: result.kind,
        detail: result.detail,
        dashboard: { ...result.dashboard, recentAudit },
      },
    });
  } catch (err) {
    next(err);
  }
});

/* ============================================================================
 * DYNAMIC CHECKOUT INITIATION, PUBLIC META & WEBHOOK RECEIVER
 * ========================================================================== */

app.get('/api/public/payment-checkout-config', (_req, res) => {
  res.json({ success: true, data: gatewayEngine.getPublicCheckoutMeta() });
});

app.post('/api/payment/initiate', paymentInitLimiter, async (req, res) => {
  const { customerName, customerEmail, applicationId, purpose } = req.body || {};
  let amount = Number(req.body && req.body.amount);
  const cleanName = security.str(customerName, 120);
  const cleanEmail = security.str(customerEmail, 160);
  const cleanAppId = security.str(applicationId, 60);

  // Online payments are only for an application, opened with its checkout link (token) or registered phone.
  // Without this, anyone could create gateway orders and payments-ledger rows for any name and amount.
  if (!cleanAppId) {
    return res.status(400).json({ success: false, message: 'Online payment must be started from an application checkout link.' });
  }
  // The fee always comes from the server record, never from the browser
  {
    const app_ = store.getAdmissions().find((a) => String(a.id).toLowerCase() === cleanAppId.toLowerCase());
    if (!app_ || !hasValidCheckoutAccess(app_, req.body && req.body.checkoutToken, req.body && req.body.phone)) {
      return res.status(403).json({ success: false, message: 'Please open the payment link from your application confirmation or the Application Status Tracker.' });
    }
    const status = app_.payment && app_.payment.status;
    if (status === 'Paid' || status === 'Free' || status === 'Free / Waived') {
      return res.status(409).json({ success: false, message: 'The fee for this application is already settled.' });
    }
    const p_ = app_.payment || {};
    amount = Number(p_.status === 'Partially Paid' && Number(p_.balanceDue) > 0 ? p_.balanceDue : p_.amount || 0);
  }
  if (!Number.isFinite(amount) || amount < 1 || amount > 500000 || !cleanName) {
    return res.status(400).json({ success: false, message: 'Enter a valid name and an amount between ₹1 and ₹5,00,000.' });
  }

  try {
    const order = await gatewayEngine.initiatePayment({
      amount: Math.round(amount * 100) / 100,
      customerName: cleanName,
      customerEmail: cleanEmail,
      applicationId: cleanAppId,
    });
    // Record initiated order in the payments ledger so webhooks can reconcile exact amount, mode & orderId
    ledger.recordInitiated({
      orderId: order.orderId,
      amount: order.feeBreakdown ? order.feeBreakdown.totalAmount : amount,
      currency: order.currency || 'INR',
      purpose: cleanAppId ? `Admission Application Fee — ${cleanAppId}` : security.str(purpose, 120) || 'Online Payment',
      name: cleanName,
      email: cleanEmail,
      method: order.displayName || order.providerName,
      admissionId: cleanAppId || undefined,
      gatewayMode: order.mode,
    });
    return res.json({
      success: true,
      ...order,
    });
  } catch (err) {
    return res.status(err.status || 502).json({
      success: false,
      message: err.message || 'Could not initiate payment with the active gateway.',
    });
  }
});

/** A receipt number that is not already used by another application. */
function newReceiptNumber(list) {
  const year = new Date().getFullYear();
  for (let i = 0; i < 20; i += 1) {
    const candidate = `CMS-RCPT-${year}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    if (!list.some((a) => a && a.payment && a.payment.receiptNumber === candidate)) return candidate;
  }
  return `CMS-RCPT-${year}-${Date.now().toString(36).toUpperCase()}`;
}

/**
 * Marks an application's fee Paid after a payment was confirmed with the provider. Idempotent.
 * Returns { status: 'paid' | 'already_paid' | 'not_found' | 'mismatch', ... }.
 */
function settleAdmissionPayment(appId, opts) {
  const list = store.getAdmissions();
  const idx = list.findIndex((a) => String(a.id).toLowerCase() === String(appId).toLowerCase());
  if (idx === -1 || !list[idx].payment) return { status: 'not_found' };
  const admPay = list[idx].payment;
  if (admPay.status === 'Paid') return { status: 'already_paid', payment: admPay };
  const expectedDue =
    admPay.status === 'Partially Paid' && Number(admPay.balanceDue) > 0 ? Number(admPay.balanceDue) : Number(admPay.amount || 0);
  const expectedCurrency = String(admPay.currency || opts.defaultCurrency || 'INR').toUpperCase();
  const amountMatches = Number(opts.amount) > 0 && Number(opts.amount) + 0.01 >= expectedDue;
  const currencyMatches = String(opts.currency || '').toUpperCase() === expectedCurrency;
  if (!amountMatches || !currencyMatches) return { status: 'mismatch', expectedDue, expectedCurrency };

  const nowIso = new Date().toISOString();
  admPay.status = 'Paid';
  admPay.method = opts.method;
  admPay.reference = opts.reference;
  admPay.paidAt = nowIso;
  admPay.verifiedBy = opts.verifiedBy;
  admPay.verifiedAt = nowIso;
  if (opts.autoReceipt && !admPay.receiptNumber) admPay.receiptNumber = newReceiptNumber(list);
  list[idx].submissionState = 'Submitted (Paid)';
  if (admPay.amountTotal !== undefined) {
    admPay.amountPaid = Number(admPay.amountTotal) || 0;
    admPay.balanceDue = 0;
  }
  list[idx].auditLog = [
    {
      id: `aud-pay-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      timestamp: nowIso,
      actorId: opts.actorId,
      actorName: opts.actorName,
      actorRole: 'admission_admin',
      action: opts.action,
      details: `${opts.sourceLabel} marked payment as Paid (${String(opts.currency).toUpperCase()} ${opts.amount}, Ref: ${opts.reference}${admPay.receiptNumber ? `, Receipt: ${admPay.receiptNumber}` : ''}).`,
    },
    ...(Array.isArray(list[idx].auditLog) ? list[idx].auditLog : []),
  ];
  store.saveAdmissions(list);
  return { status: 'paid', payment: admPay };
}

/** Payment settings of the admission session parents currently apply to. */
function getActiveSubmissionSettings() {
  const formCfg = store.getAdmissionFormConfig();
  const sess =
    (formCfg.publishedSessions && formCfg.publishedSessions[formCfg.activeSessionId]) ||
    (formCfg.sessions || []).find((x) => x.id === formCfg.activeSessionId) ||
    (formCfg.sessions || [])[0];
  return (sess && sess.submission) || {};
}

/** Loads the application for a public checkout request and checks the parent's checkout link. */
function loadCheckoutApplication(req) {
  const body = req.body || {};
  const appId = security.str(body.applicationId, 60);
  const app_ = appId ? store.getAdmissions().find((a) => String(a.id).toLowerCase() === appId.toLowerCase()) : null;
  if (!app_ || !hasValidCheckoutAccess(app_, body.checkoutToken, body.phone)) {
    return { error: 'Please open the payment link from your application confirmation or the Application Status Tracker.', status: 403 };
  }
  return { app: app_ };
}

const RAZORPAY_ORDER_REUSE_MS = 30 * 60 * 1000;

// Step 1 of Razorpay Checkout: a real order for the fee on the application record (never an amount from the browser)
app.post('/api/payment/razorpay/order', paymentInitLimiter, async (req, res) => {
  const loaded = loadCheckoutApplication(req);
  if (loaded.error) return res.status(loaded.status).json({ success: false, message: loaded.error });
  const app_ = loaded.app;
  const pay = app_.payment || {};
  if (['Paid', 'Free', 'Free / Waived'].includes(pay.status)) {
    return res.status(409).json({ success: false, message: 'The fee for this application is already settled.' });
  }
  if (pay.status === 'Verification Pending') {
    return res.status(409).json({
      success: false,
      message: 'A payment reference has already been submitted and is awaiting verification by the school office.',
    });
  }
  const submission = getActiveSubmissionSettings();
  const methods = submission.paymentMethods || {};
  const gw = gatewayEngine.getRazorpayCheckoutGateway();
  if (!gw || submission.paymentEnabled === false || methods.razorpay !== true) {
    return res.status(503).json({ success: false, message: 'Online payment is not available right now. Please pay by UPI QR or at the school office.' });
  }
  const due = Number(pay.status === 'Partially Paid' && Number(pay.balanceDue) > 0 ? pay.balanceDue : pay.amount || 0);
  if (!Number.isFinite(due) || due < 1 || due > 500000) {
    return res.status(400).json({ success: false, message: 'No payable fee was found for this application.' });
  }
  const mode = gw.isTestMode ? 'test' : 'live';
  const fee = gatewayEngine.calculateConvenienceFee(due, gw);
  const parentName = security.str((app_.parent && (app_.parent.fatherName || app_.parent.motherName)) || '', 120);

  // Reuse the parent's recent unpaid order so repeated taps do not create a pile of orders
  const now = Date.now();
  const reusable = store.getPayments().find(
    (p) =>
      p &&
      /^order_/.test(String(p.id)) &&
      p.source === 'gateway' &&
      p.status === 'Initiated' &&
      String(p.admissionId || '').toLowerCase() === String(app_.id).toLowerCase() &&
      p.gatewayMode === mode &&
      Math.abs(Number(p.amount) - fee.totalAmount) < 0.005 &&
      now - new Date(p.createdAt).getTime() < RAZORPAY_ORDER_REUSE_MS
  );
  let order;
  if (reusable) {
    order = {
      orderId: reusable.id,
      keyId: gatewayEngine.getRazorpayKeyId(mode),
      amountPaise: Math.round(Number(reusable.amount) * 100),
      currency: reusable.currency || gw.currency || 'INR',
      mode,
      feeBreakdown: fee,
    };
  } else {
    try {
      order = await gatewayEngine.createRazorpayOrder({ amount: due, applicationId: app_.id, customerName: parentName });
    } catch (err) {
      return res.status(err.status || 502).json({ success: false, message: err.message });
    }
    ledger.recordInitiated({
      orderId: order.orderId,
      amount: order.amountPaise / 100,
      currency: order.currency,
      purpose: `Admission Application Fee — ${app_.id}`,
      name: parentName || (app_.student && app_.student.fullName) || 'Parent',
      method: gw.displayName,
      admissionId: app_.id,
      gatewayMode: order.mode,
    });
  }
  return res.json({
    success: true,
    data: {
      keyId: order.keyId,
      orderId: order.orderId,
      amount: order.amountPaise,
      currency: order.currency,
      testMode: order.mode === 'test',
      feeBreakdown: order.feeBreakdown,
      name: 'Christ Mission School',
      description: `Admission fee · ${app_.id}`,
      prefillName: parentName,
    },
  });
});

// Step 2: the browser hands over what Razorpay returned; the server checks the signature AND asks Razorpay itself
app.post('/api/payment/razorpay/verify', paymentInitLimiter, async (req, res) => {
  const startMs = Date.now();
  const loaded = loadCheckoutApplication(req);
  if (loaded.error) return res.status(loaded.status).json({ success: false, message: loaded.error });
  const app_ = loaded.app;
  const body = req.body || {};
  const orderId = security.str(body.razorpay_order_id, 60);
  const paymentId = security.str(body.razorpay_payment_id, 60);
  const signature = security.str(body.razorpay_signature, 200);
  if (!/^order_[A-Za-z0-9]{6,40}$/.test(orderId) || !/^pay_[A-Za-z0-9]{6,40}$/.test(paymentId) || !/^[a-f0-9]{64}$/i.test(signature)) {
    return res.status(400).json({ success: false, message: 'The payment response was incomplete. If money was deducted, it will be confirmed automatically.' });
  }
  const entry = store.getPayments().find((p) => p && p.id === orderId);
  if (!entry || entry.source !== 'gateway' || String(entry.admissionId || '').toLowerCase() !== String(app_.id).toLowerCase()) {
    return res.status(400).json({ success: false, message: 'This payment does not belong to this application.' });
  }
  const mode = entry.gatewayMode === 'live' ? 'live' : 'test';
  const logFailure = (errorCode, errorMessage) =>
    gatewayEngine.recordTransactionEvent({
      kind: 'checkout',
      providerName: 'razorpay',
      status: 'failed',
      amount: Number(entry.amount) || 0,
      latencyMs: Date.now() - startMs,
      orderId,
      applicationId: app_.id,
      errorCode,
      errorMessage,
      actionableHint: 'Check the payment in the Razorpay Dashboard before confirming it manually.',
      retryable: false,
    });

  if (!gatewayEngine.verifyRazorpayCheckoutSignature({ orderId, paymentId, signature, mode })) {
    logFailure('INVALID_CHECKOUT_SIGNATURE', `Checkout signature for ${paymentId} did not match.`);
    return res.status(400).json({ success: false, message: 'The payment could not be verified. If money was deducted, it will be confirmed automatically or refunded by Razorpay.' });
  }
  const fetched = await gatewayEngine.fetchRazorpayPayment(paymentId, mode);
  if (fetched.error) {
    logFailure('PAYMENT_LOOKUP_FAILED', fetched.error);
    return res.status(502).json({
      success: false,
      message: 'Your payment could not be confirmed yet. If money was deducted, it will be confirmed automatically within a few minutes. Please do not pay again.',
    });
  }
  const payment = fetched.payment;
  const expectedPaise = Math.round(Number(entry.amount) * 100);
  const currency = String(payment.currency || '').toUpperCase();
  if (payment.order_id !== orderId || Number(payment.amount) !== expectedPaise || currency !== String(entry.currency || 'INR').toUpperCase()) {
    logFailure('PAYMENT_MISMATCH', `Razorpay payment ${paymentId} (order ${payment.order_id}, ${currency} ${Number(payment.amount) / 100}) does not match order ${orderId}.`);
    return res.status(400).json({ success: false, message: 'The payment details did not match this application. Please contact the school office.' });
  }
  if (payment.status === 'authorized') {
    // Money is reserved; Razorpay captures it shortly and the webhook then marks the fee Paid
    return res.status(202).json({ success: true, data: { status: 'pending', reference: paymentId } });
  }
  if (payment.status !== 'captured') {
    logFailure('PAYMENT_NOT_CAPTURED', `Razorpay reports payment ${paymentId} as "${String(payment.status).slice(0, 20)}".`);
    return res.status(400).json({ success: false, message: 'The payment was not completed. No fee was recorded; you can try again.' });
  }
  const amount = expectedPaise / 100;
  if (mode === 'test') {
    // Sandbox money never settles a real fee (and never touches the payments ledger)
    gatewayEngine.recordTransactionEvent({ kind: 'test', providerName: 'razorpay', status: 'success', amount, latencyMs: Date.now() - startMs, orderId, applicationId: app_.id, eventName: 'checkout.verified (test mode)' });
    return res.json({ success: true, data: { status: 'test', testMode: true, reference: paymentId, amount, currency } });
  }
  const gw = gatewayEngine.getRazorpayCheckoutGateway() || { displayName: 'Razorpay', autoGenerateReceipt: true };
  const settled = settleAdmissionPayment(app_.id, {
    amount,
    currency,
    reference: paymentId,
    method: gw.displayName || 'Razorpay',
    verifiedBy: 'Razorpay checkout (server-verified)',
    autoReceipt: gw.autoGenerateReceipt !== false,
    actorId: 'razorpay-checkout',
    actorName: 'Razorpay Checkout',
    action: 'Online Payment Confirmed',
    sourceLabel: 'Razorpay payment verified with Razorpay',
  });
  ledger.recordGatewayResult({ orderId, success: true, amount, bankRef: paymentId });
  if (settled.status === 'mismatch' || settled.status === 'not_found') {
    logFailure('FEE_CHANGED', `Paid ${currency} ${amount} but the application now expects ${settled.expectedCurrency || ''} ${settled.expectedDue || ''}.`);
    return res.status(409).json({ success: false, message: 'Your payment was received, but the fee on your application has changed. The school office will contact you.' });
  }
  return res.json({
    success: true,
    data: {
      status: 'paid',
      reference: paymentId,
      amount,
      currency,
      receiptNumber: settled.payment.receiptNumber || '',
      paidAt: settled.payment.paidAt,
    },
  });
});

// Bounded in-memory deduplication set for processed webhook event keys
const processedWebhookKeys = new Set();
function markWebhookProcessed(key) {
  if (!key) return false;
  if (processedWebhookKeys.has(key)) return true;
  if (processedWebhookKeys.size >= 5000) {
    const first = processedWebhookKeys.values().next().value;
    if (first !== undefined) processedWebhookKeys.delete(first);
  }
  processedWebhookKeys.add(key);
  return false;
}

const PROVIDER_SIGNATURE_HEADERS = {
  razorpay: 'x-razorpay-signature',
  stripe: 'stripe-signature',
  phonepe: 'x-verify',
  cashfree: 'x-webhook-signature',
  payu: 'x-payu-signature',
};

const STRICT_SETTLED_EVENTS = {
  razorpay: new Set(['payment.captured', 'order.paid']),
  stripe: new Set(['checkout.session.completed', 'payment_intent.succeeded']),
  cashfree: new Set(['payment_success_webhook', 'success']),
  phonepe: new Set(['payment_success']),
  payu: new Set(['payment_success', 'payment.success', 'success']),
};

app.post('/api/webhooks/:gateway', webhookLimiter, (req, res) => {
  const startMs = Date.now();
  const providerName = security.str(req.params.gateway, 40).toLowerCase();
  const expectedHeader = PROVIDER_SIGNATURE_HEADERS[providerName] || 'x-webhook-signature';
  const sigHeader = req.headers[expectedHeader] || (providerName === 'payu' ? req.headers['x-webhook-signature'] : '') || '';

  const verification = gatewayEngine.verifyWebhook(
    providerName,
    req.rawBody || JSON.stringify(req.body || {}),
    sigHeader,
    req.headers
  );

  // A webhook without a configured secret cannot be trusted: log the failure so admins see it clearly
  if (verification.ok && verification.reason === 'No webhook secret configured') {
    gatewayEngine.recordTransactionEvent({
      kind: 'webhook',
      providerName,
      status: 'failed',
      latencyMs: Date.now() - startMs,
      errorCode: 'WEBHOOK_SECRET_MISSING',
      errorMessage: 'Webhook rejected because no Webhook Signing Secret is configured for this environment.',
      actionableHint: `Open Payment Gateways → Configure ${verification.gateway ? verification.gateway.displayName : providerName} and save the Webhook Signing Secret.`,
      retryable: true,
    });
    return res.status(401).json({
      success: false,
      message: 'Webhook secret is not configured for this gateway. Set it in Admin → Payment Gateways.',
    });
  }
  if (!verification.ok) {
    gatewayEngine.recordTransactionEvent({
      kind: 'webhook',
      providerName,
      status: 'failed',
      latencyMs: Date.now() - startMs,
      errorCode: verification.status === 404 ? 'UNKNOWN_GATEWAY' : 'INVALID_SIGNATURE',
      errorMessage: verification.reason || 'Webhook signature verification failed.',
      actionableHint: `Confirm the Webhook Secret in ${verification.gateway ? verification.gateway.displayName : providerName} matches your provider dashboard and run "Test Webhook".`,
      retryable: true,
    });
    return res.status(verification.status || 401).json({
      success: false,
      message: verification.reason || 'Webhook verification failed.',
    });
  }

  const gw = verification.gateway;
  // Signed with the Test-mode secret: sandbox money, which must never settle a real fee
  const isTestWebhook = verification.verifiedMode === 'test';

  let eventBody = req.body || {};
  // PhonePe wraps its JSON payload base64-encoded inside `body.response`
  if (providerName === 'phonepe' && typeof eventBody.response === 'string') {
    try {
      const decoded = JSON.parse(Buffer.from(eventBody.response, 'base64').toString('utf8'));
      if (decoded && typeof decoded === 'object') eventBody = decoded;
    } catch {
      // keep raw body
    }
  }

  const pick = (...paths) => {
    for (const p of paths) {
      let cur = eventBody;
      for (const k of p.split('.')) cur = cur && typeof cur === 'object' ? cur[k] : undefined;
      if (cur !== undefined && cur !== null && cur !== '') return cur;
    }
    return '';
  };

  const eventName = String(pick('event', 'type', 'code', 'status') || 'webhook.received').slice(0, 80);
  const eventKey = eventName.trim().toLowerCase();
  const dedupeId = String(
    pick('id', 'payload.payment.entity.id', 'data.object.id', 'data.payment.cf_payment_id', 'data.transactionId', 'mihpayid')
  ).trim();

  const appId = String(
    pick(
      'applicationId',
      'notes.applicationId',
      'payload.payment.entity.notes.applicationId',
      'payload.order.entity.notes.applicationId',
      'data.object.metadata.applicationId',
      'data.object.client_reference_id',
      'data.order.order_tags.applicationId',
      'data.merchantTransactionId',
      providerName === 'payu' ? 'udf1' : ''
    )
  ).trim();

  const minorAmount = Number(
    pick(
      'payload.payment.entity.amount',
      'data.object.amount_total',
      'data.object.amount_received',
      providerName === 'phonepe' ? 'data.amount' : ''
    ) || 0
  );
  const majorAmount = Number(pick('data.payment.payment_amount', 'data.order.order_amount', 'amount') || 0);
  const resolvedAmount =
    minorAmount > 0
      ? Math.round((minorAmount / 100) * 100) / 100
      : majorAmount > 0
        ? Math.round(majorAmount * 100) / 100
        : 0;
  const resolvedCurrency = String(
    pick('payload.payment.entity.currency', 'data.object.currency', 'data.payment.payment_currency', 'currency') ||
      gw.currency ||
      'INR'
  )
    .trim()
    .toUpperCase();

  // Strict provider-specific settled payment event matching (prevents false positives on non-payment events)
  const settledSet = STRICT_SETTLED_EVENTS[providerName];
  const paymentSubStatus = String(
    pick('payload.payment.entity.status', 'data.payment.payment_status', 'data.object.payment_status', 'code', 'status') || ''
  )
    .trim()
    .toLowerCase();
  const isNegative = /refund|dispute|chargeback|reversal/.test(eventKey) || /refund|dispute/.test(paymentSubStatus);
  const isFailed = /fail|declin|cancel|expire|error/.test(eventKey) || /fail|declin|cancel|error/.test(paymentSubStatus);
  const isSuccess =
    !isFailed &&
    !isNegative &&
    (settledSet ? settledSet.has(eventKey) : false) &&
    (providerName !== 'stripe' || eventKey !== 'checkout.session.completed' || !paymentSubStatus || paymentSubStatus === 'paid');

  const orderRef = String(
    pick(
      'orderId',
      'transactionId',
      'payload.payment.entity.order_id',
      'payload.payment.entity.id',
      'data.object.id',
      'data.order.order_id',
      'data.merchantTransactionId',
      providerName === 'payu' ? 'txnid' : ''
    ) || appId
  ).slice(0, 80);

  const ledgerEntry = orderRef ? store.getPayments().find((p) => p && p.id === orderRef) : null;

  // Reject webhooks for gateways that are neither Primary Active nor Secondary Fallback, except for an order that
  // was started through this gateway before it was switched off (the parent has already paid)
  const startedHere =
    ledgerEntry && ledgerEntry.source === 'gateway' && [gw.displayName, gw.providerName].includes(ledgerEntry.method);
  if (!gw.isActive && !gw.isFallback && !startedHere) {
    gatewayEngine.recordTransactionEvent({
      kind: 'webhook',
      providerName,
      status: 'failed',
      latencyMs: Date.now() - startMs,
      orderId: orderRef,
      applicationId: appId,
      errorCode: 'GATEWAY_INACTIVE',
      errorMessage: `Webhook rejected because ${gw.displayName} is not active or configured as fallback, and no order was started through it.`,
      actionableHint: 'Activate the gateway in Payment Gateways before receiving live webhook events.',
      retryable: false,
    });
    return res.status(403).json({
      success: false,
      message: 'Webhook ignored: payment gateway is currently inactive.',
    });
  }
  // Count a notification as processed only once it is accepted, so a provider retry after a rejection still works
  if (dedupeId && markWebhookProcessed(`${providerName}:${isTestWebhook ? 'test' : 'live'}:${eventKey}:${dedupeId}`)) {
    return res.json({ success: true, verified: true, duplicate: true, providerName, eventName });
  }

  gatewayEngine.recordWebhookEventReceived(providerName, eventName);
  gatewayEngine.recordTransactionEvent({
    kind: 'webhook',
    eventName: isTestWebhook ? `${eventName} (test mode)`.slice(0, 80) : eventName,
    providerName,
    status: isFailed ? 'failed' : isSuccess ? 'success' : 'pending',
    amount: resolvedAmount,
    latencyMs: Date.now() - startMs,
    usedFallback: false,
    orderId: orderRef,
    applicationId: appId,
    errorCode: isFailed ? 'PAYMENT_FAILED_WEBHOOK' : '',
    errorMessage: isFailed
      ? String(
          pick(
            'payload.payment.entity.error_description',
            'data.object.last_payment_error.message',
            'data.payment.payment_message',
            'message'
          ) || `Gateway reported failed payment event (${eventName}).`
        )
      : '',
    actionableHint: isFailed
      ? 'Parent payment failed at the bank/issuer. Check the application record or share a retry link.'
      : '',
    retryable: isFailed,
  });

  if (appId && isSuccess && !isTestWebhook) {
    const ref = String(
      pick(
        'transactionId',
        'paymentId',
        'payload.payment.entity.id',
        'data.object.payment_intent',
        'data.object.id',
        'data.payment.cf_payment_id',
        'data.transactionId',
        providerName === 'payu' ? 'mihpayid' : ''
      ) || `WH-${Date.now()}`
    ).slice(0, 80);
    const settled = settleAdmissionPayment(appId, {
      amount: resolvedAmount,
      currency: resolvedCurrency,
      defaultCurrency: gw.currency,
      reference: ref,
      method: gw.displayName || providerName,
      verifiedBy: `${providerName} webhook`,
      autoReceipt: gw.autoGenerateReceipt !== false,
      actorId: 'webhook',
      actorName: `${providerName} Webhook`,
      action: 'Webhook Payment Confirmed',
      sourceLabel: `Verified webhook (${eventName})`,
    });
    if (settled.status === 'mismatch') {
      gatewayEngine.recordTransactionEvent({
        kind: 'webhook',
        eventName,
        providerName,
        status: 'failed',
        amount: resolvedAmount,
        latencyMs: Date.now() - startMs,
        orderId: orderRef,
        applicationId: appId,
        errorCode: 'AMOUNT_OR_CURRENCY_MISMATCH',
        errorMessage: `Webhook amount/currency (${resolvedCurrency} ${resolvedAmount}) did not match expected (${settled.expectedCurrency} ${settled.expectedDue}) for ${appId}.`,
        actionableHint: 'Inspect the payment amount, currency, and gateway Live/Test mode before confirming manually.',
        retryable: false,
      });
    }
  }

  // Test-mode notifications never change the payments ledger either
  if (orderRef && !isTestWebhook) {
    ledger.recordGatewayResult({
      orderId: orderRef,
      success: isSuccess,
      amount: resolvedAmount > 0 ? resolvedAmount : undefined,
      bankRef: orderRef,
    });
  }

  return res.json({ success: true, verified: true, testMode: isTestWebhook, providerName, eventName });
});

function decryptSibPayload(hexCiphertext, key) {
  const keyBuf = Buffer.from(String(key || ''), 'utf8');
  if (keyBuf.length !== 32) {
    throw new Error('Invalid SIB_WORKING_KEY length (expected 32 bytes for AES-256).');
  }
  if (typeof hexCiphertext !== 'string' || !/^[0-9a-fA-F]+$/.test(hexCiphertext) || hexCiphertext.length % 32 !== 0) {
    throw new Error('Malformed SIB ciphertext payload.');
  }
  const decipher = crypto.createDecipheriv('aes-256-cbc', keyBuf, Buffer.alloc(16, 0));
  let decrypted = decipher.update(hexCiphertext, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

app.post('/api/payment/callback', webhookLimiter, (req, res) => {
  const msg = req.body && req.body.msg;
  const workingKey = String(process.env.SIB_WORKING_KEY || '').trim();
  if (typeof msg !== 'string' || !msg || !workingKey || workingKey === 'YOUR_WORKING_KEY') {
    return res.redirect('/payment.html?status=failed');
  }

  try {
    const decryptedData = decryptSibPayload(msg, workingKey);
    const fields = Object.create(null);
    decryptedData.split(/[|&]/).forEach((part) => {
      const i = part.indexOf('=');
      if (i > 0) {
        const k = part.slice(0, i).trim().toLowerCase();
        if (security.isSafeKey(k)) fields[k] = part.slice(i + 1).trim();
      }
    });
    const orderStatus = String(fields.order_status || fields.status || fields.txn_status || '').toUpperCase();
    const isSuccess = orderStatus === 'SUCCESS' || orderStatus === 'CAPTURED' || orderStatus === 'PAID';

    if (isSuccess) {
      const qs = fields.order_id ? `&orderId=${encodeURIComponent(fields.order_id)}` : '';
      return res.redirect(`/payment.html?status=success${qs}`);
    }
    return res.redirect('/payment.html?status=failed');
  } catch (err) {
    console.error('SIB payment callback error:', err.message);
    return res.redirect('/payment.html?status=failed');
  }
});

/* ============================================================================
 * STATIC & ADMIN SPA SERVING (STRICT PUBLIC ALLOWLIST — NEVER SERVE __dirname)
 * ========================================================================== */

// Redirect legacy admin HTML entrypoints (including encoded/case variants) to the React Admin Console
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  let decoded = req.path || '/';
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    return res.status(400).end();
  }
  const norm = decoded.replace(/\/+/g, '/').toLowerCase();
  if (norm === '/admin-dashboard.html' || norm === '/admin-login.html') {
    return res.redirect(302, '/admin');
  }
  next();
});

// After a restart, uploaded files are fetched from the Supabase copy the first time they are opened
app.use('/uploads', async (req, _res, next) => {
  if (cloudSync.enabled && (req.method === 'GET' || req.method === 'HEAD')) {
    let rel = '';
    try {
      rel = decodeURIComponent(req.path);
    } catch {
      return next();
    }
    const full = path.resolve(UPLOADS_DIR, '.' + path.posix.normalize('/' + rel));
    if (full.startsWith(UPLOADS_DIR + path.sep)) await cloudSync.ensureLocal(full);
  }
  next();
});

// Serve user-uploaded files with strict sandbox CSP so no uploaded asset can execute scripts on origin
app.use(
  '/uploads',
  express.static(UPLOADS_DIR, {
    dotfiles: 'deny',
    setHeaders: (res) => {
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      res.setHeader('X-Content-Type-Options', 'nosniff');
    },
  })
);

// Serve static public images/CSS under /assets only
app.use(
  '/assets',
  express.static(path.join(__dirname, 'assets'), {
    dotfiles: 'deny',
    maxAge: '1d',
  })
);

const ADMIN_DIST = path.join(__dirname, 'admin', 'dist');
app.use(
  '/admin',
  express.static(ADMIN_DIST, {
    index: false,
    dotfiles: 'deny',
    setHeaders: (res, filePath) => {
      if (/[\\/]assets[\\/]/.test(filePath)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      else res.setHeader('Cache-Control', 'no-cache');
    },
  })
);
app.get(/^\/admin(\/.*)?$/, (req, res) => {
  const indexFile = path.join(ADMIN_DIST, 'index.html');
  if (/^\/admin\/assets\//.test(req.path)) return res.status(404).end();
  if (fs.existsSync(indexFile)) {
    res.setHeader('Cache-Control', 'no-cache');
    return res.sendFile(indexFile);
  }
  res
    .status(503)
    .send('Admin dashboard build not found. Run "npm run build:admin" and refresh.');
});

// Explicit public file allowlist — eliminates any possibility of serving data/, server/, _backups/, .env, or package.json
const PUBLIC_STATIC_FILES = {
  '/': 'index.html',
  '/index.html': 'index.html',
  '/about-us.html': 'about-us.html',
  '/academics.html': 'academics.html',
  '/admissions.html': 'admissions.html',
  '/admission-status': 'admission-status.html',
  '/admission-status.html': 'admission-status.html',
  '/careers.html': 'careers.html',
  '/contact': 'contact.html',
  '/contact.html': 'contact.html',
  '/careers-apply.html': 'careers-apply.html',
  '/life-at-cms.html': 'life-at-cms.html',
  '/news.html': 'news.html',
  '/our-mission.html': 'our-mission.html',
  '/payment.html': 'payment.html',
  '/styles.css': 'styles.css',
  '/script.js': 'script.js',
  '/favicon.ico': 'favicon.ico',
  '/robots.txt': 'robots.txt',
  '/sitemap.xml': 'sitemap.xml',
};

app.get(Object.keys(PUBLIC_STATIC_FILES), (req, res) => {
  const target = PUBLIC_STATIC_FILES[req.path];
  if (!target) return res.status(404).end();
  if (target.endsWith('.html')) {
    res.setHeader('Cache-Control', 'no-cache');
  }
  return res.sendFile(path.join(__dirname, target));
});

// Unknown API routes answer in JSON so the admin console can show a clear message
app.use('/api', (_req, res) => {
  res.status(404).json({ success: false, message: 'This action is not available on the server.' });
});

// Last-resort error handler: never send stack traces or HTML error pages to the browser
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, _next) => {
  const status = Number(err && (err.status || err.statusCode)) || 500;
  if (status >= 500) console.error('Unhandled server error:', err);
  if (res.headersSent) return;
  const message =
    err && err.type === 'entity.parse.failed'
      ? 'The request was not valid JSON.'
      : err && err.type === 'entity.too.large'
        ? 'The upload is too large.'
        : status < 500 && err && err.expose
          ? err.message
          : 'Something went wrong on the server. Please try again.';
  if (req.path.startsWith('/api')) return res.status(status).json({ success: false, message });
  res.status(status).send(message);
});

// Start scheduled background data-retention jobs (6-month audit logs, 1-year confirmed enrollments)
retention.startRetentionScheduler({
  store,
  dataDir: DATA_DIR,
  uploadsDir: UPLOADS_DIR,
  auditLog,
});

app.listen(PORT, () => {
  console.log(`CMS Backend Server running at http://localhost:${PORT}`);
  console.log(`Public Website:   http://localhost:${PORT}/`);
  console.log(`Admin Dashboard:  http://localhost:${PORT}/admin`);
  console.log('Data Retention:   Audit logs (6 months) & Confirmed enrollments (1 year) scheduler active');
});
