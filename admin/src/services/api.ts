import type { PageStyles } from '../components/visual-editor/styleSchema';
import type {
  AdminAccountStatus,
  AdminRole,
  AdminUser,
  Admission,
  AdmissionFormConfigStore,
  AdmissionEntryPayload,
  AdmissionFormSession,
  AuditRecord,
  CareerApplication,
  CareerStatus,
  CustomUpiCreatePayload,
  GatewayTestResult,
  LedgerStatus,
  LifeItem,
  MediaAsset,
  MediaCategory,
  MediaUsageRef,
  NewsPost,
  PageDocument,
  PageSlug,
  PaymentGatewayConfigView,
  PaymentGatewayDashboardData,
  PaymentGatewayUpdatePayload,
  PaymentRecord,
  PaymentType,
  PermissionDef,
  PermissionKey,
  SeatSummaryRow,
  SiteSettings,
  SocialLinkConfig,
  WebhookTestResult,
  VisualPageDocument,
  VisualPageSummary,
} from '../types';
import {
  SEED_ADMISSION_FORM_CONFIG,
  SEED_ADMISSIONS,
  SEED_MEDIA,
  SEED_NEWS,
  SEED_PAGES,
  SEED_SOCIAL,
  createSeedAdmissionSession,
} from '../data/seedData';
import {
  getAuditLogCutoff,
  getEnrollmentCutoff,
  isConfirmedEnrollmentOlderThanRetention,
  isConfirmedOrApprovedStatus,
} from '../lib/confirmedStatus';

const IS_DEMO_MODE =
  Boolean(import.meta.env.DEV) && String(import.meta.env.VITE_DEMO_MODE || '') === 'true';

const FALLBACK_KEYS = {
  admissions: 'cms_admin_fallback_admissions',
  pages: 'cms_admin_fallback_pages',
  media: 'cms_admin_fallback_media',
  news: 'cms_admin_fallback_news',
  social: 'cms_admin_fallback_social',
  admissionForm: 'cms_admin_fallback_admission_form',
  users: 'cms_admin_fallback_users',
};

const SEED_USERS_FALLBACK: AdminUser[] = [
  {
    id: 'usr-super-1',
    username: 'superadmin',
    email: 'admin@christmissionschool.com',
    fullName: 'Rev. Thomas Mathew',
    displayName: 'Rev. Thomas Mathew',
    phone: '+91 77829 54214',
    role: 'super_admin',
    status: 'Active',
    lastLoginAt: '2026-12-16T08:00:00.000Z',
    createdAt: '2026-11-01T08:00:00.000Z',
  },
];

/** Clean up any legacy bearer token that may remain in web storage from earlier versions. */
function clearLegacyStoredTokens() {
  try {
    sessionStorage.removeItem('cms_admin_bearer_token');
    localStorage.removeItem('cms_admin_bearer_token');
  } catch {
    /* ignore */
  }
}

export function setAuthToken(_token: string | null) {
  clearLegacyStoredTokens();
}

function rememberUser(user: AdminUser) {
  clearLegacyStoredTokens();
  sessionStorage.setItem('cms_admin_auth', '1');
  sessionStorage.setItem('cms_admin_role', user.role);
  sessionStorage.setItem('cms_admin_user', user.username);
  try {
    sessionStorage.setItem('cms_admin_user_json', JSON.stringify(user));
  } catch {
    // storage full: not critical
  }
}

function forgetLocalSession() {
  clearLegacyStoredTokens();
  sessionStorage.removeItem('cms_admin_auth');
  sessionStorage.removeItem('cms_admin_role');
  sessionStorage.removeItem('cms_admin_user');
  sessionStorage.removeItem('cms_admin_user_json');
}

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T): T {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in fallback mode
  }
  return value;
}

async function apiFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers || {});
  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  // Browser sessions authenticate exclusively via HttpOnly cookie (`credentials: 'include'`)
  const res = await fetch(url, { ...init, headers, credentials: 'include' });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { message?: string };
      if (body.message) message = body.message;
    } catch {
      // ignore parse error
    }
    const err = new Error(message) as Error & { status?: number };
    err.status = res.status;
    const isAuthCall = /\/api\/admin\/(login|logout|session)\b/.test(url);
    if (!isAuthCall && typeof window !== 'undefined') {
      if (res.status === 401) window.dispatchEvent(new CustomEvent('cms:session-expired', { detail: message }));
      else if (res.status === 403) window.dispatchEvent(new CustomEvent('cms:session-refresh'));
    }
    throw err;
  }
  return (await res.json()) as T;
}

/**
 * In production, NEVER silently mask server outages or write fake mutations to localStorage.
 * Offline demo fallbacks are strictly opt-in via DEV + VITE_DEMO_MODE=true.
 */
function offlineOnly(err: unknown): void {
  if (!IS_DEMO_MODE) {
    throw err;
  }
  const status = (err as { status?: number } | null)?.status;
  if (typeof status === 'number' && status !== 502 && status !== 503 && status !== 504) {
    throw err;
  }
}

/**
 * Also reads any legacy browser-side submissions created via admissions.html
 * (stored under `cms_submissions_v1`) and normalizes them into the new Admission type.
 */
function readLegacyBrowserAdmissions(): Admission[] {
  try {
    const raw = localStorage.getItem('cms_submissions_v1');
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Array<Record<string, unknown>>;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((row) => {
      const st = (row.student || {}) as Record<string, string>;
      const f = (row.father || {}) as Record<string, string>;
      const m = (row.mother || {}) as Record<string, string>;
      const a = (row.address || {}) as Record<string, string>;
      const ps = (row.previousSchool || {}) as Record<string, string>;
      const p = (row.payment || {}) as Record<string, unknown>;
      const docs = Array.isArray(row.documents) ? row.documents : [];
      return {
        id: String(row.id || `CMS-${Date.now()}`),
        submittedAt: String(row.submittedAt || new Date().toISOString()),
        status: (row.status as Admission['status']) || 'Pending',
        student: {
          fullName: st.fullName || 'Unnamed Applicant',
          dob: st.dob || '',
          gender: st.gender || '',
          classApplying: st.classApplying || 'Nursery',
          nationality: st.nationality || 'Indian',
          religion: st.religion || '',
          bloodGroup: st.bloodGroup || '',
          aadhaar: st.aadhaar || '',
          mobile: st.mobile || '',
          photoUrl: st.photoUrl || '',
        },
        parent: {
          fatherName: f.name || '',
          fatherOccupation: f.occupation || '',
          fatherQualification: f.qualification || '',
          motherName: m.name || '',
          motherOccupation: m.occupation || '',
          motherQualification: m.qualification || '',
          phone: f.mobile || m.mobile || st.mobile || '',
          alternatePhone: m.mobile || '',
          email: f.email || m.email || '',
          annualIncome: f.income || '',
          fatherPhotoUrl: f.photoUrl || '',
          motherPhotoUrl: m.photoUrl || '',
        },
        address: {
          street: a.address || a.street || '',
          city: a.city || 'Purnea',
          district: a.district || 'Purnea',
          state: a.state || 'Bihar',
          pin: a.pin || '',
        },
        previousSchool: {
          name: ps.name || 'N/A',
          board: ps.board || '',
          lastClass: ps.lastClass || '',
          tcNo: ps.tcNo || '',
          tcDate: ps.tcDate || '',
        },
        payment: {
          amount: Number(p.amount || 150),
          currency: String(p.currency || 'INR'),
          status: (p.status as Admission['payment']['status']) || 'Pending',
          method: String(p.method || ''),
          reference: String(p.reference || ''),
          paidAt: p.paidAt ? String(p.paidAt) : undefined,
        },
        documents: docs.map((d: Record<string, unknown>, i: number) => ({
          id: String(d.id || `legacy-doc-${i}`),
          label: String(d.label || 'Document'),
          fileName: String(d.fileName || 'attachment.pdf'),
          type: String(d.type || 'application/pdf'),
          size: Number(d.size || 0),
          url: d.url ? String(d.url) : undefined,
        })),
        notes: String(row.notes || ''),
        interview: (row.interview as Admission['interview']) || null,
      };
    });
  } catch {
    return [];
  }
}

