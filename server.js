const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const store = require('./server/store');
const { createGatewayEngine } = require('./server/payment-gateway');
const { createAuditLog } = require('./server/control-center');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, 'data');
const gatewayEngine = createGatewayEngine(DATA_DIR);
const auditLog = createAuditLog(DATA_DIR);

function getRequestOrigin(req) {
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'http').toString().split(',')[0].trim();
  const host = (req.headers['x-forwarded-host'] || req.get('host') || `localhost:${PORT}`).toString().split(',')[0].trim();
  return `${proto}://${host}`;
}

const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.ADMIN_PASS || 'cms@2026';
const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET ||
  crypto.createHash('sha256').update(`cms-admin-secret-${ADMIN_USER}-${ADMIN_PASS}`).digest('hex');

// Ensure uploads directory exists
const UPLOADS_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Middleware
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

// Block sensitive files/directories from static exposure
app.use((req, res, next) => {
  const p = req.path.toLowerCase();
  if (
    p.startsWith('/data') ||
    p.startsWith('/server') ||
    p.startsWith('/.env') ||
    p.startsWith('/.git') ||
    p === '/package.json' ||
    p === '/package-lock.json'
  ) {
    return res.status(404).end();
  }
  next();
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
      iat: Date.now(),
      exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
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

function parseCookies(req) {
  const raw = req.headers.cookie || '';
  const map = {};
  raw.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > -1) {
      map[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  });
  return map;
}

function resolveLiveUserFromReq(req) {
  let tokenPayload = null;
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    tokenPayload = verifyToken(authHeader.slice(7).trim());
  }
  if (!tokenPayload) {
    const cookies = parseCookies(req);
    if (cookies.cms_admin_token) {
      tokenPayload = verifyToken(cookies.cms_admin_token);
    }
  }
  if (!tokenPayload) return null;

  const users = store.getAdminUsers();
  const found =
    users.find((u) => tokenPayload.id && u.id === tokenPayload.id) ||
    users.find((u) => tokenPayload.u && u.username === tokenPayload.u);

  if (!found || found.status !== 'Active') return null;
  return found;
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

const requireSuperAdmin = [requireAdmin, requireRole('super_admin')];
const requireAdmissionsAccess = [requireAdmin, requireRole('super_admin', 'admission_admin')];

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

app.post('/api/admin/login', (req, res) => {
  const identifier = String((req.body && (req.body.username || req.body.email)) || '')
    .trim()
    .toLowerCase();
  const password = String((req.body && req.body.password) || '').trim();

  if (!identifier || !password) {
    return res.status(400).json({ success: false, message: 'Please enter your username/email and password.' });
  }

  const users = store.getAdminUsers();
  const idx = users.findIndex(
    (u) =>
      String(u.username || '').toLowerCase() === identifier ||
      String(u.email || '').toLowerCase() === identifier
  );

  if (idx === -1) {
    return res.status(401).json({ success: false, message: 'Invalid username/email or password.' });
  }

  const account = users[idx];
  if (!store.verifyPassword(password, account.passwordHash)) {
    return res.status(401).json({ success: false, message: 'Invalid username/email or password.' });
  }

  if (account.status !== 'Active') {
    return res.status(403).json({
      success: false,
      code: 'ACCOUNT_SUSPENDED',
      message: 'This staff account has been suspended. Please contact the Super Admin.',
    });
  }

  users[idx].lastLoginAt = new Date().toISOString();
  store.saveAdminUsers(users);

  const token = signToken(users[idx]);
  res.setHeader(
    'Set-Cookie',
    `cms_admin_token=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 7}`
  );
  return res.json({
    success: true,
    token,
    user: store.sanitizeAdminUser(users[idx]),
  });
});

app.post('/api/admin/logout', (_req, res) => {
  res.setHeader('Set-Cookie', 'cms_admin_token=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
  res.json({ success: true });
});

app.get('/api/admin/session', (req, res) => {
  const user = resolveLiveUserFromReq(req);
  if (!user) {
    return res.json({ authenticated: false, user: null });
  }
  return res.json({
    authenticated: true,
    user: store.sanitizeAdminUser(user),
  });
});

/* ============================================================================
 * MODULE 7: STAFF & ADMIN ACCOUNT MANAGEMENT API (Super Admin Only)
 * ========================================================================== */

app.get('/api/admin/users', requireSuperAdmin, (_req, res) => {
  const users = store.getAdminUsers().map(store.sanitizeAdminUser);
  res.json({ success: true, data: users });
});

app.post('/api/admin/users', requireSuperAdmin, (req, res) => {
  const { fullName, username, email, phone, password, role, status } = req.body || {};
  const cleanName = String(fullName || '').trim();
  const cleanUser = String(username || '').trim().toLowerCase();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPass = String(password || '').trim();

  if (!cleanName || !cleanUser || !cleanEmail) {
    return res.status(400).json({ success: false, message: 'Full name, username, and email are required.' });
  }
  if (cleanPass.length < 6) {
    return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });
  }

  const users = store.getAdminUsers();
  if (users.some((u) => u.username.toLowerCase() === cleanUser)) {
    return res.status(409).json({ success: false, message: `Username "${cleanUser}" is already taken.` });
  }
  if (users.some((u) => u.email.toLowerCase() === cleanEmail)) {
    return res.status(409).json({ success: false, message: `Email "${cleanEmail}" is already registered.` });
  }

  const created = {
    id: `usr-${Date.now()}`,
    username: cleanUser,
    email: cleanEmail,
    fullName: cleanName,
    phone: String(phone || '').trim(),
    role: role === 'super_admin' ? 'super_admin' : 'admission_admin',
    status: status === 'Suspended' ? 'Suspended' : 'Active',
    passwordHash: store.hashPassword(cleanPass),
    lastLoginAt: null,
    createdAt: new Date().toISOString(),
  };

  users.push(created);
  store.saveAdminUsers(users);
  res.status(201).json({ success: true, data: store.sanitizeAdminUser(created) });
});

