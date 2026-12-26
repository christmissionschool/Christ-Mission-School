'use strict';
/**
 * Admission engine: status workflow rules, input cleaning for public and admin writes,
 * private document storage + per-document verification, and seat-capacity control.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { str, digits, isEmail, isSafeKey, safeUrl, decodeDataUrl, sniffFile } = require('./security');

const ADMISSION_STATUSES = [
  'New Enquiry',
  'Contacted',
  'Pending',
  'Under Review',
  'Documents Required',
  'Interview Scheduled',
  'Approved',
  'Waitlisted',
  'Confirmed / Enrolled',
  'Rejected',
];
/** Statuses that occupy a seat. */
const SEAT_STATUSES = ['Approved', 'Confirmed / Enrolled'];

/**
 * Case-insensitive check for confirmed/approved enrollment statuses
 * (handles "CONFIRMED", "APPROVED", "Confirmed / Enrolled", etc.).
 */
function isConfirmedOrApprovedStatus(status) {
  const normalized = String(status || '').trim().toUpperCase();
  if (!normalized) return false;
  return (
    normalized === 'CONFIRMED' ||
    normalized === 'APPROVED' ||
    normalized === 'CONFIRMED / ENROLLED' ||
    normalized.startsWith('CONFIRMED') ||
    normalized.startsWith('APPROVED')
  );
}
/** Statuses that need the "approve" permission to set. */
const DECISION_STATUSES = ['Approved', 'Confirmed / Enrolled', 'Rejected', 'Waitlisted'];
const PAYMENT_STATUSES = ['Paid', 'Partially Paid', 'Pending', 'Failed', 'Free / Waived', 'Verification Pending'];
const DOC_STATUSES = ['Pending', 'Verified', 'Rejected'];

const DOC_MAX_BYTES = 5 * 1024 * 1024;
const DOC_MAX_COUNT = 8;

/* ------------------------------------------------------------- doc storage */

function docsRoot(dataDir) {
  return path.join(dataDir, 'admission-docs');
}

function safeAppDir(dataDir, appId) {
  const safe = String(appId || '').replace(/[^A-Za-z0-9-_]/g, '');
  if (!safe) throw new Error('Invalid application id');
  return path.join(docsRoot(dataDir), safe);
}

/**
 * Save uploaded documents (data URLs) privately under data/admission-docs/<appId>/.
 * Only real PDF/JPG/PNG/WEBP files up to 5 MB are accepted. Returns { docs, errors }.
 */
