'use strict';
/**
 * Control Center: global audit log, system settings (incl. maintenance mode)
 * and granular per-account permissions.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { str, isEmail, digits, clientIp } = require('./security');
const {
  AUDIT_LOG_RETENTION_MONTHS,
  getAuditLogCutoff,
  isAuditLogEligibleForCleanup,
} = require('./retention');

/* ---------------------------------------------------------------- permissions */

const PERMISSIONS = [
  { key: 'admissions.view', label: 'View admissions' },
  { key: 'admissions.edit', label: 'Update applications, notes & interviews' },
  { key: 'admissions.approve', label: 'Approve, enrol or reject applicants' },
  { key: 'admissions.documents', label: 'Verify uploaded documents' },
  { key: 'admissions.export', label: 'Export student & applicant data' },
  { key: 'admissions.delete', label: 'Delete applications' },
  { key: 'content.edit', label: 'Edit News & Events and Life at CMS' },
];
const PERMISSION_KEYS = PERMISSIONS.map((p) => p.key);

const DEFAULT_ADMIN_PERMISSIONS = [
  'admissions.view',
  'admissions.edit',
  'admissions.approve',
  'admissions.documents',
  'admissions.export',
  'content.edit',
];

function effectivePermissions(user) {
  if (!user) return [];
  if (user.role === 'super_admin') return PERMISSION_KEYS.slice();
  if (Array.isArray(user.permissions)) return user.permissions.filter((p) => PERMISSION_KEYS.includes(p));
  return DEFAULT_ADMIN_PERMISSIONS.slice();
}

function hasPermission(user, key) {
  return effectivePermissions(user).includes(key);
}

function cleanPermissions(list) {
  if (!Array.isArray(list)) return undefined;
  return Array.from(new Set(list.filter((p) => PERMISSION_KEYS.includes(p))));
}

/* ------------------------------------------------------------------ audit log */

const AUDIT_FILE = 'audit-log.json';
const AUDIT_MAX = 20000;