app.patch('/api/admin/users/:id', requireSuperAdmin, (req, res) => {
  const users = store.getAdminUsers();
  const idx = users.findIndex((u) => u.id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Staff account not found.' });

  const target = users[idx];
  const isSelf = req.adminAccount.id === target.id;
  const { fullName, username, email, phone, role, status } = req.body || {};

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

  if (username) {
    const cleanU = String(username).trim().toLowerCase();
    if (users.some((u) => u.id !== target.id && u.username.toLowerCase() === cleanU)) {
      return res.status(409).json({ success: false, message: 'Username is already in use.' });
    }
    target.username = cleanU;
  }
  if (email) {
    const cleanE = String(email).trim().toLowerCase();
    if (users.some((u) => u.id !== target.id && u.email.toLowerCase() === cleanE)) {
      return res.status(409).json({ success: false, message: 'Email is already in use.' });
    }
    target.email = cleanE;
  }
  if (fullName !== undefined) target.fullName = String(fullName).trim();
  if (phone !== undefined) target.phone = String(phone).trim();
  if (role === 'super_admin' || role === 'admission_admin') target.role = role;
  if (status === 'Active' || status === 'Suspended') target.status = status;

  users[idx] = target;
  store.saveAdminUsers(users);
  res.json({ success: true, data: store.sanitizeAdminUser(target) });
});

app.post('/api/admin/users/:id/reset-password', requireSuperAdmin, (req, res) => {
  const users = store.getAdminUsers();
  const idx = users.findIndex((u) => u.id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Staff account not found.' });

  const nextPassword = String((req.body && req.body.password) || '').trim();
  if (nextPassword.length < 6) {
    return res.status(400).json({ success: false, message: 'New password must be at least 6 characters.' });
  }
  users[idx].passwordHash = store.hashPassword(nextPassword);
  store.saveAdminUsers(users);
  res.json({ success: true, message: 'Password reset successfully.' });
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
  res.json({ success: true });
});

/* ============================================================================
 * MODULE 1: ADMISSIONS API (Super Admin + Admission Admin)
 * ========================================================================== */

app.get('/api/admin/admissions', requireAdmissionsAccess, (_req, res) => {
  res.json({ success: true, data: store.getAdmissions() });
});

app.post('/api/admin/admissions', requireAdmissionsAccess, (req, res) => {
  const list = store.getAdmissions();
  const payload = req.body || {};
  const formCfg = store.getAdmissionFormConfig();
  const activeSess =
    formCfg.sessions.find((s) => s.id === formCfg.activeSessionId) || formCfg.sessions[0];

  let nextId = payload.id;
  if (!nextId && activeSess) {
    const seq = Number(activeSess.nextSequenceNumber || list.length + 1);
    nextId = `${activeSess.applicationIdPrefix || 'CMS-'}${String(seq).padStart(4, '0')}`;
    activeSess.nextSequenceNumber = seq + 1;
    store.saveAdmissionFormConfig(formCfg);
  }

  const entry = makeAuditEntry(
    req.adminAccount,
    'Enquiry Created',
    `Logged ${payload.enquiryType || 'Walk-in Enquiry'} for ${payload.student?.fullName || 'Applicant'} (${payload.student?.classApplying || 'Unspecified'}).`
  );

  const item = {
    ...payload,
    id: nextId || `CMS-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`,
    submittedAt: payload.submittedAt || new Date().toISOString(),
    status: payload.status || 'New Enquiry',
    enquiryType: payload.enquiryType || 'Walk-in Enquiry',
    sessionYear: payload.sessionYear || (activeSess && activeSess.academicYear) || '2026–2027',
    auditLog: [entry, ...(Array.isArray(payload.auditLog) ? payload.auditLog : [])],
  };
  list.unshift(item);
  store.saveAdmissions(list);
  res.status(201).json({ success: true, data: item });
});

app.patch('/api/admin/admissions/:id', requireAdmissionsAccess, (req, res) => {
  const list = store.getAdmissions();
  const idx = list.findIndex((item) => item.id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Application not found.' });

  const prev = list[idx];
  const patch = req.body || {};
  const newLogs = [];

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
  res.json({ success: true, data: updated });
});

app.post('/api/admin/admissions/:id/audit', requireAdmissionsAccess, (req, res) => {
  const list = store.getAdmissions();
  const idx = list.findIndex((item) => item.id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Application not found.' });

  const { action, details } = req.body || {};
  const entry = makeAuditEntry(
    req.adminAccount,
    String(action || 'Parent Follow-up').trim(),
    String(details || 'Contacted parent / guardian.').trim()
  );
  const existingLogs = Array.isArray(list[idx].auditLog) ? list[idx].auditLog : [];
  list[idx] = { ...list[idx], auditLog: [entry, ...existingLogs] };
  store.saveAdmissions(list);
  res.status(201).json({ success: true, data: list[idx] });
});

app.post('/api/admin/admissions/bulk-status', requireAdmissionsAccess, (req, res) => {
  const { ids, status } = req.body || {};
  if (!Array.isArray(ids) || ids.length === 0 || !status) {
    return res.status(400).json({ success: false, message: 'Provide application IDs and target status.' });
  }
  const idSet = new Set(ids);
  const list = store.getAdmissions();
  const updatedList = list.map((item) => {
    if (!idSet.has(item.id) || item.status === status) return item;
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
      auditLog: [entry, ...(Array.isArray(item.auditLog) ? item.auditLog : [])],
    };
  });
  store.saveAdmissions(updatedList);
  res.json({ success: true, data: updatedList });
});

app.delete('/api/admin/admissions/:id', requireAdmissionsAccess, (req, res) => {
  const list = store.getAdmissions();
  const next = list.filter((item) => item.id !== req.params.id);
  if (next.length === list.length) {
    return res.status(404).json({ success: false, message: 'Application not found.' });
  }
  store.saveAdmissions(next);
  res.json({ success: true });
});

// Public endpoint so the admissions.html form can also persist directly to the server
app.post('/api/public/admissions', (req, res) => {
  const list = store.getAdmissions();
  const raw = req.body || {};
  if (!raw.student || !raw.student.fullName) {
    return res.status(400).json({ success: false, message: 'Missing student details.' });
  }

  // Generate sequential Application ID from active session prefix if not provided
  const formCfg = store.getAdmissionFormConfig();
  const activeSess =
    (formCfg.publishedSessions && formCfg.publishedSessions[formCfg.activeSessionId]) ||
    formCfg.sessions.find((s) => s.id === formCfg.activeSessionId) ||
    formCfg.sessions[0];
  const draftSess = formCfg.sessions.find((s) => s.id === formCfg.activeSessionId) || activeSess;

  const paymentEnabled = Boolean(activeSess && activeSess.submission && activeSess.submission.paymentEnabled);

  let generatedId = raw.id;
  if (!generatedId && draftSess) {
    const seq = Number(draftSess.nextSequenceNumber || list.length + 1);
    generatedId = `${draftSess.applicationIdPrefix || 'CMS-'}${String(seq).padStart(4, '0')}`;
    draftSess.nextSequenceNumber = seq + 1;
    if (formCfg.publishedSessions && formCfg.publishedSessions[draftSess.id]) {
      formCfg.publishedSessions[draftSess.id].nextSequenceNumber = seq + 1;
    }
    store.saveAdmissionFormConfig(formCfg);
  }

  // Helper to persist uploaded/cropped passport photo data URLs to uploads/
  function persistPassportDataUrl(rawUrl, prefixTag) {
    if (typeof rawUrl !== 'string' || !rawUrl.startsWith('data:image/')) {
      return rawUrl || '';
    }
    const match = rawUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
    if (!match) return '';
    const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
    const safeId = String(generatedId || Date.now()).replace(/[^a-zA-Z0-9-_]/g, '');
    const filename = `${prefixTag}-${safeId}-${Date.now()}.${ext}`;
    try {
      fs.writeFileSync(path.join(UPLOADS_DIR, filename), Buffer.from(match[2], 'base64'));
      return `/uploads/${filename}`;
    } catch (err) {
      console.warn(`Could not save ${prefixTag} to disk:`, err.message);
      return '';
    }
  }

  const savedPhotoUrl = persistPassportDataUrl(raw.student.photoUrl, 'student-photo');
  const savedFatherPhotoUrl = persistPassportDataUrl(
    (raw.parent && raw.parent.fatherPhotoUrl) || (raw.father && raw.father.photoUrl),
    'father-photo'
  );
  const savedMotherPhotoUrl = persistPassportDataUrl(
    (raw.parent && raw.parent.motherPhotoUrl) || (raw.mother && raw.mother.photoUrl),
    'mother-photo'
  );

  // Authoritatively compute fee based on Super Admin's payment toggle
  const chosenClass = raw.student.classApplying || 'Nursery';
  const gradeRule =
    activeSess && Array.isArray(activeSess.grades)
      ? activeSess.grades.find((g) => g.name === chosenClass)
      : null;
  const authoritativeFee = gradeRule
    ? Number(gradeRule.fee || 0)
    : Number((activeSess && activeSess.submission && activeSess.submission.defaultFeeAmount) || 150);

  let normalizedPayment;
  let submissionState;
  let initialAuditAction;
  let initialAuditDetails;

  if (!paymentEnabled) {
    normalizedPayment = {
      amount: 0,
      currency: 'INR',
      status: 'Free',
      method: 'No Fee Required',
      reference: 'FEE-DISABLED',
    };
    submissionState = 'Submitted (No Fee Required)';
    initialAuditAction = 'Application Submitted (No Fee Required)';
    initialAuditDetails = `Online admission form submitted directly for ${chosenClass} while Application Fee is disabled.`;
  } else if (raw.payment && raw.payment.status === 'Paid' && raw.payment.reference) {
    normalizedPayment = {
      amount: Number(raw.payment.amount || authoritativeFee),
      currency: 'INR',
      status: 'Paid',
      method: String(raw.payment.method || 'Online'),
      reference: String(raw.payment.reference),
      paidAt: raw.payment.paidAt || new Date().toISOString(),
    };
    submissionState = 'Submitted (Paid)';
    initialAuditAction = 'Application Submitted (Paid)';
    initialAuditDetails = `Online application submitted with fee ₹${normalizedPayment.amount} paid via ${normalizedPayment.method} (Ref: ${normalizedPayment.reference}).`;
  } else {
    normalizedPayment = {
      amount: authoritativeFee,
      currency: 'INR',
      status: 'Pending',
      method: '',
      reference: '',
    };
    submissionState = 'Payment Pending';
    initialAuditAction = 'Draft Saved — Payment Pending';
    initialAuditDetails = `Application draft recorded for ${chosenClass}. Redirected to Payment Checkout (Fee: ₹${authoritativeFee}).`;
  }

  const nowIso = raw.submittedAt || new Date().toISOString();
  const normalized = {
    id: generatedId || `CMS-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`,
    submittedAt: nowIso,
    status: raw.status || (paymentEnabled ? 'Pending' : 'New Enquiry'),
    submissionState,
    enquiryType: raw.enquiryType || 'Online Application',
    sessionYear: raw.sessionYear || (activeSess && activeSess.academicYear) || '2026–2027',
    schemaVersion: raw.schemaVersion || (activeSess && activeSess.version) || 1,
    customFields: raw.customFields && typeof raw.customFields === 'object' ? raw.customFields : {},
    student: {
      fullName: raw.student.fullName || '',
      dob: raw.student.dob || '',
      gender: raw.student.gender || '',
      classApplying: chosenClass,
      nationality: raw.student.nationality || 'Indian',
      religion: raw.student.religion || '',
      bloodGroup: raw.student.bloodGroup || '',
      aadhaar: raw.student.aadhaar || '',
      mobile: raw.student.mobile || '',
      photoUrl: savedPhotoUrl,
    },
    parent: {
      fatherName: (raw.father && raw.father.name) || (raw.parent && raw.parent.fatherName) || '',
      fatherOccupation: (raw.father && raw.father.occupation) || (raw.parent && raw.parent.fatherOccupation) || '',
      fatherQualification: (raw.father && raw.father.qualification) || (raw.parent && raw.parent.fatherQualification) || '',
      motherName: (raw.mother && raw.mother.name) || (raw.parent && raw.parent.motherName) || '',
      motherOccupation: (raw.mother && raw.mother.occupation) || (raw.parent && raw.parent.motherOccupation) || '',
      motherQualification: (raw.mother && raw.mother.qualification) || (raw.parent && raw.parent.motherQualification) || '',
      phone: (raw.father && raw.father.mobile) || (raw.mother && raw.mother.mobile) || (raw.parent && raw.parent.phone) || '',
      alternatePhone: (raw.mother && raw.mother.mobile) || (raw.parent && raw.parent.alternatePhone) || '',
      email: (raw.father && raw.father.email) || (raw.parent && raw.parent.email) || '',
      annualIncome: (raw.father && raw.father.income) || (raw.parent && raw.parent.annualIncome) || '',
      fatherPhotoUrl: savedFatherPhotoUrl,
      motherPhotoUrl: savedMotherPhotoUrl,
    },
    address: {
      street: (raw.address && (raw.address.street || raw.address.address)) || '',
      city: (raw.address && raw.address.city) || 'Purnea',
      district: (raw.address && raw.address.district) || 'Purnea',
      state: (raw.address && raw.address.state) || 'Bihar',
      pin: (raw.address && raw.address.pin) || '',
    },
    previousSchool: {
      name: (raw.previousSchool && raw.previousSchool.name) || 'N/A',
      board: (raw.previousSchool && raw.previousSchool.board) || '',
      lastClass: (raw.previousSchool && raw.previousSchool.lastClass) || '',
      tcNo: (raw.previousSchool && raw.previousSchool.tcNo) || '',
      tcDate: (raw.previousSchool && raw.previousSchool.tcDate) || '',
    },
    payment: normalizedPayment,
    documents: Array.isArray(raw.documents) ? raw.documents : [],
    notes: raw.notes || '',
    interview: raw.interview || null,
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

  const existingIdx = list.findIndex((item) => item.id === normalized.id);
  if (existingIdx === -1) {
    list.unshift(normalized);
  } else {
    list[existingIdx] = {
      ...list[existingIdx],
      ...normalized,
      auditLog: [...normalized.auditLog, ...(list[existingIdx].auditLog || [])],
    };
  }
  store.saveAdmissions(list);
  res.status(201).json({ success: true, data: normalized });
});

// Public endpoint: load pending draft summary for payment checkout page (?appId=...)
app.get('/api/public/admissions/pending/:id', (req, res) => {
  const list = store.getAdmissions();
  const found = list.find(
    (item) => String(item.id || '').toLowerCase() === String(req.params.id || '').trim().toLowerCase()
  );
  if (!found) {
    return res.status(404).json({ success: false, message: 'Pending application not found.' });
  }
  const formCfg = store.getAdmissionFormConfig();
  const activeSess =
    (formCfg.publishedSessions && formCfg.publishedSessions[formCfg.activeSessionId]) ||
    formCfg.sessions.find((s) => s.id === formCfg.activeSessionId) ||
    formCfg.sessions[0];

  res.json({
    success: true,
    data: {
      id: found.id,
      submittedAt: found.submittedAt,
      sessionYear: found.sessionYear,
      status: found.status,
      submissionState: found.submissionState,
      student: {
        fullName: found.student.fullName,
        classApplying: found.student.classApplying,
      },
      parent: {
        fatherName: found.parent.fatherName,
        motherName: found.parent.motherName,
        phone: found.parent.phone,
        email: found.parent.email,
      },
      payment: found.payment,
    },
    gatewayConfig: activeSess ? activeSess.submission : null,
  });
});

// Public endpoint: finalize payment on a saved draft application
app.post('/api/public/admissions/:id/complete-payment', (req, res) => {
  const list = store.getAdmissions();
  const idx = list.findIndex(
    (item) => String(item.id || '').toLowerCase() === String(req.params.id || '').trim().toLowerCase()
  );
  if (idx === -1) {
    return res.status(404).json({ success: false, message: 'Application not found.' });
  }

  const { method, reference, amount } = req.body || {};
  const paidAt = new Date().toISOString();
  const txnRef =
    String(reference || '').trim() ||
    `TXN${Date.now().toString().slice(-10)}${Math.floor(Math.random() * 90 + 10)}`;
  const prev = list[idx];
  const paidAmount = Number(amount || (prev.payment && prev.payment.amount) || 150);
  const payMethod = String(method || 'UPI').trim();

  const paymentAudit = {
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 999)}`,
    timestamp: paidAt,
    actorId: 'payment-gateway',
    actorName: 'Online Payment Checkout',
    actorRole: 'admission_admin',
    action: 'Submitted (Paid)',
    details: `Application fee ₹${paidAmount} received via ${payMethod} (Transaction ID: ${txnRef}).`,
  };

  const updated = {
    ...prev,
    status: prev.status === 'Pending' ? 'New Enquiry' : prev.status,
    submissionState: 'Submitted (Paid)',
    payment: {
      ...(prev.payment || {}),
      amount: paidAmount,
      currency: 'INR',
      status: 'Paid',
      method: payMethod,
      reference: txnRef,
      paidAt,
    },
    auditLog: [paymentAudit, ...(Array.isArray(prev.auditLog) ? prev.auditLog : [])],
  };

  list[idx] = updated;
  store.saveAdmissions(list);

  // Feed completed payment into 24-hour gateway health telemetry
  const activeMeta = gatewayEngine.getPublicCheckoutMeta().active;
  gatewayEngine.recordTransactionEvent({
    providerName:
      payMethod === 'UPI QR' || payMethod === 'Manual Offline'
        ? 'manual_upi'
        : (activeMeta && activeMeta.providerName) || 'razorpay',
    status: 'success',
    amount: paidAmount,
    latencyMs: 180,
    usedFallback: false,
    orderId: txnRef,
  });

  res.json({
    success: true,
    data: {
      id: updated.id,
      status: updated.status,
      submissionState: updated.submissionState,
      payment: updated.payment,
      studentName: updated.student.fullName,
      classApplying: updated.student.classApplying,
      parentPhone: updated.parent.phone,
    },
  });
});

// Public endpoint: Parent Application Status Tracker (/admission-status)
app.post('/api/public/admission-status', (req, res) => {
  const rawId = String((req.body && req.body.applicationId) || '').trim().toLowerCase();
  const rawPhone = String((req.body && req.body.phone) || '').replace(/\D/g, '');
  const last10 = rawPhone.slice(-10);

  if (!rawId || last10.length < 7) {
    return res.status(400).json({
      success: false,
      message: 'Please enter both your Application ID and Registered Mobile Number.',
    });
  }

  const list = store.getAdmissions();
  const match = list.find((item) => {
    if (String(item.id || '').trim().toLowerCase() !== rawId) return false;
    const phones = [
      item.parent && item.parent.phone,
      item.parent && item.parent.alternatePhone,
      item.student && item.student.mobile,
    ]
      .filter(Boolean)
      .map((p) => String(p).replace(/\D/g, '').slice(-10));
    return phones.some((p) => p && (p === last10 || p.endsWith(last10) || last10.endsWith(p)));
  });

  if (!match) {
    return res.status(404).json({
      success: false,
      message:
        'No matching application was found. Please double-check your Application ID and the registered mobile number.',
    });
  }

  const maskPhone = (p) => {
    const d = String(p || '').replace(/\D/g, '');
    if (d.length < 4) return '—';
    return `+91 ••••• •${d.slice(-4)}`;
  };

  const payObj = match.payment || { amount: 0, status: 'Pending', method: '', reference: '' };
  const isFeeWaived =
    payObj.status === 'Free' ||
    payObj.method === 'Waived' ||
    payObj.method === 'No Fee Required' ||
    (payObj.amount === 0 && payObj.status !== 'Pending');

  res.json({
    success: true,
    data: {
      id: match.id,
      sessionYear: match.sessionYear || '2026–2027',
      submittedAt: match.submittedAt,
      status: match.status,
      submissionState:
        match.submissionState ||
        (isFeeWaived
          ? 'Submitted (No Fee Required)'
          : payObj.status === 'Paid'
            ? 'Submitted (Paid)'
            : 'Payment Pending'),
      student: {
        fullName: match.student.fullName,
        classApplying: match.student.classApplying,
        dob: match.student.dob || '',
        gender: match.student.gender || '',
        photoUrl: match.student.photoUrl || '',
      },
      parent: {
        fatherName: match.parent.fatherName || '',
        motherName: match.parent.motherName || '',
        maskedPhone: maskPhone(match.parent.phone),
      },
      payment: {
        amount: payObj.amount || 0,
        status: isFeeWaived ? 'Free' : payObj.status || 'Pending',
        method: payObj.method || '',
        reference: payObj.reference || '',
        paidAt: payObj.paidAt || null,
      },
      interview: match.interview || null,
      documentsCount: Array.isArray(match.documents) ? match.documents.length : 0,
    },
  });
});

/* ============================================================================
 * MODULE 6: ADMISSION FORM EDITOR & SESSION SETTINGS API (Super Admin Only)
 * (Plus read-only active session summary for Admission Monitoring)
 * ========================================================================== */

app.get('/api/admin/admission-form/summary', requireAdmissionsAccess, (_req, res) => {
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
  res.status(201).json({ success: true, data: cfg, createdSessionId: created.id });
});

app.put('/api/admin/admission-form/sessions/:sessionId/draft', requireSuperAdmin, (req, res) => {
  const cfg = store.getAdmissionFormConfig();
  const idx = cfg.sessions.findIndex((s) => s.id === req.params.sessionId);
  if (idx === -1) return res.status(404).json({ success: false, message: 'Session not found.' });
  const now = new Date().toISOString();
  cfg.sessions[idx] = {
    ...cfg.sessions[idx],
    ...req.body,
    id: cfg.sessions[idx].id,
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
  const nextVersion = prev.lastPublishedAt ? Number(prev.version || 1) + 1 : Number(prev.version || 1);
  const publishedSession = {
    ...prev,
    ...(req.body && req.body.session ? req.body.session : req.body || {}),
    id: prev.id,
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
  if (req.body && req.body.setAsActive) {
    cfg.activeSessionId = prev.id;
  }
  store.saveAdmissionFormConfig(cfg);
  res.json({ success: true, data: cfg });
});

app.post('/api/admin/admission-form/sessions/:sessionId/activate', requireSuperAdmin, (req, res) => {
  const cfg = store.getAdmissionFormConfig();
  const target = cfg.sessions.find((s) => s.id === req.params.sessionId);
  if (!target) return res.status(404).json({ success: false, message: 'Session not found.' });
  cfg.activeSessionId = target.id;
  // Ensure there is a published snapshot when activating so public page immediately reflects it
  if (!cfg.publishedSessions[target.id]) {
    const now = new Date().toISOString();
    target.schemaStatus = 'Published';
    target.lastPublishedAt = now;
    cfg.publishedSessions[target.id] = JSON.parse(JSON.stringify(target));
  }
  store.saveAdmissionFormConfig(cfg);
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
  res.json({ success: true, data: cfg });
});

app.delete('/api/admin/admission-form/sessions/:sessionId', requireSuperAdmin, (req, res) => {
  const cfg = store.getAdmissionFormConfig();
  if (cfg.activeSessionId === req.params.sessionId) {
    return res.status(400).json({ success: false, message: 'Cannot delete the currently active academic session.' });
  }
  cfg.sessions = cfg.sessions.filter((s) => s.id !== req.params.sessionId);
  store.saveAdmissionFormConfig(cfg);
  res.json({ success: true, data: cfg });
});

// Public endpoint consumed by admissions.html to render the active published admission form
app.get('/api/public/admission-form', (_req, res) => {
  const cfg = store.getAdmissionFormConfig();
  const activeSession =
    (cfg.publishedSessions && cfg.publishedSessions[cfg.activeSessionId]) ||
    cfg.sessions.find((s) => s.id === cfg.activeSessionId) ||
    cfg.sessions[0];

  const today = new Date().toISOString().slice(0, 10);
  let effectiveWindowStatus = activeSession.window.status;
  if (effectiveWindowStatus === 'open') {
    if (activeSession.window.startDate && today < activeSession.window.startDate) {
      effectiveWindowStatus = 'closed';
    } else if (activeSession.window.closingDate && today > activeSession.window.closingDate) {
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

  res.json({
    success: true,
    session: activeSession,
    effectiveWindowStatus,
    countsByGrade,
  });
});

/* ============================================================================
 * MODULE 2: WEB CONTROL (VISUAL PAGE BUILDER) API
 * ========================================================================== */

app.get('/api/admin/pages', requireSuperAdmin, (_req, res) => {
  res.json({ success: true, data: store.getPages() });
});

app.get('/api/admin/pages/:slug', requireSuperAdmin, (req, res) => {
  const pages = store.getPages();
  const page = pages[req.params.slug];
  if (!page) return res.status(404).json({ success: false, message: 'Page not found.' });
  res.json({ success: true, data: page });
});

app.put('/api/admin/pages/:slug', requireSuperAdmin, (req, res) => {
  const pages = store.getPages();
  const slug = req.params.slug;
  const existing = pages[slug] || { slug, title: slug, route: `/${slug}.html` };
  const now = new Date().toISOString();
  const nextPage = {
    ...existing,
    ...req.body,
    slug,
    lastSavedAt: now,
    status: req.body.status === 'Published' ? 'Published' : 'Draft',
  };
  pages[slug] = nextPage;
  store.savePages(pages);
  res.json({ success: true, data: nextPage });
});

app.post('/api/admin/pages/:slug/publish', requireSuperAdmin, (req, res) => {
  const pages = store.getPages();
  const slug = req.params.slug;
  const existing = pages[slug] || { slug, title: slug, route: `/${slug}.html` };
  const now = new Date().toISOString();
  const nextPage = {
    ...existing,
    ...req.body,
    slug,
    blocks: Array.isArray(req.body.blocks) ? req.body.blocks : existing.blocks || [],
    publishedBlocks: Array.isArray(req.body.blocks) ? req.body.blocks : existing.blocks || [],
    lastSavedAt: now,
    lastPublishedAt: now,
    status: 'Published',
  };
  pages[slug] = nextPage;
  store.savePages(pages);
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
  upload.array('files', 15)(req, res, (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: err.message || 'Upload failed.' });
    }
    const files = req.files || [];
    if (!files.length) {
      return res.status(400).json({ success: false, message: 'No files received.' });
    }
    const list = store.getMedia();
    const category = req.body.category || 'Campus';
    const showOnWebsite = req.body.showOnWebsite !== 'false';
    const customTitle = (req.body.title || '').trim();
    const customAlt = (req.body.altText || '').trim();

    const created = files.map((file, index) => {
      const isVideo = file.mimetype.startsWith('video/');
      const url = `/uploads/${file.filename}`;
      const baseTitle = path.basename(file.originalname, path.extname(file.originalname)).replace(/[-_]+/g, ' ');
      return {
        id: `med-${Date.now()}-${index}`,
        title: files.length === 1 && customTitle ? customTitle : baseTitle,
        altText: files.length === 1 && customAlt ? customAlt : baseTitle,
        caption: '',
        type: isVideo ? 'video' : 'image',
        source: 'local',
        url,
        thumbnailUrl: isVideo ? '/assets/homepage-hero-school.png' : url,
        mimeType: file.mimetype,
        size: file.size,
        category,
        showOnWebsite,
        uploadedAt: new Date().toISOString(),
      };
    });

    const nextList = [...created, ...list];
    store.saveMedia(nextList);
    const enriched = store.computeMediaUsage(created, store.getPages(), store.getNews());
    res.status(201).json({ success: true, data: enriched });
  });
});

app.post('/api/admin/media/external', requireSuperAdmin, (req, res) => {
  const { title, altText, caption, url, embedUrl, thumbnailUrl, source, category, showOnWebsite } = req.body || {};
  if (!url) return res.status(400).json({ success: false, message: 'Video URL is required.' });
  const list = store.getMedia();
  const created = {
    id: `med-${Date.now()}`,
    title: (title || 'External School Video').trim(),
    altText: (altText || title || 'School Video').trim(),
    caption: (caption || '').trim(),
    type: 'video',
    source: source || 'youtube',
    url: url.trim(),
    embedUrl: embedUrl || url.trim(),
    thumbnailUrl: thumbnailUrl || '/assets/homepage-hero-school.png',
    mimeType: `video/${source || 'external'}`,
    size: 0,
    category: category || 'Events',
    showOnWebsite: showOnWebsite !== false,
    uploadedAt: new Date().toISOString(),
  };
  list.unshift(created);
  store.saveMedia(list);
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
    ...(title !== undefined ? { title } : {}),
    ...(altText !== undefined ? { altText } : {}),
    ...(caption !== undefined ? { caption } : {}),
    ...(category !== undefined ? { category } : {}),
    ...(showOnWebsite !== undefined ? { showOnWebsite: Boolean(showOnWebsite) } : {}),
  };
  store.saveMedia(list);
  const [enriched] = store.computeMediaUsage([list[idx]], store.getPages(), store.getNews());
  res.json({ success: true, data: enriched });
});

function removeLocalUpload(asset) {
  if (asset && asset.url && asset.url.startsWith('/uploads/')) {
    const filePath = path.join(UPLOADS_DIR, path.basename(asset.url));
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
  removeLocalUpload(target);
  store.saveMedia(list.filter((m) => m.id !== req.params.id));
  res.json({ success: true });
});

app.post('/api/admin/media/bulk-delete', requireSuperAdmin, (req, res) => {
  const ids = Array.isArray(req.body && req.body.ids) ? req.body.ids : [];
  const idSet = new Set(ids);
  const list = store.getMedia();
  list.forEach((m) => {
    if (idSet.has(m.id)) removeLocalUpload(m);
  });
  store.saveMedia(list.filter((m) => !idSet.has(m.id)));
  res.json({ success: true, deletedCount: ids.length });
});

/* ============================================================================
 * MODULE 4: NEWS & ANNOUNCEMENTS API
 * ========================================================================== */

app.get('/api/admin/news', requireSuperAdmin, (_req, res) => {
  res.json({ success: true, data: store.getNews() });
});

app.post('/api/admin/news', requireSuperAdmin, (req, res) => {
  const list = store.getNews();
  const payload = req.body || {};
  if (!payload.title || !payload.title.trim()) {
    return res.status(400).json({ success: false, message: 'Headline title is required.' });
  }
  const item = {
    id: `news-${Date.now()}`,
    title: payload.title.trim(),
    slug:
      (payload.slug || payload.title)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || `post-${Date.now()}`,
    excerpt: (payload.excerpt || '').trim(),
    content: payload.content || '',
    category: payload.category || 'Academic',
    status: payload.status || 'Draft',
    coverImage: payload.coverImage || '/assets/cms-students-hero.png',
    publishDate: payload.publishDate || new Date().toISOString().slice(0, 10),
    expiryDate: payload.expiryDate || '',
    pinToTicker: Boolean(payload.pinToTicker),
    featured: Boolean(payload.featured),
    author: payload.author || req.adminUser || 'Administrator',
    updatedAt: new Date().toISOString(),
  };
  list.unshift(item);
  store.saveNews(list);
  res.status(201).json({ success: true, data: item });
});

app.patch('/api/admin/news/:id', requireSuperAdmin, (req, res) => {
  const list = store.getNews();
  const idx = list.findIndex((n) => n.id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, message: 'News post not found.' });
  list[idx] = {
    ...list[idx],
    ...req.body,
    id: list[idx].id,
    updatedAt: new Date().toISOString(),
  };
  store.saveNews(list);
  res.json({ success: true, data: list[idx] });
});

app.delete('/api/admin/news/:id', requireSuperAdmin, (req, res) => {
  const list = store.getNews();
  const next = list.filter((n) => n.id !== req.params.id);
  if (next.length === list.length) {
    return res.status(404).json({ success: false, message: 'News post not found.' });
  }
  store.saveNews(next);
  res.json({ success: true });
});

/* ============================================================================
 * MODULE 5: SOCIAL MEDIA & INTEGRATIONS API
 * ========================================================================== */

app.get('/api/admin/social-links', requireSuperAdmin, (_req, res) => {
  res.json({ success: true, data: store.getSocial() });
});

app.put('/api/admin/social-links', requireSuperAdmin, (req, res) => {
  const next = {
    ...req.body,
    updatedAt: new Date().toISOString(),
  };
  store.saveSocial(next);
  res.json({ success: true, data: next });
});

/* ============================================================================
 * PUBLIC CMS BRIDGE ENDPOINT (Consumed by live website pages)
 * ========================================================================== */

app.get('/api/public/cms-config', (_req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const social = store.getSocial();
  const news = store.getNews().filter((post) => {
    if (post.status !== 'Published') return false;
    if (post.expiryDate && post.expiryDate < today) return false;
    return true;
  });
  const media = store.getMedia().filter((m) => m.showOnWebsite);
  const pages = store.getPages();
  res.json({
    success: true,
    social,
    tickerNews: news.filter((p) => p.pinToTicker),
    featuredNews: news.filter((p) => p.featured).slice(0, 4),
    publishedNews: news,
    media,
    pages,
  });
});

/* ============================================================================
 * MODULE 9: DYNAMIC PAYMENT GATEWAY INTEGRATIONS (Super Admin Only) + AUDIT LOG
 * ========================================================================== */

app.get('/api/admin/audit-log', requireSuperAdmin, (req, res) => {
  const result = auditLog.query({
    q: req.query.q,
    module: req.query.module,
    actor: req.query.actor,
    from: req.query.from,
    to: req.query.to,
    limit: req.query.limit,
  });
  res.json({ success: true, data: result });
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

function handleUpdateGateway(req, res) {
  const origin = getRequestOrigin(req);
  const actorName = (req.adminAccount && (req.adminAccount.fullName || req.adminAccount.username)) || 'Super Admin';
  const result = gatewayEngine.updateGateway(req.params.id, req.body || {}, actorName, origin);
  if (result.error) {
    return res.status(result.status || 400).json({ success: false, message: result.error });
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

app.post('/api/admin/payment-gateways/:id/test', requireSuperAdmin, async (req, res) => {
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
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Connection test failed.' });
  }
});

/* ============================================================================
 * DYNAMIC CHECKOUT INITIATION, PUBLIC META & WEBHOOK RECEIVER
 * ========================================================================== */

app.get('/api/public/payment-checkout-config', (_req, res) => {
  res.json({ success: true, data: gatewayEngine.getPublicCheckoutMeta() });
});

app.post('/api/payment/initiate', async (req, res) => {
  const { amount, customerName, customerEmail, applicationId } = req.body || {};

  if (!amount || !customerName) {
    return res.status(400).json({ success: false, message: 'Missing required fields (amount, customerName).' });
  }

  try {
    const order = await gatewayEngine.initiatePayment({
      amount: Number(amount),
      customerName: String(customerName),
      customerEmail: String(customerEmail || ''),
      applicationId: String(applicationId || ''),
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

app.post('/api/webhooks/:gateway', (req, res) => {
  const providerName = String(req.params.gateway || '').trim();
  const sigHeader =
    req.headers['x-razorpay-signature'] ||
    req.headers['x-webhook-signature'] ||
    req.headers['stripe-signature'] ||
    req.headers['x-verify'] ||
    '';

  const verification = gatewayEngine.verifyWebhook(providerName, req.body, sigHeader);
  if (!verification.ok) {
    return res.status(verification.status || 401).json({
      success: false,
      message: verification.reason || 'Webhook verification failed.',
    });
  }

  const eventBody = req.body || {};
  const appId =
    eventBody.applicationId ||
    (eventBody.notes && eventBody.notes.applicationId) ||
    (eventBody.payload && eventBody.payload.payment && eventBody.payload.payment.entity && eventBody.payload.payment.entity.notes && eventBody.payload.payment.entity.notes.applicationId) ||
    '';
  const txnStatus = String(eventBody.status || eventBody.event || 'success').toLowerCase();
  const isFailed = txnStatus.includes('fail');

  gatewayEngine.recordTransactionEvent({
    providerName,
    status: isFailed ? 'failed' : 'success',
    amount: Number(eventBody.amount || 0),
    latencyMs: 120,
    usedFallback: false,
    orderId: String(eventBody.orderId || eventBody.transactionId || appId || ''),
  });

  if (appId && !isFailed) {
    const list = store.getAdmissions();
    const idx = list.findIndex((a) => String(a.id).toLowerCase() === String(appId).toLowerCase());
    if (idx !== -1 && list[idx].payment && list[idx].payment.status !== 'Paid') {
      const ref = String(eventBody.transactionId || eventBody.paymentId || `WH-${Date.now()}`);
      list[idx].payment.status = 'Paid';
      list[idx].payment.method = verification.gateway ? verification.gateway.displayName : providerName;
      list[idx].payment.reference = ref;
      list[idx].payment.paidAt = new Date().toISOString();
      list[idx].submissionState = 'Submitted (Paid)';
      list[idx].auditLog = [
        {
          id: `aud-wh-${Date.now()}`,
          timestamp: new Date().toISOString(),
          actorId: 'webhook',
          actorName: `${providerName} Webhook`,
          actorRole: 'admission_admin',
          action: 'Webhook Payment Confirmed',
          details: `Verified webhook marked payment as Paid (Ref: ${ref}).`,
        },
        ...(Array.isArray(list[idx].auditLog) ? list[idx].auditLog : []),
      ];
      store.saveAdmissions(list);
    }
  }

  return res.json({ success: true, verified: true, providerName });
});

function decrypt(text, key) {
  const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(key, 'utf8'), Buffer.alloc(16, 0));
  let decrypted = decipher.update(text, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

app.post('/api/payment/callback', (req, res) => {
  const { msg } = req.body;

  if (!msg) {
    return res.redirect('/payment-failed.html');
  }

  try {
    const decryptedData = decrypt(msg, process.env.SIB_WORKING_KEY);
    const isSuccess = decryptedData.includes('SUCCESS');

    if (isSuccess) {
      res.redirect('/payment.html?status=success');
    } else {
      res.redirect('/payment.html?status=failed');
    }
  } catch (err) {
    console.error('Callback error:', err);
    res.redirect('/payment.html?status=failed');
  }
});

/* ============================================================================
 * STATIC & ADMIN SPA SERVING
 * ========================================================================== */

// Redirect legacy admin-dashboard.html directly into the new Admin Console
app.get('/admin-dashboard.html', (_req, res) => {
  res.redirect('/admin');
});

app.use('/uploads', express.static(UPLOADS_DIR));

const ADMIN_DIST = path.join(__dirname, 'admin', 'dist');
app.use('/admin', express.static(ADMIN_DIST));
app.get(/^\/admin(\/.*)?$/, (_req, res) => {
  const indexFile = path.join(ADMIN_DIST, 'index.html');
  if (fs.existsSync(indexFile)) {
    return res.sendFile(indexFile);
  }
  res
    .status(503)
    .send('Admin dashboard build not found. Run "npm run build:admin" and refresh.');
});

// Clean public route for Parent Application Status Tracker
app.get('/admission-status', (_req, res) => {
  res.sendFile(path.join(__dirname, 'admission-status.html'));
});

// Public school website static files
app.use(express.static(path.join(__dirname, './')));

app.listen(PORT, () => {
  console.log(`CMS Backend Server running at http://localhost:${PORT}`);
  console.log(`Public Website:   http://localhost:${PORT}/`);
  console.log(`Admin Dashboard:  http://localhost:${PORT}/admin`);
});