/* ============================================================================
 * AUTH API
 * ========================================================================== */

export const authApi = {
  async login(username: string, password: string): Promise<AdminUser> {
    try {
      const res = await apiFetch<{ success: boolean; user: AdminUser }>(
        '/api/admin/login',
        {
          method: 'POST',
          body: JSON.stringify({ username, password }),
        }
      );
      rememberUser(res.user);
      return res.user;
    } catch (err) {
      const status = (err as Error & { status?: number }).status;
      if (typeof status === 'number') throw err;
      throw new Error('Cannot reach the school server. Please check your connection and try again.');
    }
  },

  async logout(): Promise<void> {
    try {
      await apiFetch('/api/admin/logout', { method: 'POST' });
    } catch {
      // ignore network error
    }
    forgetLocalSession();
  },

  /** Clear this tab's sign-in without calling the server (the server already ended the session). */
  clearLocalSession(): void {
    forgetLocalSession();
  },

  async changePassword(currentPassword: string, newPassword: string): Promise<string> {
    const res = await apiFetch<{ success: boolean; message: string }>('/api/admin/me/password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    return res.message;
  },

  async getSession(): Promise<AdminUser | null> {
    try {
      const res = await apiFetch<{ authenticated: boolean; user: AdminUser | null }>(
        '/api/admin/session'
      );
      if (res.authenticated && res.user) {
        rememberUser(res.user);
        return res.user;
      }
      forgetLocalSession();
      return null;
    } catch {
      // Never trust spoofable sessionStorage when the server cannot verify the HttpOnly session cookie
      return null;
    }
  },
};

/* ============================================================================
 * MODULE 7: STAFF & ADMIN USER MANAGEMENT API (Super Admin Only)
 * ========================================================================== */

export const usersApi = {
  async list(): Promise<AdminUser[]> {
    try {
      const res = await apiFetch<{ data: AdminUser[] }>('/api/admin/users');
      return res.data;
    } catch (err) {
      offlineOnly(err);
      return readLocal<AdminUser[]>(FALLBACK_KEYS.users, SEED_USERS_FALLBACK);
    }
  },

  async create(payload: {
    fullName: string;
    username: string;
    email: string;
    phone: string;
    password: string;
    role: AdminRole;
    status: AdminAccountStatus;
    permissions?: PermissionKey[];
  }): Promise<AdminUser> {
    const res = await apiFetch<{ data: AdminUser }>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async update(
    id: string,
    patch: Partial<{
      fullName: string;
      username: string;
      email: string;
      phone: string;
      role: AdminRole;
      status: AdminAccountStatus;
      permissions: PermissionKey[];
    }>
  ): Promise<AdminUser> {
    const res = await apiFetch<{ data: AdminUser }>(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return res.data;
  },

  async permissionCatalog(): Promise<PermissionDef[]> {
    try {
      const res = await apiFetch<{ data: PermissionDef[] }>('/api/admin/permissions');
      return res.data;
    } catch {
      return [
        { key: 'admissions.view', label: 'View admissions' },
        { key: 'admissions.edit', label: 'Update applications, notes & interviews' },
        { key: 'admissions.approve', label: 'Approve, enrol or reject applicants' },
        { key: 'admissions.documents', label: 'Verify uploaded documents' },
        { key: 'admissions.export', label: 'Export student & applicant data' },
        { key: 'admissions.delete', label: 'Delete applications' },
        { key: 'content.edit', label: 'Edit News & Events and Life at CMS' },
      ];
    }
  },

  async uploadAvatar(
    id: string,
    file: File,
    crop?: { x: number; y: number; size: number },
    onProgress?: (pct: number) => void
  ): Promise<AdminUser> {
    const fd = new FormData();
    fd.append('avatar', file);
    if (crop) fd.append('crop', JSON.stringify(crop));
    onProgress?.(40);
    const res = await apiFetch<{ data: AdminUser }>(
      `/api/admin/users/${encodeURIComponent(id)}/avatar`,
      { method: 'POST', body: fd }
    );
    onProgress?.(100);
    return res.data;
  },

  async removeAvatar(id: string): Promise<AdminUser> {
    const res = await apiFetch<{ data: AdminUser }>(
      `/api/admin/users/${encodeURIComponent(id)}/avatar`,
      { method: 'DELETE' }
    );
    return res.data;
  },

  async resetPassword(id: string, password: string): Promise<void> {
    await apiFetch(`/api/admin/users/${encodeURIComponent(id)}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
  },

  async remove(id: string): Promise<void> {
    await apiFetch(`/api/admin/users/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
};

/* ============================================================================
 * MODULE 1: ADMISSIONS API
 * ========================================================================== */

/** Office Admission Entry: the live form schema, receipt numbers and saving a walk-in admission. */
export const admissionEntryApi = {
  async activeForm(): Promise<{ session: AdmissionFormSession; effectiveWindowStatus: string }> {
    const res = await apiFetch<{ session: AdmissionFormSession; effectiveWindowStatus: string }>('/api/public/admission-form');
    return res;
  },
  async nextReceipt(): Promise<string> {
    const res = await apiFetch<{ data: { receiptNumber: string } }>('/api/admin/admissions/next-receipt');
    return res.data.receiptNumber;
  },
  async submit(payload: AdmissionEntryPayload): Promise<Admission> {
    const res = await apiFetch<{ data: Admission }>('/api/admin/admissions/entry', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },
};

export const admissionsApi = {
  async dueCount(): Promise<number> {
    try {
      const res = await apiFetch<{ data: { dueCount: number } }>('/api/admin/admissions/due-count');
      return Number(res.data?.dueCount || 0);
    } catch {
      return 0;
    }
  },

  async recordExportAudit(format: 'csv' | 'excel', count: number): Promise<void> {
    await apiFetch('/api/admin/admissions/export-audit', {
      method: 'POST',
      body: JSON.stringify({ format, count }),
    });
  },

  async list(): Promise<Admission[]> {
    let remote: Admission[] = [];
    try {
      const res = await apiFetch<{ data: Admission[] }>('/api/admin/admissions');
      remote = res.data;
    } catch (err) {
      offlineOnly(err);
      remote = readLocal<Admission[]>(FALLBACK_KEYS.admissions, SEED_ADMISSIONS);
    }
    const legacy = readLegacyBrowserAdmissions();
    const seen = new Set(remote.map((a) => a.id));
    const merged = [...legacy.filter((l) => !seen.has(l.id)), ...remote];
    return merged.sort(
      (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
    );
  },

  async listConfirmed(): Promise<Admission[]> {
    let remote: Admission[] = [];
    try {
      const res = await apiFetch<{ data: Admission[] }>('/api/admin/admissions/confirmed');
      remote = res.data;
    } catch (err) {
      offlineOnly(err);
      remote = readLocal<Admission[]>(FALLBACK_KEYS.admissions, SEED_ADMISSIONS).filter((a) =>
        isConfirmedOrApprovedStatus(a.status)
      );
    }
    const legacy = readLegacyBrowserAdmissions().filter((a) =>
      isConfirmedOrApprovedStatus(a.status)
    );
    const seen = new Set(remote.map((a) => a.id));
    const merged = [...legacy.filter((l) => !seen.has(l.id)), ...remote].filter((a) =>
      isConfirmedOrApprovedStatus(a.status)
    );
    return merged.sort(
      (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
    );
  },

  async getConfirmedById(id: string): Promise<Admission | null> {
    try {
      const res = await apiFetch<{ data: Admission }>(
        `/api/admin/admissions/confirmed/${encodeURIComponent(id)}`
      );
      return isConfirmedOrApprovedStatus(res.data?.status) ? res.data : null;
    } catch (err) {
      const status = (err as { status?: number } | null)?.status;
      if (status === 404) {
        // Also check legacy browser submissions in case it only exists locally
        const legacyMatch = readLegacyBrowserAdmissions().find(
          (a) => a.id === id && isConfirmedOrApprovedStatus(a.status)
        );
        return legacyMatch || null;
      }
      offlineOnly(err);
      const list = await admissionsApi.listConfirmed();
      return list.find((a) => a.id === id) || null;
    }
  },

  async cleanupConfirmed(
    payload: { mode: 'all_eligible' } | { mode: 'selected'; ids: string[] }
  ): Promise<{
    deletedCount: number;
    deletedIds: string[];
    remainingConfirmedCount: number;
    eligibleCount: number;
    cutoffDate: string;
  }> {
    try {
      const res = await apiFetch<{
        data: {
          deletedCount: number;
          deletedIds: string[];
          remainingConfirmedCount: number;
          eligibleCount: number;
          cutoffDate: string;
        };
      }>('/api/admin/admissions/confirmed/cleanup', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      // Mirror cleanup in legacy browser localStorage if any deleted IDs existed there
      if (res.data.deletedIds.length > 0) {
        try {
          const raw = localStorage.getItem('cms_submissions_v1');
          if (raw) {
            const delSet = new Set(res.data.deletedIds);
            const parsed = JSON.parse(raw) as Array<{ id: string }>;
            localStorage.setItem(
              'cms_submissions_v1',
              JSON.stringify(parsed.filter((x) => !delSet.has(x.id)))
            );
          }
        } catch {
          // ignore
        }
      }
      return res.data;
    } catch (err) {
      offlineOnly(err);
      const now = new Date();
      const list = readLocal<Admission[]>(FALLBACK_KEYS.admissions, SEED_ADMISSIONS);
      let toDelete: Admission[] = [];
      if (payload.mode === 'selected') {
        const idSet = new Set(payload.ids);
        const matched = list.filter((a) => idSet.has(a.id));
        const blocked = matched.filter((a) => !isConfirmedEnrollmentOlderThanRetention(a, now));
        if (blocked.length > 0) {
          const forbidden = new Error(
            'Only confirmed enrollments older than 1 year can be deleted via retention cleanup.'
          ) as Error & { status?: number };
          forbidden.status = 403;
          throw forbidden;
        }
        toDelete = matched;
      } else {
        toDelete = list.filter((a) => isConfirmedEnrollmentOlderThanRetention(a, now));
      }
      const deletedIds = toDelete.map((a) => a.id);
      const delSet = new Set(deletedIds);
      const kept = list.filter((a) => !delSet.has(a.id));
      writeLocal(FALLBACK_KEYS.admissions, kept);
      const remainingConfirmed = kept.filter((a) => isConfirmedOrApprovedStatus(a.status));
      return {
        deletedCount: deletedIds.length,
        deletedIds,
        remainingConfirmedCount: remainingConfirmed.length,
        eligibleCount: remainingConfirmed.filter((a) =>
          isConfirmedEnrollmentOlderThanRetention(a, now)
        ).length,
        cutoffDate: getEnrollmentCutoff(now).toISOString(),
      };
    }
  },

  async create(payload: Partial<Admission>): Promise<Admission> {
    try {
      const res = await apiFetch<{ data: Admission }>('/api/admin/admissions', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      return res.data;
    } catch (err) {
      offlineOnly(err);
      const list = readLocal<Admission[]>(FALLBACK_KEYS.admissions, SEED_ADMISSIONS);
      const created = {
        ...SEED_ADMISSIONS[0],
        ...payload,
        id: payload.id || `CMS-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`,
        submittedAt: new Date().toISOString(),
      } as Admission;
      writeLocal(FALLBACK_KEYS.admissions, [created, ...list]);
      return created;
    }
  },

  async update(id: string, patch: Partial<Admission>): Promise<Admission> {
    try {
      const res = await apiFetch<{ data: Admission }>(`/api/admin/admissions/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      return res.data;
    } catch (err) {
      offlineOnly(err);
      const list = readLocal<Admission[]>(FALLBACK_KEYS.admissions, SEED_ADMISSIONS);
      const next = list.map((item) => (item.id === id ? { ...item, ...patch } : item));
      writeLocal(FALLBACK_KEYS.admissions, next);
      return next.find((item) => item.id === id) as Admission;
    }
  },

  async remove(id: string): Promise<void> {
    try {
      await apiFetch(`/api/admin/admissions/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch (err) {
      offlineOnly(err);
      const list = readLocal<Admission[]>(FALLBACK_KEYS.admissions, SEED_ADMISSIONS);
      const target = list.find((item) => item.id === id);
      if (target && isConfirmedOrApprovedStatus(target.status)) {
        const forbidden = new Error(
          'Confirmed or approved enrollments cannot be deleted.'
        ) as Error & { status?: number };
        forbidden.status = 403;
        throw forbidden;
      }
      writeLocal(
        FALLBACK_KEYS.admissions,
        list.filter((item) => item.id !== id)
      );
    }
    // Also clean up if it existed in legacy browser localStorage
    try {
      const raw = localStorage.getItem('cms_submissions_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as Array<{ id: string }>;
        localStorage.setItem(
          'cms_submissions_v1',
          JSON.stringify(parsed.filter((x) => x.id !== id))
        );
      }
    } catch {
      // ignore
    }
  },

  async logAudit(id: string, action: string, details: string): Promise<Admission> {
    const res = await apiFetch<{ data: Admission }>(
      `/api/admin/admissions/${encodeURIComponent(id)}/audit`,
      {
        method: 'POST',
        body: JSON.stringify({ action, details }),
      }
    );
    return res.data;
  },

  async bulkUpdateStatus(ids: string[], status: Admission['status']): Promise<Admission[]> {
    try {
      const res = await apiFetch<{ data: Admission[] }>('/api/admin/admissions/bulk-status', {
        method: 'POST',
        body: JSON.stringify({ ids, status }),
      });
      return res.data;
    } catch (err) {
      offlineOnly(err);
      const list = readLocal<Admission[]>(FALLBACK_KEYS.admissions, SEED_ADMISSIONS);
      const idSet = new Set(ids);
      const next = list.map((item) => (idSet.has(item.id) ? { ...item, status } : item));
      return writeLocal(FALLBACK_KEYS.admissions, next);
    }
  },

  async seats(): Promise<SeatSummaryRow[]> {
    try {
      const res = await apiFetch<{ data: SeatSummaryRow[] }>('/api/admin/admissions/seats');
      return res.data;
    } catch (err) {
      offlineOnly(err);
      const [list, summary] = await Promise.all([
        admissionsApi.list(),
        admissionFormApi.getActiveSummary(),
      ]);
      const grades = (summary?.grades || []).filter((g) => g.enabled);
      return grades.map((g) => {
        const inClass = list.filter((a) => a.student.classApplying === g.name);
        const filled = inClass.filter(
          (a) => a.status === 'Confirmed / Enrolled' || a.status === 'Approved'
        ).length;
        const limit = g.seatLimit ?? null;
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
  },
};

/* ============================================================================
 * MODULE 2: WEB CONTROL PAGES API
 * ========================================================================== */

export const pagesApi = {
  async list(): Promise<Record<PageSlug, PageDocument>> {
    try {
      const res = await apiFetch<{ data: Record<PageSlug, PageDocument> }>('/api/admin/pages');
      return res.data;
    } catch (err) {
      offlineOnly(err);
      return readLocal<Record<PageSlug, PageDocument>>(FALLBACK_KEYS.pages, SEED_PAGES);
    }
  },

  async saveDraft(slug: PageSlug, doc: Partial<PageDocument>): Promise<PageDocument> {
    try {
      const res = await apiFetch<{ data: PageDocument }>(`/api/admin/pages/${slug}`, {
        method: 'PUT',
        body: JSON.stringify({ ...doc, status: 'Draft' }),
      });
      return res.data;
    } catch (err) {
      offlineOnly(err);
      const all = readLocal<Record<PageSlug, PageDocument>>(FALLBACK_KEYS.pages, SEED_PAGES);
      const updated: PageDocument = {
        ...all[slug],
        ...doc,
        slug,
        status: 'Draft',
        lastSavedAt: new Date().toISOString(),
      };
      all[slug] = updated;
      writeLocal(FALLBACK_KEYS.pages, all);
      return updated;
    }
  },

  async publish(slug: PageSlug, doc: Partial<PageDocument>): Promise<PageDocument> {
    try {
      const res = await apiFetch<{ data: PageDocument }>(`/api/admin/pages/${slug}/publish`, {
        method: 'POST',
        body: JSON.stringify(doc),
      });
      return res.data;
    } catch (err) {
      offlineOnly(err);
      const all = readLocal<Record<PageSlug, PageDocument>>(FALLBACK_KEYS.pages, SEED_PAGES);
      const now = new Date().toISOString();
      const updated: PageDocument = {
        ...all[slug],
        ...doc,
        slug,
        status: 'Published',
        lastSavedAt: now,
        lastPublishedAt: now,
      };
      all[slug] = updated;
      writeLocal(FALLBACK_KEYS.pages, all);
      return updated;
    }
  },
};

/* ============================================================================
 * MODULE 3: MEDIA MANAGER API
 * ========================================================================== */

function computeUsageClientFallback(
  media: MediaAsset[],
  pages: Record<PageSlug, PageDocument>,
  news: NewsPost[]
): MediaAsset[] {
  return media.map((item) => {
    const usedIn: MediaUsageRef[] = [];
    Object.values(pages).forEach((p) => {
      p.blocks.forEach((b) => {
        const s = JSON.stringify(b.content) + JSON.stringify(b.style);
        if (s.includes(item.url)) {
          usedIn.push({ kind: 'page', targetId: p.slug, label: `${p.title} · ${b.name}` });
        }
      });
    });
    news.forEach((n) => {
      if ((n.coverImage + n.content).includes(item.url)) {
        usedIn.push({ kind: 'news', targetId: n.id, label: `News · ${n.title.slice(0, 32)}` });
      }
    });
    return { ...item, usedIn };
  });
}

export const mediaApi = {
  async list(): Promise<MediaAsset[]> {
    try {
      const res = await apiFetch<{ data: MediaAsset[] }>('/api/admin/media');
      return res.data;
    } catch (err) {
      offlineOnly(err);
      const media = readLocal<MediaAsset[]>(FALLBACK_KEYS.media, SEED_MEDIA);
      const pages = readLocal<Record<PageSlug, PageDocument>>(FALLBACK_KEYS.pages, SEED_PAGES);
      const news = readLocal<NewsPost[]>(FALLBACK_KEYS.news, SEED_NEWS);
      return computeUsageClientFallback(media, pages, news);
    }
  },

  uploadFiles(
    files: File[],
    meta: { title?: string; altText?: string; category: MediaCategory; showOnWebsite: boolean },
    onProgress: (percent: number) => void
  ): Promise<MediaAsset[]> {
    return new Promise((resolve, reject) => {
      const formData = new FormData();
      files.forEach((f) => formData.append('files', f));
      if (meta.title) formData.append('title', meta.title);
      if (meta.altText) formData.append('altText', meta.altText);
      formData.append('category', meta.category);
      formData.append('showOnWebsite', String(meta.showOnWebsite));

      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/admin/media/upload', true);
      xhr.withCredentials = true;

      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable) {
          onProgress(Math.round((evt.loaded / evt.total) * 100));
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const parsed = JSON.parse(xhr.responseText) as { data: MediaAsset[] };
            onProgress(100);
            resolve(parsed.data);
          } catch {
            reject(new Error('Invalid upload response.'));
          }
        } else {
          let message = `Upload failed (${xhr.status}).`;
          try {
            const parsed = JSON.parse(xhr.responseText) as { message?: string };
            if (parsed.message) message = parsed.message;
          } catch {
            /* ignore */
          }
          if (typeof window !== 'undefined') {
            if (xhr.status === 401) window.dispatchEvent(new CustomEvent('cms:session-expired', { detail: message }));
            else if (xhr.status === 403) window.dispatchEvent(new CustomEvent('cms:session-refresh'));
          }
          reject(new Error(message));
        }
      };

      xhr.onerror = () => {
        reject(new Error('Network error while uploading media. Please check your connection and try again.'));
      };

      xhr.send(formData);
    });
  },

  async addExternalVideo(payload: {
    title: string;
    altText: string;
    caption: string;
    url: string;
    embedUrl: string;
    thumbnailUrl: string;
    source: 'youtube' | 'vimeo';
    category: MediaCategory;
    showOnWebsite: boolean;
  }): Promise<MediaAsset> {
    try {
      const res = await apiFetch<{ data: MediaAsset }>('/api/admin/media/external', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      return res.data;
    } catch (err) {
      offlineOnly(err);
      const created: MediaAsset = {
        id: `med-${Date.now()}`,
        ...payload,
        type: 'video',
        mimeType: `video/${payload.source}`,
        size: 0,
        uploadedAt: new Date().toISOString(),
        usedIn: [],
      };
      const existing = readLocal<MediaAsset[]>(FALLBACK_KEYS.media, SEED_MEDIA);
      writeLocal(FALLBACK_KEYS.media, [created, ...existing]);
      return created;
    }
  },

  async update(id: string, patch: Partial<MediaAsset>): Promise<MediaAsset> {
    try {
      const res = await apiFetch<{ data: MediaAsset }>(`/api/admin/media/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      return res.data;
    } catch (err) {
      offlineOnly(err);
      const list = readLocal<MediaAsset[]>(FALLBACK_KEYS.media, SEED_MEDIA);
      const next = list.map((m) => (m.id === id ? { ...m, ...patch } : m));
      writeLocal(FALLBACK_KEYS.media, next);
      return next.find((m) => m.id === id) as MediaAsset;
    }
  },

  async remove(id: string): Promise<void> {
    try {
      await apiFetch(`/api/admin/media/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch (err) {
      offlineOnly(err);
      const list = readLocal<MediaAsset[]>(FALLBACK_KEYS.media, SEED_MEDIA);
      writeLocal(
        FALLBACK_KEYS.media,
        list.filter((m) => m.id !== id)
      );
    }
  },

  async bulkRemove(ids: string[]): Promise<void> {
    try {
      await apiFetch('/api/admin/media/bulk-delete', {
        method: 'POST',
        body: JSON.stringify({ ids }),
      });
    } catch (err) {
      offlineOnly(err);
      const idSet = new Set(ids);
      const list = readLocal<MediaAsset[]>(FALLBACK_KEYS.media, SEED_MEDIA);
      writeLocal(
        FALLBACK_KEYS.media,
        list.filter((m) => !idSet.has(m.id))
      );
    }
  },
};

/* ============================================================================
 * MODULE 4: NEWS & ANNOUNCEMENTS API
 * ========================================================================== */

export const newsApi = {
  async list(): Promise<NewsPost[]> {
    try {
      const res = await apiFetch<{ data: NewsPost[] }>('/api/admin/news');
      return res.data;
    } catch (err) {
      offlineOnly(err);
      return readLocal<NewsPost[]>(FALLBACK_KEYS.news, SEED_NEWS);
    }
  },

  async create(payload: Omit<NewsPost, 'id' | 'updatedAt'>): Promise<NewsPost> {
    try {
      const res = await apiFetch<{ data: NewsPost }>('/api/admin/news', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      return res.data;
    } catch (err) {
      offlineOnly(err);
      const created: NewsPost = {
        ...payload,
        id: `news-${Date.now()}`,
        updatedAt: new Date().toISOString(),
      };
      const list = readLocal<NewsPost[]>(FALLBACK_KEYS.news, SEED_NEWS);
      writeLocal(FALLBACK_KEYS.news, [created, ...list]);
      return created;
    }
  },

  async update(id: string, patch: Partial<NewsPost>): Promise<NewsPost> {
    try {
      const res = await apiFetch<{ data: NewsPost }>(`/api/admin/news/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      return res.data;
    } catch (err) {
      offlineOnly(err);
      const list = readLocal<NewsPost[]>(FALLBACK_KEYS.news, SEED_NEWS);
      const next = list.map((n) =>
        n.id === id ? { ...n, ...patch, updatedAt: new Date().toISOString() } : n
      );
      writeLocal(FALLBACK_KEYS.news, next);
      return next.find((n) => n.id === id) as NewsPost;
    }
  },

  async remove(id: string): Promise<void> {
    try {
      await apiFetch(`/api/admin/news/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch (err) {
      offlineOnly(err);
      const list = readLocal<NewsPost[]>(FALLBACK_KEYS.news, SEED_NEWS);
      writeLocal(
        FALLBACK_KEYS.news,
        list.filter((n) => n.id !== id)
      );
    }
  },
};

/* ============================================================================
 * MODULE 5: SOCIAL MEDIA & INTEGRATIONS API
 * ========================================================================== */

export const socialApi = {
  async get(): Promise<SocialLinkConfig> {
    try {
      const res = await apiFetch<{ data: SocialLinkConfig }>('/api/admin/social-links');
      return res.data;
    } catch (err) {
      offlineOnly(err);
      return readLocal<SocialLinkConfig>(FALLBACK_KEYS.social, SEED_SOCIAL);
    }
  },

  async save(config: SocialLinkConfig): Promise<SocialLinkConfig> {
    try {
      const res = await apiFetch<{ data: SocialLinkConfig }>('/api/admin/social-links', {
        method: 'PUT',
        body: JSON.stringify(config),
      });
      return res.data;
    } catch (err) {
      offlineOnly(err);
      const next = { ...config, updatedAt: new Date().toISOString() };
      return writeLocal(FALLBACK_KEYS.social, next);
    }
  },
};

/* ============================================================================
 * MODULE 6: ADMISSION FORM EDITOR & SESSION SETTINGS API
 * ========================================================================== */

export type ActiveSessionSummary = Pick<
  AdmissionFormSession,
  'id' | 'academicYear' | 'applicationIdPrefix' | 'version' | 'window' | 'grades'
> & {
  submission?: Pick<
    AdmissionFormSession['submission'],
    'paymentEnabled' | 'defaultFeeAmount' | 'paymentGateway' | 'paymentMethods'
  >;
};

export const admissionFormApi = {
  async getActiveSummary(): Promise<ActiveSessionSummary | null> {
    try {
      const res = await apiFetch<{ data: ActiveSessionSummary | null }>(
        '/api/admin/admission-form/summary'
      );
      return res.data;
    } catch (err) {
      offlineOnly(err);
      const cfg = readLocal<AdmissionFormConfigStore>(
        FALLBACK_KEYS.admissionForm,
        SEED_ADMISSION_FORM_CONFIG
      );
      const sess =
        cfg.publishedSessions[cfg.activeSessionId] ||
        cfg.sessions.find((s) => s.id === cfg.activeSessionId) ||
        cfg.sessions[0];
      return sess || null;
    }
  },

  /** Admissions Open / Waitlist / Closed, applied to the live public site immediately. */
  async setWindowStatus(
    sessionId: string,
    status: AdmissionFormSession['window']['status'],
    closedBannerMessage?: string
  ): Promise<AdmissionFormConfigStore> {
    const res = await apiFetch<{ data: AdmissionFormConfigStore }>(
      `/api/admin/admission-form/sessions/${encodeURIComponent(sessionId)}/window-status`,
      { method: 'PATCH', body: JSON.stringify({ status, closedBannerMessage }) }
    );
    return res.data;
  },

  async updatePaymentSettings(
    sessionId: string,
    patch: Partial<AdmissionFormSession['submission']> & { publishLive?: boolean }
  ): Promise<AdmissionFormConfigStore> {
    try {
      const res = await apiFetch<{ data: AdmissionFormConfigStore }>(
        `/api/admin/admission-form/sessions/${encodeURIComponent(sessionId)}/payment-settings`,
        {
          method: 'PATCH',
          body: JSON.stringify(patch),
        }
      );
      return res.data;
    } catch (err) {
      offlineOnly(err);
      const cfg = readLocal<AdmissionFormConfigStore>(
        FALLBACK_KEYS.admissionForm,
        SEED_ADMISSION_FORM_CONFIG
      );
      cfg.sessions = cfg.sessions.map((s) =>
        s.id === sessionId ? { ...s, submission: { ...s.submission, ...patch } } : s
      );
      if (patch.publishLive !== false && cfg.publishedSessions[sessionId]) {
        cfg.publishedSessions[sessionId] = {
          ...cfg.publishedSessions[sessionId],
          submission: { ...cfg.publishedSessions[sessionId].submission, ...patch },
        };
      }
      return writeLocal(FALLBACK_KEYS.admissionForm, cfg);
    }
  },

  async getConfig(): Promise<AdmissionFormConfigStore> {
    try {
      const res = await apiFetch<{ data: AdmissionFormConfigStore }>('/api/admin/admission-form');
      return res.data;
    } catch (err) {
      offlineOnly(err);
      return readLocal<AdmissionFormConfigStore>(
        FALLBACK_KEYS.admissionForm,
        SEED_ADMISSION_FORM_CONFIG
      );
    }
  },

  async createSession(payload: {
    academicYear: string;
    applicationIdPrefix: string;
    cloneFromSessionId?: string;
  }): Promise<{ store: AdmissionFormConfigStore; createdSessionId: string }> {
    try {
      const res = await apiFetch<{ data: AdmissionFormConfigStore; createdSessionId: string }>(
        '/api/admin/admission-form/sessions',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      return { store: res.data, createdSessionId: res.createdSessionId };
    } catch (err) {
      offlineOnly(err);
      const cfg = readLocal<AdmissionFormConfigStore>(
        FALLBACK_KEYS.admissionForm,
        SEED_ADMISSION_FORM_CONFIG
      );
      const id = `sess-${Date.now()}`;
      const created = createSeedAdmissionSession(
        payload.academicYear,
        id,
        payload.applicationIdPrefix,
        false
      );
      cfg.sessions.push(created);
      writeLocal(FALLBACK_KEYS.admissionForm, cfg);
      return { store: cfg, createdSessionId: id };
    }
  },

  async saveDraft(
    sessionId: string,
    session: AdmissionFormSession
  ): Promise<AdmissionFormConfigStore> {
    try {
      const res = await apiFetch<{ data: AdmissionFormConfigStore }>(
        `/api/admin/admission-form/sessions/${encodeURIComponent(sessionId)}/draft`,
        {
          method: 'PUT',
          body: JSON.stringify(session),
        }
      );
      return res.data;
    } catch (err) {
      offlineOnly(err);
      const cfg = readLocal<AdmissionFormConfigStore>(
        FALLBACK_KEYS.admissionForm,
        SEED_ADMISSION_FORM_CONFIG
      );
      cfg.sessions = cfg.sessions.map((s) =>
        s.id === sessionId
          ? { ...session, schemaStatus: 'Draft', lastSavedAt: new Date().toISOString() }
          : s
      );
      return writeLocal(FALLBACK_KEYS.admissionForm, cfg);
    }
  },

  async publishSession(
    sessionId: string,
    session: AdmissionFormSession,
    setAsActive = false
  ): Promise<AdmissionFormConfigStore> {
    try {
      const res = await apiFetch<{ data: AdmissionFormConfigStore }>(
        `/api/admin/admission-form/sessions/${encodeURIComponent(sessionId)}/publish`,
        {
          method: 'POST',
          body: JSON.stringify({ session, setAsActive }),
        }
      );
      return res.data;
    } catch (err) {
      offlineOnly(err);
      const cfg = readLocal<AdmissionFormConfigStore>(
        FALLBACK_KEYS.admissionForm,
        SEED_ADMISSION_FORM_CONFIG
      );
      const now = new Date().toISOString();
      const nextVersion = session.lastPublishedAt ? session.version + 1 : session.version;
      const published: AdmissionFormSession = {
        ...session,
        version: nextVersion,
        schemaStatus: 'Published',
        lastSavedAt: now,
        lastPublishedAt: now,
      };
      cfg.sessions = cfg.sessions.map((s) => (s.id === sessionId ? published : s));
      cfg.publishedSessions[sessionId] = JSON.parse(JSON.stringify(published));
      cfg.versionHistory.unshift({
        snapshotId: `${sessionId}@v${nextVersion}`,
        sessionId,
        academicYear: published.academicYear,
        version: nextVersion,
        publishedAt: now,
        session: JSON.parse(JSON.stringify(published)),
      });
      if (setAsActive) cfg.activeSessionId = sessionId;
      return writeLocal(FALLBACK_KEYS.admissionForm, cfg);
    }
  },

  async activateSession(sessionId: string): Promise<AdmissionFormConfigStore> {
    try {
      const res = await apiFetch<{ data: AdmissionFormConfigStore }>(
        `/api/admin/admission-form/sessions/${encodeURIComponent(sessionId)}/activate`,
        { method: 'POST' }
      );
      return res.data;
    } catch (err) {
      offlineOnly(err);
      const cfg = readLocal<AdmissionFormConfigStore>(
        FALLBACK_KEYS.admissionForm,
        SEED_ADMISSION_FORM_CONFIG
      );
      cfg.activeSessionId = sessionId;
      return writeLocal(FALLBACK_KEYS.admissionForm, cfg);
    }
  },

  async resetSession(sessionId: string): Promise<AdmissionFormConfigStore> {
    try {
      const res = await apiFetch<{ data: AdmissionFormConfigStore }>(
        `/api/admin/admission-form/sessions/${encodeURIComponent(sessionId)}/reset`,
        { method: 'POST' }
      );
      return res.data;
    } catch (err) {
      offlineOnly(err);
      const cfg = readLocal<AdmissionFormConfigStore>(
        FALLBACK_KEYS.admissionForm,
        SEED_ADMISSION_FORM_CONFIG
      );
      const cur = cfg.sessions.find((s) => s.id === sessionId);
      if (cur) {
        const fresh = createSeedAdmissionSession(
          cur.academicYear,
          cur.id,
          cur.applicationIdPrefix,
          false
        );
        cfg.sessions = cfg.sessions.map((s) => (s.id === sessionId ? fresh : s));
      }
      return writeLocal(FALLBACK_KEYS.admissionForm, cfg);
    }
  },

  async deleteSession(sessionId: string): Promise<AdmissionFormConfigStore> {
    try {
      const res = await apiFetch<{ data: AdmissionFormConfigStore }>(
        `/api/admin/admission-form/sessions/${encodeURIComponent(sessionId)}`,
        { method: 'DELETE' }
      );
      return res.data;
    } catch (err) {
      offlineOnly(err);
      const cfg = readLocal<AdmissionFormConfigStore>(
        FALLBACK_KEYS.admissionForm,
        SEED_ADMISSION_FORM_CONFIG
      );
      cfg.sessions = cfg.sessions.filter((s) => s.id !== sessionId);
      return writeLocal(FALLBACK_KEYS.admissionForm, cfg);
    }
  },
};

/* ============================================================================
 * ADDITIONAL ADMIN APIS (Careers, Payments, Life at CMS, Content, Audit, Settings, Gateway)
 * ========================================================================== */

export const careersApi = {
  async list(): Promise<CareerApplication[]> {
    try {
      const res = await apiFetch<{ data: CareerApplication[] }>('/api/admin/careers');
      return res.data;
    } catch (err) {
      offlineOnly(err);
      return [];
    }
  },
  async update(
    id: string,
    patch: Partial<{
      status: CareerStatus;
      rating: number;
      notes: string;
      interview: CareerApplication['interview'];
    }>
  ): Promise<CareerApplication> {
    const res = await apiFetch<{ data: CareerApplication }>(
      `/api/admin/careers/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(patch) }
    );
    return res.data;
  },
  async bulkStatus(ids: string[], status: CareerStatus): Promise<CareerApplication[]> {
    const res = await apiFetch<{ data: CareerApplication[] }>('/api/admin/careers/bulk-status', {
      method: 'POST',
      body: JSON.stringify({ ids, status }),
    });
    return res.data;
  },
  async remove(id: string): Promise<void> {
    await apiFetch(`/api/admin/careers/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  async syncBrowserRecords(): Promise<number> {
    return 0;
  },
  async downloadResume(c: CareerApplication): Promise<void> {
    if (!c.resume?.storedFile) throw new Error('No resume file stored on the server.');
    window.open(`/api/admin/careers/${encodeURIComponent(c.id)}/resume`, '_blank', 'noopener,noreferrer');
  },
};

export const paymentsApi = {
  async list(): Promise<PaymentRecord[]> {
    try {
      const res = await apiFetch<{ data: PaymentRecord[] }>('/api/admin/payments');
      return res.data;
    } catch (err) {
      offlineOnly(err);
      return [];
    }
  },
  async update(
    id: string,
    patch: Partial<{ status: LedgerStatus; notes: string; reference: string }>
  ): Promise<PaymentRecord> {
    const res = await apiFetch<{ data: PaymentRecord }>(
      `/api/admin/payments/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(patch) }
    );
    return res.data;
  },
  async recordOffline(payload: {
    type: PaymentType;
    amount: number;
    purpose: string;
    method: string;
    reference: string;
    payer: { name: string; phone?: string; email?: string };
    notes?: string;
    paidAt?: string;
  }): Promise<PaymentRecord> {
    const res = await apiFetch<{ data: PaymentRecord }>('/api/admin/payments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },
};

/** Visual Page Editor: edit the real public pages (draft -> publish, with version history). */
export const visualPagesApi = {
  async list(): Promise<VisualPageSummary[]> {
    const res = await apiFetch<{ data: VisualPageSummary[] }>('/api/admin/visual-pages');
    return res.data;
  },
  async get(slug: string): Promise<VisualPageDocument> {
    const res = await apiFetch<{ data: VisualPageDocument }>(`/api/admin/visual-pages/${encodeURIComponent(slug)}`);
    return res.data;
  },
  async saveDraft(slug: string, region: string, styles: PageStyles, expectedUpdatedAt: string | null): Promise<VisualPageSummary & { draftRegion: string }> {
    const res = await apiFetch<{ data: VisualPageSummary & { draftRegion: string } }>(
      `/api/admin/visual-pages/${encodeURIComponent(slug)}/draft`,
      { method: 'PUT', body: JSON.stringify({ region, styles, expectedUpdatedAt }) }
    );
    return res.data;
  },
  async discardDraft(slug: string): Promise<VisualPageSummary> {
    const res = await apiFetch<{ data: VisualPageSummary }>(`/api/admin/visual-pages/${encodeURIComponent(slug)}/draft`, {
      method: 'DELETE',
    });
    return res.data;
  },
  async publish(slug: string, region: string, styles: PageStyles, expectedUpdatedAt: string | null): Promise<VisualPageSummary & { publishedRegion: string }> {
    const res = await apiFetch<{ data: VisualPageSummary & { publishedRegion: string } }>(
      `/api/admin/visual-pages/${encodeURIComponent(slug)}/publish`,
      { method: 'POST', body: JSON.stringify({ region, styles, expectedUpdatedAt }) }
    );
    return res.data;
  },
  /** Opens the current unsaved state in a new tab (link valid for 30 minutes). */
  async preview(slug: string, region: string, styles: PageStyles): Promise<{ url: string }> {
    const res = await apiFetch<{ data: { url: string } }>(`/api/admin/visual-pages/${encodeURIComponent(slug)}/preview`, {
      method: 'POST',
      body: JSON.stringify({ region, styles }),
    });
    return res.data;
  },
  async getVersion(slug: string, version: number): Promise<{ version: number; region: string; styles: PageStyles; publishedAt: string; publishedBy: string }> {
    const res = await apiFetch<{ data: { version: number; region: string; styles: PageStyles; publishedAt: string; publishedBy: string } }>(
      `/api/admin/visual-pages/${encodeURIComponent(slug)}/history/${version}`
    );
    return res.data;
  },
  async resetToOriginal(slug: string): Promise<VisualPageSummary> {
    const res = await apiFetch<{ data: VisualPageSummary }>(`/api/admin/visual-pages/${encodeURIComponent(slug)}/reset`, {
      method: 'POST',
      body: '{}',
    });
    return res.data;
  },
};

export const contentApi = {
  async uploadImage(file: File, title?: string): Promise<{ url: string }> {
    const fd = new FormData();
    fd.append('file', file);
    if (title) fd.append('title', title);
    const res = await apiFetch<{ data?: { url: string }; url?: string }>(
      '/api/admin/content/images',
      { method: 'POST', body: fd }
    );
    return { url: res.data?.url || res.url || '' };
  },
};

export const lifeApi = {
  async list(): Promise<LifeItem[]> {
    try {
      const res = await apiFetch<{ data: LifeItem[] }>('/api/admin/life');
      return res.data;
    } catch (err) {
      offlineOnly(err);
      return [];
    }
  },
  async create(payload: Omit<LifeItem, 'id' | 'updatedAt'>): Promise<LifeItem> {
    const res = await apiFetch<{ data: LifeItem }>('/api/admin/life', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },
  async update(id: string, patch: Partial<LifeItem>): Promise<LifeItem> {
    const res = await apiFetch<{ data: LifeItem }>(`/api/admin/life/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    return res.data;
  },
  async remove(id: string): Promise<void> {
    await apiFetch(`/api/admin/life/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
};

export const auditApi = {
  async list(params: {
    q?: string;
    module?: string;
    actor?: string;
    from?: string;
    to?: string;
    limit?: number;
    eligibleOnly?: boolean;
  }): Promise<{
    total: number;
    rows: AuditRecord[];
    eligibleCount: number;
    retentionMonths: number;
    cutoffDate: string;
  }> {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.module) qs.set('module', params.module);
    if (params.actor) qs.set('actor', params.actor);
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.eligibleOnly) qs.set('eligibleOnly', '1');
    try {
      const res = await apiFetch<{
        data?: {
          total: number;
          rows: AuditRecord[];
          eligibleCount?: number;
          retentionMonths?: number;
          cutoffDate?: string;
        };
        total?: number;
        rows?: AuditRecord[];
      }>(`/api/admin/audit-log?${qs.toString()}`);
      const d = res.data || { total: res.total || 0, rows: res.rows || [] };
      return {
        total: d.total || 0,
        rows: d.rows || [],
        eligibleCount: d.eligibleCount ?? 0,
        retentionMonths: d.retentionMonths ?? 6,
        cutoffDate: d.cutoffDate || getAuditLogCutoff().toISOString(),
      };
    } catch (err) {
      offlineOnly(err);
      return {
        total: 0,
        rows: [],
        eligibleCount: 0,
        retentionMonths: 6,
        cutoffDate: getAuditLogCutoff().toISOString(),
      };
    }
  },

  async cleanup(
    payload: { mode: 'all_eligible' } | { mode: 'selected'; ids: string[] }
  ): Promise<{
    deletedCount: number;
    deletedIds: string[];
    remainingTotal: number;
    eligibleCount: number;
    cutoffDate: string;
  }> {
    const res = await apiFetch<{
      data: {
        deletedCount: number;
        deletedIds: string[];
        remainingTotal: number;
        eligibleCount: number;
        cutoffDate: string;
      };
    }>('/api/admin/audit-log/cleanup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },
};

export interface StorageStatus {
  enabled: boolean;
  ready?: boolean;
  files?: number;
  lastSyncAt?: string | null;
  lastError?: string;
}

/** Full backup (Super Admin): downloads one zip with all saved data and uploaded files. */
export const backupApi = {
  async storageStatus(): Promise<StorageStatus> {
    const res = await apiFetch<{ data: StorageStatus }>('/api/admin/storage-status');
    return res.data;
  },
  async download(): Promise<{ fileName: string; files: number }> {
    const res = await fetch('/api/admin/backup', { credentials: 'include' });
    if (!res.ok) {
      let message = `Backup failed (${res.status})`;
      try {
        const body = (await res.json()) as { message?: string };
        if (body.message) message = body.message;
      } catch {
        /* not JSON */
      }
      throw new Error(message);
    }
    const disposition = res.headers.get('Content-Disposition') || '';
    const match = /filename="?([^";]+)"?/i.exec(disposition);
    const fileName = match ? match[1] : 'cms-backup.zip';
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return { fileName, files: Number(res.headers.get('X-Backup-Files') || 0) };
  },
};

export const settingsApi = {
  async get(): Promise<SiteSettings> {
    const res = await apiFetch<{ data: SiteSettings }>('/api/admin/settings');
    return res.data;
  },
  async save(patch: Partial<SiteSettings>): Promise<SiteSettings> {
    const res = await apiFetch<{ data: SiteSettings }>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    return res.data;
  },
};

export const gatewayApi = {
  async list(): Promise<PaymentGatewayDashboardData> {
    const res = await apiFetch<{ data: PaymentGatewayDashboardData }>('/api/admin/payment-gateways');
    return res.data;
  },
  async update(
    id: string,
    payload: PaymentGatewayUpdatePayload
  ): Promise<{
    gateway: PaymentGatewayConfigView;
    dashboard: PaymentGatewayDashboardData;
    changes: string[];
  }> {
    const res = await apiFetch<{
      data: {
        gateway: PaymentGatewayConfigView;
        dashboard: PaymentGatewayDashboardData;
        changes: string[];
      };
    }>(`/api/admin/payment-gateways/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return res.data;
  },
  async setActive(
    id: string,
    isActive: boolean
  ): Promise<{ gateway: PaymentGatewayConfigView; dashboard: PaymentGatewayDashboardData }> {
    const res = await apiFetch<{
      data: { gateway: PaymentGatewayConfigView; dashboard: PaymentGatewayDashboardData };
    }>(`/api/admin/payment-gateways/${encodeURIComponent(id)}/activate`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    });
    return res.data;
  },
  async setFallback(
    id: string,
    isFallback: boolean
  ): Promise<{ gateway: PaymentGatewayConfigView; dashboard: PaymentGatewayDashboardData }> {
    const res = await apiFetch<{
      data: { gateway: PaymentGatewayConfigView; dashboard: PaymentGatewayDashboardData };
    }>(`/api/admin/payment-gateways/${encodeURIComponent(id)}/fallback`, {
      method: 'PATCH',
      body: JSON.stringify({ isFallback }),
    });
    return res.data;
  },
  async createCustomUpi(
    payload: CustomUpiCreatePayload
  ): Promise<{ gateway: PaymentGatewayConfigView; dashboard: PaymentGatewayDashboardData }> {
    const res = await apiFetch<{
      data: { gateway: PaymentGatewayConfigView; dashboard: PaymentGatewayDashboardData };
    }>('/api/admin/payment-gateways/custom', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },
  async removeCustom(id: string): Promise<{ dashboard: PaymentGatewayDashboardData }> {
    const res = await apiFetch<{ data: { dashboard: PaymentGatewayDashboardData } }>(
      `/api/admin/payment-gateways/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
    return res.data;
  },
  async testConnection(
    id: string,
    draftPayload?: Partial<PaymentGatewayUpdatePayload>
  ): Promise<GatewayTestResult> {
    const res = await apiFetch<{ data: GatewayTestResult }>(
      `/api/admin/payment-gateways/${encodeURIComponent(id)}/test`,
      {
        method: 'POST',
        body: JSON.stringify(draftPayload || {}),
      }
    );
    return res.data;
  },
  async testWebhook(
    id: string,
    payload: {
      action: 'simulate' | 'verify';
      isTestMode?: boolean;
      draftWebhookSecret?: string;
      draftSaltKey?: string;
      draftSaltIndex?: string;
      rawPayload?: string;
      signatureHeader?: string;
      timestampHeader?: string;
    }
  ): Promise<WebhookTestResult> {
    const res = await apiFetch<{ data: WebhookTestResult }>(
      `/api/admin/payment-gateways/${encodeURIComponent(id)}/test-webhook`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },
  async retryError(errorId: string): Promise<{
    ok: boolean;
    gatewayName: string;
    kind: string;
    detail: string;
    dashboard: PaymentGatewayDashboardData;
  }> {
    const res = await apiFetch<{
      data: {
        ok: boolean;
        gatewayName: string;
        kind: string;
        detail: string;
        dashboard: PaymentGatewayDashboardData;
      };
    }>(`/api/admin/payment-gateways/errors/${encodeURIComponent(errorId)}/retry`, {
      method: 'POST',
    });
    return res.data;
  },
};

export interface SiteEnquiry {
  id: string;
  name: string;
  phone: string;
  email: string;
  message: string;
  page: string;
  status: 'New' | 'Replied' | 'Closed';
  createdAt: string;
  updatedAt?: string;
}

/** Messages sent through the website enquiry form (Styling Studio "Enquiry form" block). */
export const siteEnquiriesApi = {
  async list(): Promise<SiteEnquiry[]> {
    const res = await apiFetch<{ data: SiteEnquiry[] }>('/api/admin/site-enquiries');
    return res.data;
  },
  async setStatus(id: string, status: SiteEnquiry['status']): Promise<SiteEnquiry> {
    const res = await apiFetch<{ data: SiteEnquiry }>(`/api/admin/site-enquiries/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    return res.data;
  },
  async remove(id: string): Promise<void> {
    await apiFetch(`/api/admin/site-enquiries/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
};
