'use strict';
/**
 * Control Center: global audit log, system settings (incl. maintenance mode)
 * and granular per-account permissions.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { str, isEmail, digits } = require('./security');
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
    } catch {
      cache = [];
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
      ip: req ? String(req.ip || '').slice(0, 64) : '',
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
    sections: s.sections,
  };
}

function maintenancePage(s) {
  const esc = (v) => String(v || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(s.school.name)} — Back soon</title><link rel="icon" href="/favicon.ico">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b1a3a;color:#f6efe2;font:16px/1.6 system-ui,Segoe UI,sans-serif;padding:24px}
main{max-width:560px;text-align:center}h1{font-family:Georgia,serif;font-weight:500;font-size:34px;margin:12px 0}p{opacity:.88}
img{width:88px;height:88px;border-radius:50%}a{color:#d4a24c}</style></head><body><main>
<img src="/assets/cms-logo.png" alt=""><h1>We'll be back soon</h1><p>${esc(s.maintenance.message)}</p>
<p>${esc(s.school.phone)} · <a href="mailto:${esc(s.school.email)}">${esc(s.school.email)}</a></p></main></body></html>`;
}

/**
 * Maintenance gate: while enabled, public HTML pages return a friendly 503 page.
 * The admin app, APIs, uploads and static assets keep working; signed-in admins still see the site.
 */
function maintenanceGate(settingsStore, resolveUser) {
  return (req, res, next) => {
    if (req.method !== 'GET') return next();
    let decoded = req.path || '/';
    try {
      decoded = decodeURIComponent(decoded);
    } catch {
      /* keep raw path */
    }
    const p = decoded.replace(/\/+/g, '/').toLowerCase();
    if (p.startsWith('/api') || p.startsWith('/admin') || p.startsWith('/uploads') || p.startsWith('/assets')) return next();
    const isPage = p === '/' || p.endsWith('.html') || p === '/admission-status' || !path.extname(p);
    if (!isPage) return next();
    const s = settingsStore.get();
    if (!s.maintenance.enabled) return next();
    if (resolveUser(req)) return next();
    res.status(503).setHeader('Retry-After', '3600');
    res.type('html').send(maintenancePage(s));
  };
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
};