function storeDocuments(dataDir, appId, rawDocs) {
  const docs = [];
  const errors = [];
  if (!Array.isArray(rawDocs)) return { docs, errors };
  const list = rawDocs.slice(0, DOC_MAX_COUNT);
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const label = str(raw.label, 80) || 'Document';
    const fileName = str(raw.fileName, 120).replace(/[\\/]/g, '_') || 'document';
    const base = {
      id: `doc-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      label,
      fileName,
      type: '',
      size: 0,
      verification: { status: 'Pending', reason: '', by: '', at: '' },
      uploadedAt: new Date().toISOString(),
    };
    if (!raw.dataUrl) {
      // Name-only entry (older clients): keep the record so staff know it was declared.
      docs.push({ ...base, type: str(raw.type, 60), size: Number(raw.size) || 0, missingFile: true });
      continue;
    }
    const buf = decodeDataUrl(raw.dataUrl);
    if (!buf || buf.length < 100) {
      errors.push(`${label}: the file could not be read.`);
      continue;
    }
    if (buf.length > DOC_MAX_BYTES) {
      errors.push(`${label}: larger than 5 MB.`);
      continue;
    }
    const kind = sniffFile(buf);
    if (!kind || !['image', 'pdf'].includes(kind.kind)) {
      errors.push(`${label}: only PDF, JPG, PNG or WEBP files are accepted.`);
      continue;
    }
    const dir = safeAppDir(dataDir, appId);
    fs.mkdirSync(dir, { recursive: true });
    const storedName = `${base.id}.${kind.ext}`;
    fs.writeFileSync(path.join(dir, storedName), buf);
    docs.push({ ...base, type: kind.mime, size: buf.length, storedName });
  }
  return { docs, errors };
}

/** Where a document would be stored (whether or not the file is on disk right now). */
function documentCandidatePath(dataDir, appId, doc) {
  if (!doc || !doc.storedName || !/^[A-Za-z0-9-]+\.(pdf|jpg|png|webp)$/.test(doc.storedName)) return null;
  return path.join(safeAppDir(dataDir, appId), doc.storedName);
}

function documentFilePath(dataDir, appId, doc) {
  const p = documentCandidatePath(dataDir, appId, doc);
  return p && fs.existsSync(p) ? p : null;
}

/* ---------------------------------------------------------------- seats */

function seatLimitFor(formCfg, className) {
  const sess =
    (formCfg.publishedSessions && formCfg.publishedSessions[formCfg.activeSessionId]) ||
    (formCfg.sessions || []).find((s) => s.id === formCfg.activeSessionId) ||
    (formCfg.sessions || [])[0];
  if (!sess || !Array.isArray(sess.grades)) return null;
  const g = sess.grades.find((x) => x.name === className);
  return g && Number(g.seatLimit) > 0 ? Number(g.seatLimit) : null;
}

function seatSummary(list, formCfg) {
  const sess =
    (formCfg.publishedSessions && formCfg.publishedSessions[formCfg.activeSessionId]) ||
    (formCfg.sessions || []).find((s) => s.id === formCfg.activeSessionId) ||
    (formCfg.sessions || [])[0];
  const grades = sess && Array.isArray(sess.grades) ? sess.grades.filter((g) => g.enabled !== false) : [];
  const year = sess && sess.academicYear;
  return grades
    .slice()
    .sort((a, b) => (a.order || 0) - (b.order || 0))
    .map((g) => {
      const inClass = list.filter(
        (a) => a.student && a.student.classApplying === g.name && (!year || !a.sessionYear || a.sessionYear === year)
      );
      const filled = inClass.filter((a) => SEAT_STATUSES.includes(a.status)).length;
      const limit = Number(g.seatLimit) > 0 ? Number(g.seatLimit) : null;
      return {
        grade: g.name,
        limit,
        filled,
        remaining: limit === null ? null : Math.max(0, limit - filled),
        applicants: inClass.length,
        waitlisted: inClass.filter((a) => a.status === 'Waitlisted').length,
      };
    });
}

/** Would moving `item` into `nextStatus` (or switching class while seated) exceed the class seat limit? */
function seatCheck(list, formCfg, item, nextStatus, overrideClass) {
  const targetStatus = nextStatus || item.status;
  const prevClass = item.student && item.student.classApplying;
  const cls = overrideClass || prevClass;
  const alreadySeatedInSameClass = SEAT_STATUSES.includes(item.status) && cls === prevClass;
  if (!SEAT_STATUSES.includes(targetStatus) || alreadySeatedInSameClass) return { ok: true };
  const limit = seatLimitFor(formCfg, cls);
  if (!limit) return { ok: true };
  const filled = list.filter(
    (a) =>
      a.id !== item.id &&
      a.student &&
      a.student.classApplying === cls &&
      (!item.sessionYear || !a.sessionYear || a.sessionYear === item.sessionYear) &&
      SEAT_STATUSES.includes(a.status)
  ).length;
  if (filled >= limit) {
    return { ok: false, message: `${cls} is full (${filled}/${limit} seats). Waitlist the applicant or raise the seat limit.` };
  }
  return { ok: true, filled, limit };
}

/* ---------------------------------------------------------- admin patch */

/**
 * Whitelist what staff may change on an application. Returns { value } or { error }.
 * id, submittedAt, auditLog, documents and the original submission are never overwritten here.
 */
function cleanAdminPatch(patch) {
  const p = patch || {};
  const out = {};
  if (p.status !== undefined) {
    if (!ADMISSION_STATUSES.includes(p.status)) return { error: `Unknown status "${str(p.status, 40)}".` };
    out.status = p.status;
  }
  if (p.notes !== undefined) out.notes = str(p.notes, 4000);
  if (p.publicRemarks !== undefined) out.publicRemarks = str(p.publicRemarks, 600);
  if (p.followUpAt !== undefined) out.followUpAt = str(p.followUpAt, 40);
  if (p.followUpNote !== undefined) out.followUpNote = str(p.followUpNote, 300);
  if (p.interview !== undefined) {
    if (p.interview === null) out.interview = null;
    else {
      const iv = p.interview || {};
      const date = str(iv.date, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: 'Interview date is required (YYYY-MM-DD).' };
      const time = str(iv.time, 5);
      if (time && !/^\d{2}:\d{2}$/.test(time)) return { error: 'Interview time must be HH:MM.' };
      out.interview = {
        date,
        time,
        location: str(iv.location, 160),
        interviewer: str(iv.interviewer, 120),
        mode: iv.mode === 'Online' ? 'Online' : 'In-person',
        meetingLink: safeUrl(iv.meetingLink),
        type: ['Interview', 'Interaction', 'Entrance Test'].includes(iv.type) ? iv.type : 'Interview',
      };
    }
  }
  if (p.payment !== undefined && p.payment) {
    const pay = {};
    if (p.payment.status !== undefined) {
      if (!PAYMENT_STATUSES.includes(p.payment.status)) return { error: 'Unknown payment status.' };
      pay.status = p.payment.status;
    }
    if (p.payment.reference !== undefined) pay.reference = str(p.payment.reference, 80);
    if (p.payment.method !== undefined) pay.method = str(p.payment.method, 40);
    if (p.payment.amount !== undefined) {
      const amt = Number(p.payment.amount);
      if (!Number.isFinite(amt) || amt < 0 || amt > 1000000) return { error: 'Payment amount is not valid.' };
      pay.amount = amt;
    }
    out.payment = pay;
  }
  // Editable applicant details (corrections by the office)
  if (p.student && typeof p.student === 'object') {
    const s = {};
    for (const k of ['fullName', 'dob', 'gender', 'classApplying', 'nationality', 'religion', 'bloodGroup', 'aadhaar', 'mobile']) {
      if (p.student[k] !== undefined) s[k] = str(p.student[k], 120);
    }
    if (s.dob && !/^\d{4}-\d{2}-\d{2}$/.test(s.dob)) return { error: 'Date of birth must be YYYY-MM-DD.' };
    out.student = s;
  }
  if (p.parent && typeof p.parent === 'object') {
    const s = {};
    for (const k of ['fatherName', 'fatherOccupation', 'fatherQualification', 'motherName', 'motherOccupation', 'motherQualification', 'phone', 'alternatePhone', 'email', 'annualIncome']) {
      if (p.parent[k] !== undefined) s[k] = str(p.parent[k], 120);
    }
    if (s.email && !isEmail(s.email)) return { error: 'Parent email address is not valid.' };
    out.parent = s;
  }
  return { value: out };
}

/* ---------------------------------------------------------- public submit */

/** Clean a public application submission into the stored shape (no trust in client status/payment/id). */
function cleanPublicSubmission(raw) {
  const r = raw || {};
  const st = r.student || {};
  const fa = r.father || {};
  const mo = r.mother || {};
  const pa = r.parent || {};
  const ad = r.address || {};
  const ps = r.previousSchool || {};
  const fullName = str(st.fullName, 120);
  if (!fullName || fullName === 'Applicant') return { error: "Please enter the student's full name." };
  const dob = str(st.dob, 10);
  if (dob && !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return { error: 'Date of birth must be a valid date.' };
  const phone = str(fa.mobile || mo.mobile || pa.phone, 20);
  if (digits(phone).length < 10) return { error: 'Please enter a valid 10-digit parent mobile number.' };
  const email = str(fa.email || pa.email, 120);
  if (email && !isEmail(email)) return { error: 'Please enter a valid email address.' };

  const custom = Object.create(null);
  if (r.customFields && typeof r.customFields === 'object') {
    Object.keys(r.customFields)
      .slice(0, 40)
      .forEach((k) => {
        const key = str(k, 60).replace(/[^\w.-]/g, '_');
        if (key && isSafeKey(key)) custom[key] = str(r.customFields[k], 500);
      });
  }
  return {
    value: {
      customFields: custom,
      student: {
        fullName,
        dob,
        gender: str(st.gender, 20),
        classApplying: str(st.classApplying, 40) || 'Nursery',
        nationality: str(st.nationality, 40) || 'Indian',
        religion: str(st.religion, 40),
        bloodGroup: str(st.bloodGroup, 8),
        aadhaar: str(st.aadhaar, 20),
        mobile: str(st.mobile, 20),
      },
      parent: {
        fatherName: str(fa.name || pa.fatherName, 120),
        fatherOccupation: str(fa.occupation || pa.fatherOccupation, 120),
        fatherQualification: str(fa.qualification || pa.fatherQualification, 120),
        motherName: str(mo.name || pa.motherName, 120),
        motherOccupation: str(mo.occupation || pa.motherOccupation, 120),
        motherQualification: str(mo.qualification || pa.motherQualification, 120),
        phone,
        alternatePhone: str(mo.mobile || pa.alternatePhone, 20),
        email,
        annualIncome: str(fa.income || pa.annualIncome, 40),
      },
      address: {
        street: str(ad.street || ad.address, 300),
        city: str(ad.city, 60) || 'Purnea',
        district: str(ad.district, 60) || 'Purnea',
        state: str(ad.state, 60) || 'Bihar',
        pin: str(ad.pin, 10),
      },
      previousSchool: {
        name: str(ps.name, 160) || 'N/A',
        board: str(ps.board, 60),
        lastClass: str(ps.lastClass, 40),
        tcNo: str(ps.tcNo, 40),
        tcDate: str(ps.tcDate, 10),
      },
      sessionYear: str(r.sessionYear, 20),
      schemaVersion: Number(r.schemaVersion) || 1,
      // Never trust client-supplied status for waitlistWindow; server derives it from active session config
      waitlistWindow: false,
    },
  };
}

/* ---------------------------------------------------------- tracker view */

const PARENT_STATUS_TEXT = {
  'New Enquiry': 'Application received',
  Contacted: 'Under review',
  Pending: 'Application received',
  'Under Review': 'Under review',
  'Documents Required': 'Documents required',
  'Interview Scheduled': 'Interview / test scheduled',
  Approved: 'Approved — please complete enrolment',
  Waitlisted: 'Waitlisted',
  'Confirmed / Enrolled': 'Admission confirmed',
  Rejected: 'Not selected this session',
};

function trackerStep(status) {
  if (status === 'Rejected') return -1;
  if (['Approved', 'Confirmed / Enrolled'].includes(status)) return 4;
  if (status === 'Interview Scheduled') return 3;
  if (['Contacted', 'Under Review', 'Documents Required', 'Waitlisted'].includes(status)) return 2;
  return 1;
}

function publicDocumentView(doc) {
  const v = doc.verification || {};
  return {
    id: doc.id,
    label: doc.label,
    fileName: doc.fileName,
    status: doc.missingFile ? 'Not received' : v.status || 'Pending',
    reason: v.status === 'Rejected' ? v.reason || '' : '',
  };
}

module.exports = {
  ADMISSION_STATUSES,
  SEAT_STATUSES,
  isConfirmedOrApprovedStatus,
  DECISION_STATUSES,
  PAYMENT_STATUSES,
  DOC_STATUSES,
  PARENT_STATUS_TEXT,
  storeDocuments,
  documentCandidatePath,
  documentFilePath,
  seatSummary,
  seatCheck,
  cleanAdminPatch,
  cleanPublicSubmission,
  trackerStep,
  publicDocumentView,
};
