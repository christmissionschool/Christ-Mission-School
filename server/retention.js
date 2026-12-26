'use strict';
/**
 * Data Retention & Cleanup Engine
 * - Audit Logs: 6-month retention threshold
 * - Confirmed Enrollments: 1-year retention threshold (based on confirmation/enrollment date)
 *
 * Provides pure cutoff/eligibility checks, safe manual/automated cleanup runners,
 * and a daily background scheduler that purges expired records automatically.
 */
const fs = require('fs');
const path = require('path');
const { getCloudSync } = require('./cloud-sync');
const admissionsEngine = require('./admissions-engine');

const AUDIT_LOG_RETENTION_MONTHS = 6;
const ENROLLMENT_RETENTION_YEARS = 1;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Calendar-accurate month subtraction (clamps day-of-month so e.g. Aug 31 - 6m = Feb 28).
 */
function subtractMonths(baseDate, months) {
  const d = new Date(baseDate.getTime());
  const originalDay = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() - months);
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(originalDay, lastDay));
  return d;
}

function getAuditLogCutoff(now = new Date()) {
  return subtractMonths(now, AUDIT_LOG_RETENTION_MONTHS);
}

function getEnrollmentCutoff(now = new Date()) {
  return subtractMonths(now, ENROLLMENT_RETENTION_YEARS * 12);
}

/**
 * Resolve a confirmed/approved student's confirmation/enrollment ISO timestamp
 * without modifying the underlying JSON schema.
 */
function getEnrollmentConfirmationDate(adm) {
  if (!adm || typeof adm !== 'object') return '';
  if (adm.confirmedAt) return String(adm.confirmedAt);
  if (adm.approvedAt) return String(adm.approvedAt);

  // Scan oldest-to-newest specifically for an enrollment/approval status transition
  // (avoids resetting the 1-year retention clock on unrelated later notes containing "confirm")
  if (Array.isArray(adm.auditLog) && adm.auditLog.length > 0) {
    const chronological = adm.auditLog.slice().reverse();
    const match = chronological.find((entry) => {
      if (!entry) return false;
      const action = String(entry.action || '');
      const details = String(entry.details || '');
      return (
        /to\s+"?(confirmed|approved)/i.test(details) ||
        /^(admission\s+)?(confirmed|approved|enrolled)/i.test(action) ||
        /status\s+updated/i.test(action) && /(confirmed|approved|enrolled)/i.test(details)
      );
    });
    if (match && match.timestamp) return String(match.timestamp);
  }

  return String(adm.enteredAt || (adm.payment && adm.payment.paidAt) || adm.submittedAt || '');
}

/** True strictly when an audit log entry has a valid timestamp <= 6 months ago. */
function isAuditLogEligibleForCleanup(entry, now = new Date()) {
  if (!entry || !entry.at) return false;
  const ts = Date.parse(entry.at);
  if (!Number.isFinite(ts)) return false;
  return ts <= getAuditLogCutoff(now).getTime();
}

/**
 * True strictly when an admission is confirmed/approved AND its enrollment/confirmation
 * timestamp is valid and <= 1 year ago.
 */
function isConfirmedEnrollmentEligibleForCleanup(adm, now = new Date()) {
  if (!adm || !admissionsEngine.isConfirmedOrApprovedStatus(adm.status)) return false;
  const dateStr = getEnrollmentConfirmationDate(adm);
  if (!dateStr) return false;
  const ts = Date.parse(dateStr);
  if (!Number.isFinite(ts)) return false;
  return ts <= getEnrollmentCutoff(now).getTime();
}

function removePrivateAdmissionDocs(dataDir, appId, adm, uploadsDir) {
  if (dataDir && appId) {
    const safe = String(appId).replace(/[^A-Za-z0-9-_]/g, '');
    if (safe) {
      const dir = path.join(dataDir, 'admission-docs', safe);
      getCloudSync().forget(dir); // also the cloud copy, even if never downloaded since the last restart
      try {
        if (fs.existsSync(dir)) {
          fs.rmSync(dir, { recursive: true, force: true });
        }
      } catch (err) {
        console.warn(`Retention cleanup: could not remove docs folder for ${safe}:`, err.message);
      }
    }
  }
  // Also remove uploaded student/parent passport photos associated with this application
  if (adm && uploadsDir) {
    const urls = [
      adm.student && adm.student.photoUrl,
      adm.parent && adm.parent.fatherPhotoUrl,
      adm.parent && adm.parent.motherPhotoUrl,
    ];
    for (const u of urls) {
      if (typeof u !== 'string' || !u.startsWith('/uploads/')) continue;
      const base = path.basename(u);
      // Only delete per-application passport photos, never shared site assets
      if (!/^(student-photo|father-photo|mother-photo)-/.test(base)) continue;
      const filePath = path.join(uploadsDir, base);
      getCloudSync().forget(filePath);
      try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } catch {
        /* ignore */
      }
    }
  }
}