function createAuditLog(dataDir) {
  const file = path.join(dataDir, AUDIT_FILE);
  let cache = null;

  function load() {
    if (cache) return cache;
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      cache = Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      cache = [];
      // An unreadable audit file must never be overwritten by the next entry: keep it aside for recovery
      if (!err || err.code !== 'ENOENT') {
        try {
          fs.renameSync(file, `${file}.corrupt-${Date.now()}`);
          console.error('Audit log file could not be read and was kept aside for recovery:', err && err.message);
        } catch {
          /* nothing to keep */
        }
      }
    }
    return cache;
  }
  function persist(nextList) {
    const dataToSave = Array.isArray(nextList) ? nextList : cache;
    const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    try {
      fs.writeFileSync(tmp, JSON.stringify(dataToSave, null, 2));
      fs.renameSync(tmp, file);
    } catch (err) {
      try {
        if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
      } catch {
        /* ignore */
      }
      throw err;
    }
  }

  /** Record an audit log entry. Recent entries (<6 months) are strictly immutable. */
  function record(req, { actor: explicitActor, action, module: mod, target, before, after, details }) {
    const actor = explicitActor || (req && req.adminAccount);
    const entry = {
      id: `log-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      at: new Date().toISOString(),
      actorId: actor ? actor.id : 'public',
      actorName: actor ? actor.fullName || actor.username : 'Public website',
      actorRole: actor ? actor.role : 'public',
      action: str(action, 120),
      module: str(mod, 40),
      target: str(target, 160),
      details: str(details, 600),
      before: before === undefined ? undefined : before,
      after: after === undefined ? undefined : after,
      ip: req ? clientIp(req) : '',
    };
    const list = load();
    list.unshift(entry);
    if (list.length > AUDIT_MAX) list.length = AUDIT_MAX;
    try {
      persist();
    } catch (err) {
      console.warn('Audit log write failed:', err.message);
    }
    return entry;
  }

  function query({ q, module: mod, actor, from, to, limit, eligibleOnly, now = new Date() }) {
    const all = load();
    const cutoff = getAuditLogCutoff(now);
    const eligibleCount = all.filter((r) => isAuditLogEligibleForCleanup(r, now)).length;
    let rows = all;
    if (eligibleOnly === true || eligibleOnly === '1' || eligibleOnly === 'true') {
      rows = rows.filter((r) => isAuditLogEligibleForCleanup(r, now));
    }
    if (mod) rows = rows.filter((r) => r.module === mod);
    if (actor) rows = rows.filter((r) => r.actorId === actor);
    if (from) rows = rows.filter((r) => r.at >= from);
    if (to) rows = rows.filter((r) => r.at <= `${to}T23:59:59.999Z`);
    if (q) {
      const needle = String(q).toLowerCase();
      rows = rows.filter((r) =>
        [r.action, r.module, r.target, r.details, r.actorName].some((v) =>
          String(v || '').toLowerCase().includes(needle)
        )
      );
    }
    const total = rows.length;
    const cap = Math.max(1, Math.min(Number(limit) || 500, 5000));
    return {
      total,
      rows: rows.slice(0, cap),
      eligibleCount,
      retentionMonths: AUDIT_LOG_RETENTION_MONTHS,
      cutoffDate: cutoff.toISOString(),
    };
  }

  /**
   * Permanently deletes ONLY audit logs strictly older than 6 months.
   * When `ids` is provided, rejects the entire request if any selected record is within the 6-month window.
   */
  function purgeEligible({ ids, now = new Date() } = {}) {
    const list = load();
    const cutoff = getAuditLogCutoff(now);

    if (Array.isArray(ids)) {
      const uniqueIds = Array.from(new Set(ids.map((x) => String(x || '').trim()).filter(Boolean)));
      if (uniqueIds.length === 0) {
        return { error: 'Select at least one eligible audit log to delete.', status: 400 };
      }
      const idSet = new Set(uniqueIds);
      const matched = list.filter((r) => idSet.has(r.id));
      const protectedRows = matched.filter((r) => !isAuditLogEligibleForCleanup(r, now));
      if (protectedRows.length > 0) {
        return {
          error: 'Only audit logs older than 6 months can be deleted.',
          status: 403,
          blockedIds: protectedRows.map((r) => r.id),
        };
      }
      const deletedIds = matched.map((r) => r.id);
      if (deletedIds.length > 0) {
        const delSet = new Set(deletedIds);
        const nextCache = list.filter((r) => !delSet.has(r.id));
        persist(nextCache);
        cache = nextCache;
      }
      const remaining = load();
      return {
        deletedCount: deletedIds.length,
        deletedIds,
        remainingTotal: remaining.length,
        eligibleCount: remaining.filter((r) => isAuditLogEligibleForCleanup(r, now)).length,
        cutoffDate: cutoff.toISOString(),
      };
    }

    const expired = list.filter((r) => isAuditLogEligibleForCleanup(r, now));
    const deletedIds = expired.map((r) => r.id);
    if (deletedIds.length > 0) {
      const delSet = new Set(deletedIds);
      const nextCache = list.filter((r) => !delSet.has(r.id));
      persist(nextCache);
      cache = nextCache;
    }
    const remaining = load();
    return {
      deletedCount: deletedIds.length,
      deletedIds,
      remainingTotal: remaining.length,
      eligibleCount: 0,
      cutoffDate: cutoff.toISOString(),
    };
  }

  return { record, query, purgeEligible };
}

/* ------------------------------------------------------------------- settings */

const SETTINGS_FILE = 'settings.json';

function defaultSettings() {
  return {
    maintenance: {
      enabled: false,
      message:
        'Our website is being updated and will be back shortly. For admissions please call +91 77829 54214.',
    },
    school: {
      name: 'Christ Mission School',
      phone: '+91 77829 54214',
      altPhone: '+91 87893 82907',
      email: 'cmsmirganj@gmail.com',
      address: 'India Mission Campus, Mirganj, Purnea, Bihar – 854304',
      website: 'www.christmissionschool.com',
    },
    academicYear: '2026–2027',
    admissionsBanner: {
      enabled: true,
      status: 'Open',
      text: 'Admissions Open for Academic Session 2026–27 (Nursery to Class 8)',
    },
    admissionsPage: {
      enabled: true,
      message:
        'Admissions are currently closed. Please check back later, or contact the school office for information about the next session.',
    },
    notificationEmail: 'cmsmirganj@gmail.com',
    sections: { homeNews: true, lifeGallery: true, careers: true },
    updatedAt: null,
    updatedBy: null,
  };
}

function createSettingsStore(dataDir) {
  const file = path.join(dataDir, SETTINGS_FILE);
  function get() {
    const base = defaultSettings();
    try {
      const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
      return {
        ...base,
        ...saved,
        maintenance: { ...base.maintenance, ...(saved.maintenance || {}) },
        school: { ...base.school, ...(saved.school || {}) },
        admissionsBanner: { ...base.admissionsBanner, ...(saved.admissionsBanner || {}) },
        admissionsPage: { ...base.admissionsPage, ...(saved.admissionsPage || {}) },
        sections: { ...base.sections, ...(saved.sections || {}) },
      };
    } catch {
      return base;
    }
  }
  function save(next) {
    const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    try {
      fs.writeFileSync(tmp, JSON.stringify(next, null, 2));
      fs.renameSync(tmp, file);
    } catch (err) {
      try {
        if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
      } catch {
        /* ignore */
      }
      throw err;
    }
  }
  return { get, save };
}

/** Validate a settings update. Returns { value } or { error }. */
function cleanSettings(body, current) {
  const b = body || {};
  const next = JSON.parse(JSON.stringify(current));
  if (b.maintenance) {
    if (b.maintenance.enabled !== undefined) next.maintenance.enabled = Boolean(b.maintenance.enabled);
    if (b.maintenance.message !== undefined) next.maintenance.message = str(b.maintenance.message, 400);
  }
  if (b.school) {
    for (const k of ['name', 'address', 'website']) {
      if (b.school[k] !== undefined) next.school[k] = str(b.school[k], k === 'address' ? 240 : 120);
    }
    for (const k of ['phone', 'altPhone']) {
      if (b.school[k] !== undefined) {
        const v = str(b.school[k], 24);
        if (v && digits(v, 15).length < 10) return { error: 'Phone numbers need at least 10 digits.' };
        next.school[k] = v;
      }
    }
    if (b.school.email !== undefined) {
      const e = str(b.school.email, 120);
      if (e && !isEmail(e)) return { error: 'School email address is not valid.' };
      next.school.email = e;
    }
  }
  if (b.academicYear !== undefined) {
    const y = str(b.academicYear, 20);
    if (!/^\d{4}\s*[–-]\s*\d{2,4}$/.test(y)) return { error: 'Academic year should look like 2026–2027.' };
    next.academicYear = y;
  }
  if (b.admissionsBanner) {
    if (b.admissionsBanner.enabled !== undefined) next.admissionsBanner.enabled = Boolean(b.admissionsBanner.enabled);
    if (b.admissionsBanner.status !== undefined) {
      if (!['Open', 'Closed', 'Waitlist'].includes(b.admissionsBanner.status)) return { error: 'Banner status must be Open, Closed or Waitlist.' };
      next.admissionsBanner.status = b.admissionsBanner.status;
    }
    if (b.admissionsBanner.text !== undefined) next.admissionsBanner.text = str(b.admissionsBanner.text, 200);
  }
  if (b.admissionsPage) {
    if (b.admissionsPage.enabled !== undefined) next.admissionsPage.enabled = Boolean(b.admissionsPage.enabled);
    if (b.admissionsPage.message !== undefined) next.admissionsPage.message = str(b.admissionsPage.message, 400);
  }
  if (b.notificationEmail !== undefined) {
    const e = str(b.notificationEmail, 120);
    if (e && !isEmail(e)) return { error: 'Notification email address is not valid.' };
    next.notificationEmail = e;
  }
  if (b.sections && typeof b.sections === 'object') {
    for (const k of Object.keys(next.sections)) {
      if (b.sections[k] !== undefined) next.sections[k] = Boolean(b.sections[k]);
    }
  }
  return { value: next };
}

function publicSettings(s) {
  return {
    maintenance: { enabled: s.maintenance.enabled },
    school: s.school,
    academicYear: s.academicYear,
    admissionsBanner: s.admissionsBanner,
    // enabled=false whenever admissions are closed by either control, so the website hides Admissions links
    admissionsPage: { enabled: admissionsState(s) !== 'closed' },
    sections: s.sections,
  };
}

/** Escape text for safe use inside HTML. */
function escHtml(v) {
  return String(v || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/**
 * Standalone "Site Under Maintenance" page. It deliberately has no site navbar, footer or script.js,
 * and uses only inline CSS plus /assets/cms-logo.* (assets are never blocked), so it renders on its own.
 */
function noticePage(s, { title, badge, heading, message, extraHtml }) {
  const school = s.school || {};
  const tel = String(school.phone || '').replace(/[^\d+]/g, '');
  const contact = [
    school.phone ? `<a href="tel:${escHtml(tel)}">${escHtml(school.phone)}</a>` : '',
    school.email ? `<a href="mailto:${escHtml(school.email)}">${escHtml(school.email)}</a>` : '',
  ].filter(Boolean).join('<span class="dot" aria-hidden="true">·</span>');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${escHtml(title)} — ${escHtml(school.name || 'Christ Mission School')}</title>
<link rel="icon" href="/favicon.ico">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600&family=Inter:wght@400;500;600&display=swap">
<style>
:root{--navy:#0B1B3E;--navy-deep:#07142E;--gold:#D4A24C;--gold-light:#E8C079;--beige:#F5EFE0}
*{box-sizing:border-box}
html,body{height:100%}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;
background:radial-gradient(1200px 600px at 50% -10%,#16295a 0%,var(--navy) 45%,var(--navy-deep) 100%);
color:var(--beige);font:16px/1.65 "Inter",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;text-align:center}
.card{width:100%;max-width:600px;padding:44px 32px;border:1px solid rgba(212,162,76,.35);border-radius:24px;
background:rgba(255,255,255,.04);box-shadow:0 30px 80px rgba(0,0,0,.35)}
.logo{display:block;margin:0 auto;width:96px;height:96px;border-radius:50%;object-fit:contain;background:#fff;padding:6px;box-shadow:0 0 0 4px rgba(212,162,76,.4)}
.badge{display:inline-block;margin:22px 0 6px;padding:4px 14px;border-radius:999px;border:1px solid rgba(212,162,76,.55);
color:var(--gold-light);font-size:12px;font-weight:600;letter-spacing:.14em;text-transform:uppercase}
h1{margin:10px 0 14px;font-family:"Cormorant Garamond","Playfair Display",Georgia,serif;font-weight:600;font-size:clamp(32px,6vw,44px);line-height:1.15;color:#fff}
.rule{width:64px;height:2px;margin:0 auto 18px;background:linear-gradient(90deg,transparent,var(--gold),transparent)}
p{margin:0 0 14px;opacity:.9}
.contact{margin-top:22px;font-weight:500}
.contact a{color:var(--gold-light);text-decoration:none}
.contact a:hover{text-decoration:underline}
.dot{margin:0 10px;opacity:.6}
.school{margin-top:26px;font-size:13px;opacity:.65}
.actions{margin-top:22px;display:flex;flex-wrap:wrap;gap:10px;justify-content:center}
.btn{display:inline-block;padding:10px 20px;border-radius:999px;font-weight:600;font-size:14px;text-decoration:none}
.btn--gold{background:linear-gradient(180deg,var(--gold-light),var(--gold));color:var(--navy)}
.btn--ghost{border:1px solid rgba(212,162,76,.55);color:var(--gold-light)}
@media (max-width:480px){.card{padding:36px 20px}.dot{display:block;height:0;overflow:hidden}}
</style>
</head>
<body>
<main class="card" role="main">
<img class="logo" src="/assets/cms-logo.webp" alt="${escHtml(school.name || 'Christ Mission School')} logo" width="96" height="96" onerror="this.onerror=null;this.src='/assets/cms-logo.png'">
<div class="badge">${escHtml(badge)}</div>
<h1>${escHtml(heading)}</h1>
<div class="rule" aria-hidden="true"></div>
<p>${escHtml(message)}</p>
${extraHtml || ''}
${contact ? `<p class="contact">${contact}</p>` : ''}
<p class="school">${escHtml(school.name || 'Christ Mission School')}${school.address ? ` — ${escHtml(school.address)}` : ''}</p>
</main>
</body>
</html>`;
}

function maintenancePage(s) {
  return noticePage(s, {
    title: 'Website Under Maintenance',
    badge: 'Scheduled maintenance',
    heading: 'Our Website Is Under Maintenance',
    message: (s.maintenance && s.maintenance.message) || 'Our website is being updated and will be back shortly.',
    extraHtml: '<p>Thank you for your patience. Please check back soon.</p>',
  });
}

/** Shown instead of the admission form page while the Super Admin has hidden it. */
function admissionsClosedPage(s, message) {
  return noticePage(s, {
    title: 'Admissions Closed',
    badge: 'Admissions',
    heading: 'Admissions Are Currently Closed',
    message: message || (s.admissionsPage && s.admissionsPage.message) || 'Admissions are currently closed.',
    extraHtml:
      '<div class="actions"><a class="btn btn--gold" href="/">Go to the home page</a>' +
      '<a class="btn btn--ghost" href="/admission-status">Track an existing application</a></div>',
  });
}

/** Headers for the maintenance response: 503, never cached by browsers or CDNs. */
function sendMaintenance(res, s) {
  res.status(503);
  res.setHeader('Retry-After', '600');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.setHeader('CDN-Cache-Control', 'no-store');
  res.setHeader('Vercel-CDN-Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  res.type('html').send(maintenancePage(s));
}

function sendAdmissionsClosed(res, s, message) {
  res.status(200);
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.setHeader('CDN-Cache-Control', 'no-store');
  res.setHeader('Vercel-CDN-Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  res.setHeader('X-Admissions-Page', 'hidden');
  res.type('html').send(admissionsClosedPage(s, message));
}

/**
 * Whether online admissions are open, from Site Settings. Closed when the admission page is hidden, or when
 * "Online admissions" is set to Closed with "Apply this admissions setting" ticked. Waitlist accepts applications
 * but marks them for review.
 */
function admissionsState(s) {
  if (!s.admissionsPage.enabled) return 'closed';
  if (s.admissionsBanner && s.admissionsBanner.enabled) {
    if (s.admissionsBanner.status === 'Closed') return 'closed';
    if (s.admissionsBanner.status === 'Waitlist') return 'waitlist';
  }
  return 'open';
}

/**
 * Why the admission form page is closed right now, or null when it is open. Checks Site Settings first, then the
 * Admission Form Editor's published session (status "closed", or today outside its start/closing dates).
 * getFormWindow() returns { closed, message } for the editor's session.
 */
function admissionsClosedReason(s, getFormWindow) {
  if (admissionsState(s) === 'closed') return { message: s.admissionsPage.message };
  if (typeof getFormWindow === 'function') {
    try {
      const w = getFormWindow();
      if (w && w.closed) return { message: w.message || s.admissionsPage.message };
    } catch {
      /* a broken form config must not take the page down: treat as open */
    }
  }
  return null;
}

/** The public admission form page (the status tracker and payment page stay open for existing applicants). */
function isAdmissionsPagePath(rawPath) {
  let p = rawPath || '/';
  try {
    p = decodeURIComponent(p);
  } catch {
    /* keep raw path */
  }
  p = p.replace(/\/+/g, '/').toLowerCase().replace(/\/$/, '');
  return p === '/admissions.html' || p === '/admissions';
}

/** Paths that must keep working while maintenance mode is on (admin portal, APIs, uploads, static assets). */
function isMaintenanceExempt(rawPath) {
  let decoded = rawPath || '/';
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    /* keep raw path */
  }
  const p = decoded.replace(/\/+/g, '/').toLowerCase();
  if (p === '/api' || p.startsWith('/api/')) return true;
  if (p === '/admin' || p.startsWith('/admin/')) return true;
  if (p === '/login' || p.startsWith('/login/')) return true;
  if (p.startsWith('/uploads/') || p.startsWith('/assets/')) return true;
  if (p === '/studio-canvas.html') return true; // Visual Page Editor canvas (same rule in middleware.ts)
  // Static files (CSS, JS, images, fonts, favicon …): anything with an extension other than .html
  const ext = path.extname(p);
  return Boolean(ext) && ext !== '.html' && ext !== '.htm';
}

/**
 * Maintenance gate for requests that reach this Node server directly (Render URL, local dev).
 * On the production domain, Vercel serves the pages, and middleware.ts runs the same check
 * through GET /api/public/maintenance-check (see registerMaintenanceCheck below).
 */
function maintenanceGate(settingsStore, { getFormWindow } = {}) {
  return (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (isMaintenanceExempt(req.path)) return next();
    // Render's health checker probes "/": a 503 there would mark the service unhealthy and fail deploys
    if (/^Render\//i.test(String(req.headers['user-agent'] || ''))) return next();
    const s = settingsStore.get(); // read from disk on every request: a toggle applies at once
    if (s.maintenance.enabled) return sendMaintenance(res, s); // everyone, signed-in admins included
    if (isAdmissionsPagePath(req.path)) {
      const why = admissionsClosedReason(s, getFormWindow);
      if (why) return sendAdmissionsClosed(res, s, why.message);
    }
    next();
  };
}

/**
 * GET /api/public/maintenance-check?path=/page — called by Vercel Routing Middleware (middleware.ts) for every public page.
 * 204 = show the normal page; 503 + HTML = maintenance page; 200 + HTML with X-Admissions-Page: hidden = admissions closed page.
 * Never cached.
 */
function registerMaintenanceCheck(app, settingsStore, { getFormWindow, getPageOverride } = {}) {
  app.get('/api/public/maintenance-check', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const s = settingsStore.get();
    if (s.maintenance.enabled) return sendMaintenance(res, s);
    // ?path= tells which public page the visitor asked for (sent by middleware.ts)
    const asked = typeof req.query.path === 'string' ? req.query.path.slice(0, 300) : '';
    if (isAdmissionsPagePath(asked)) {
      const why = admissionsClosedReason(s, getFormWindow);
      if (why) return sendAdmissionsClosed(res, s, why.message);
    }
    // Visual Page Editor: a published edit of this page -> 200 + the full page HTML
    if (typeof getPageOverride === 'function' && asked) {
      let html = null;
      try {
        html = getPageOverride(asked);
      } catch {
        html = null;
      }
      if (html) {
        res.setHeader('X-Page-Override', 'published');
        return res.status(200).type('html').send(html);
      }
    }
    res.status(204).end();
  });
}

module.exports = {
  PERMISSIONS,
  PERMISSION_KEYS,
  DEFAULT_ADMIN_PERMISSIONS,
  effectivePermissions,
  hasPermission,
  cleanPermissions,
  createAuditLog,
  createSettingsStore,
  cleanSettings,
  publicSettings,
  maintenanceGate,
  registerMaintenanceCheck,
  isMaintenanceExempt,
  maintenancePage,
  admissionsClosedPage,
  admissionsState,
  admissionsClosedReason,
  isAdmissionsPagePath,
};
