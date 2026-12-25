import type { Admission } from '../types';

/**
 * Case-insensitive check for confirmed/approved enrollment statuses
 * (handles "CONFIRMED", "APPROVED", "Confirmed / Enrolled", etc.).
 */
export function isConfirmedOrApprovedStatus(status?: string | null): boolean {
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

/**
 * Extract the best available approval / confirmation ISO timestamp without changing the DB schema:
 * 1. Explicit approvedAt / confirmedAt if present on the record.
 * 2. Most recent audit log entry recording confirmation or approval.
 * 3. Fallback to office entry timestamp, fee payment timestamp, or submission timestamp.
 */
export function getApprovalDate(adm: Admission): string {
  const extended = adm as Admission & { approvedAt?: string; confirmedAt?: string };
  if (extended.approvedAt) return extended.approvedAt;
  if (extended.confirmedAt) return extended.confirmedAt;

  if (Array.isArray(adm.auditLog) && adm.auditLog.length > 0) {
    const match = adm.auditLog.find(
      (entry) =>
        /confirm|approv|enrol/i.test(entry.action || '') ||
        /to\s+"?(confirmed|approved)/i.test(entry.details || '')
    );
    if (match?.timestamp) return match.timestamp;
  }

  return adm.enteredAt || adm.payment?.paidAt || adm.submittedAt || '';
}

export function getStudentPhoto(adm: Admission): string {
  if (adm.student?.photoUrl) return adm.student.photoUrl;
  const photoDoc = (adm.documents || []).find(
    (d) => /photo/i.test(d.label || '') && Boolean(d.url)
  );
  return photoDoc?.url || '';
}

export function getInitials(name?: string): string {
  const parts = String(name || 'S').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'S';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getStudentSection(adm: Admission): string {
  const extStudent = adm.student as Admission['student'] & { section?: string };
  if (extStudent?.section) return extStudent.section;
  if (adm.customFields?.section) return adm.customFields.section;
  if (adm.customFields?.class_section) return adm.customFields.class_section;
  const noteMatch = String(adm.notes || '').match(/\bSection\s+([A-Z0-9-]+)\b/i);
  if (noteMatch) return noteMatch[1].toUpperCase();
  return '';
}

export function formatFullAddress(adm: Admission): string {
  const a = adm.address;
  if (!a) return '—';
  const parts = [a.street, a.city, a.district, a.state].filter((p) => Boolean(p && p.trim()));
  const base = parts.join(', ');
  if (a.pin && a.pin.trim()) {
    return base ? `${base} – ${a.pin.trim()}` : a.pin.trim();
  }
  return base || '—';
}

export function formatDisplayDate(iso?: string | null, withTime = false): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

export function calculateAgeLabel(dob?: string | null): string {
  if (!dob) return '';
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  let years = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) years -= 1;
  if (years < 0 || years > 30) return '';
  return `${years} yr${years === 1 ? '' : 's'}`;
}

export function buildPhoneLinks(phone?: string | null, whatsappMessage?: string) {
  const raw = String(phone || '').trim();
  const cleanTel = raw.replace(/[^\d+]/g, '');
  const digitsOnly = raw.replace(/\D/g, '');
  let waNumber = '';
  if (digitsOnly.length === 10) {
    waNumber = `91${digitsOnly}`;
  } else if (digitsOnly.length > 10) {
    waNumber = digitsOnly;
  }
  return {
    display: raw || '—',
    telHref: cleanTel ? `tel:${cleanTel}` : '',
    whatsappHref: waNumber
      ? `https://wa.me/${waNumber}${whatsappMessage ? `?text=${encodeURIComponent(whatsappMessage)}` : ''}`
      : '',
  };
}

const GRADE_ORDER: Record<string, number> = {
  playgroup: 0,
  'play group': 0,
  'pre-nursery': 1,
  nursery: 2,
  lkg: 3,
  'lower kg': 3,
  ukg: 4,
  'upper kg': 4,
  kg: 4,
};

export function compareGrades(a: string, b: string): number {
  const norm = (s: string) => s.trim().toLowerCase();
  const na = norm(a);
  const nb = norm(b);

  const rank = (val: string): number => {
    if (val in GRADE_ORDER) return GRADE_ORDER[val];
    const m = val.match(/(?:class|grade|std\.?)\s*(\d+)/i) || val.match(/^(\d+)$/);
    if (m) return 10 + Number(m[1]);
    return 1000;
  };

  const ra = rank(na);
  const rb = rank(nb);
  if (ra !== rb) return ra - rb;
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

/* ============================================================================
 * DATA RETENTION HELPERS (Audit Logs: 6 Months · Confirmed Enrollments: 1 Year)
 * ========================================================================== */

export const AUDIT_LOG_RETENTION_MONTHS = 6;
export const ENROLLMENT_RETENTION_YEARS = 1;

export function subtractMonths(baseDate: Date, months: number): Date {
  const d = new Date(baseDate.getTime());
  const originalDay = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() - months);
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(originalDay, lastDay));
  return d;
}

export function getAuditLogCutoff(now: Date = new Date()): Date {
  return subtractMonths(now, AUDIT_LOG_RETENTION_MONTHS);
}

export function getEnrollmentCutoff(now: Date = new Date()): Date {
  return subtractMonths(now, ENROLLMENT_RETENTION_YEARS * 12);
}

export function isAuditLogOlderThanRetention(
  iso?: string | null,
  now: Date = new Date()
): boolean {
  if (!iso) return false;
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return false;
  return ts <= getAuditLogCutoff(now).getTime();
}

export function isConfirmedEnrollmentOlderThanRetention(
  adm: Admission,
  now: Date = new Date()
): boolean {
  if (!isConfirmedOrApprovedStatus(adm.status)) return false;
  const dateStr = getApprovalDate(adm);
  if (!dateStr) return false;
  const ts = Date.parse(dateStr);
  if (!Number.isFinite(ts)) return false;
  return ts <= getEnrollmentCutoff(now).getTime();
}