/**
 * Automated background purge of audit logs older than 6 months.
 */
function runAuditLogAutoCleanup({ auditLog, now = new Date() }) {
  const cutoff = getAuditLogCutoff(now);
  const result = auditLog.purgeEligible({ now });
  if (result.deletedCount > 0) {
    auditLog.record(null, {
      actor: {
        id: 'system-retention',
        fullName: 'Automated Retention Job',
        role: 'system',
      },
      action: 'Automated Audit Log Cleanup',
      module: 'retention',
      target: `${result.deletedCount} audit log(s)`,
      details: `Scheduled 6-month retention job automatically removed ${result.deletedCount} audit log record(s) dated on or before ${cutoff.toISOString().slice(0, 10)}.`,
    });
  }
  return { ...result, cutoffDate: cutoff.toISOString() };
}

/**
 * Automated background purge of confirmed/approved enrollments older than 1 year.
 */
function runConfirmedEnrollmentAutoCleanup({ store, dataDir, uploadsDir, auditLog, now = new Date() }) {
  const cutoff = getEnrollmentCutoff(now);
  const list = store.getAdmissions();
  const expired = [];
  const kept = [];

  for (const adm of list) {
    if (isConfirmedEnrollmentEligibleForCleanup(adm, now)) {
      expired.push(adm);
    } else {
      kept.push(adm);
    }
  }

  if (expired.length > 0) {
    store.saveAdmissions(kept);
    for (const adm of expired) {
      removePrivateAdmissionDocs(dataDir, adm.id, adm, uploadsDir);
    }
    const sampleIds = expired
      .slice(0, 5)
      .map((a) => a.id)
      .join(', ');
    auditLog.record(null, {
      actor: {
        id: 'system-retention',
        fullName: 'Automated Retention Job',
        role: 'system',
      },
      action: 'Automated Confirmed Enrollments Cleanup',
      module: 'admissions',
      target: `${expired.length} confirmed enrollment(s)`,
      details: `Scheduled 1-year retention job automatically removed ${expired.length} confirmed enrollment record(s) confirmed on or before ${cutoff.toISOString().slice(0, 10)}${sampleIds ? ` (${sampleIds}${expired.length > 5 ? ', …' : ''})` : ''}.`,
    });
  }

  return {
    deletedCount: expired.length,
    deletedIds: expired.map((a) => a.id),
    remainingCount: kept.length,
    cutoffDate: cutoff.toISOString(),
  };
}

/**
 * Starts the scheduled background retention runner (initial startup check + daily recurring job).
 * Timers are unref'd so they never block process shutdown.
 */
function startRetentionScheduler({
  store,
  dataDir,
  uploadsDir,
  auditLog,
  intervalMs = ONE_DAY_MS,
  initialDelayMs = 15000,
}) {
  const state = {
    startedAt: new Date().toISOString(),
    lastRunAt: null,
    lastAuditDeleted: 0,
    lastEnrollmentDeleted: 0,
  };

  function runCycle() {
    const now = new Date();
    try {
      const auditRes = runAuditLogAutoCleanup({ auditLog, now });
      const enrollRes = runConfirmedEnrollmentAutoCleanup({ store, dataDir, uploadsDir, auditLog, now });
      state.lastRunAt = now.toISOString();
      state.lastAuditDeleted = auditRes.deletedCount;
      state.lastEnrollmentDeleted = enrollRes.deletedCount;
      if (auditRes.deletedCount > 0 || enrollRes.deletedCount > 0) {
        console.log(
          `[Retention Scheduler] Purged ${auditRes.deletedCount} expired audit log(s) (6+ months) and ${enrollRes.deletedCount} expired confirmed enrollment(s) (1+ year).`
        );
      }
    } catch (err) {
      console.error('[Retention Scheduler] Error during scheduled cleanup:', err.message);
    }
  }

  const startupTimer = setTimeout(runCycle, initialDelayMs);
  if (typeof startupTimer.unref === 'function') startupTimer.unref();

  const recurringTimer = setInterval(runCycle, intervalMs);
  if (typeof recurringTimer.unref === 'function') recurringTimer.unref();

  return {
    stop() {
      clearTimeout(startupTimer);
      clearInterval(recurringTimer);
    },
    runNow: runCycle,
    getState: () => ({ ...state }),
  };
}

module.exports = {
  AUDIT_LOG_RETENTION_MONTHS,
  ENROLLMENT_RETENTION_YEARS,
  subtractMonths,
  getAuditLogCutoff,
  getEnrollmentCutoff,
  getEnrollmentConfirmationDate,
  isAuditLogEligibleForCleanup,
  isConfirmedEnrollmentEligibleForCleanup,
  removePrivateAdmissionDocs,
  runAuditLogAutoCleanup,
  runConfirmedEnrollmentAutoCleanup,
  startRetentionScheduler,
};
