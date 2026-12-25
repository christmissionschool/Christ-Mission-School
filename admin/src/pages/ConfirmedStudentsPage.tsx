import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Calendar,
  CheckSquare,
  Clock,
  Eye,
  GraduationCap,
  LayoutGrid,
  Lock,
  MessageCircle,
  Phone,
  Search,
  ShieldCheck,
  Table2,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { admissionsApi } from '../services/api';
import type { Admission } from '../types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  ENROLLMENT_RETENTION_YEARS,
  buildPhoneLinks,
  compareGrades,
  formatDisplayDate,
  getApprovalDate,
  getEnrollmentCutoff,
  getInitials,
  getStudentPhoto,
  getStudentSection,
  isConfirmedEnrollmentOlderThanRetention,
  isConfirmedOrApprovedStatus,
} from '../lib/confirmedStatus';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';

type EnrollmentCleanupConfirm =
  | { mode: 'all_eligible'; records: Admission[] }
  | { mode: 'selected'; records: Admission[] }
  | null;

function ConfirmedStudentsSkeleton() {
  return (
    <div className="space-y-6 max-w-7xl mx-auto animate-pulse">
      {/* Top summary skeleton */}
      <div className="rounded-2xl bg-[#0E1C34] p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="h-5 w-44 rounded-full bg-white/15" />
            <div className="h-8 w-72 rounded-lg bg-white/15" />
            <div className="h-4 w-80 max-w-full rounded bg-white/10" />
          </div>
          <div className="flex gap-3">
            <div className="h-20 w-36 rounded-2xl bg-white/10" />
            <div className="h-20 w-36 rounded-2xl bg-white/10" />
          </div>
        </div>
        <div className="flex flex-wrap gap-2 pt-2 border-t border-white/10">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-8 w-24 rounded-full bg-white/10" />
          ))}
        </div>
      </div>

      {/* Filter bar skeleton */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-wrap gap-3">
        <div className="h-10 flex-1 min-w-[220px] rounded-xl bg-slate-100" />
        <div className="h-10 w-40 rounded-xl bg-slate-100" />
        <div className="h-10 w-40 rounded-xl bg-slate-100" />
        <div className="h-10 w-36 rounded-xl bg-slate-100" />
      </div>

      {/* Cards grid skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 shadow-2xs"
          >
            <div className="flex items-center gap-3.5">
              <div className="h-12 w-12 rounded-xl bg-slate-200 shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-36 rounded bg-slate-200" />
                <div className="h-3 w-24 rounded bg-slate-100" />
              </div>
              <div className="h-6 w-20 rounded-full bg-emerald-100" />
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
              <div className="h-10 rounded-xl bg-slate-100" />
              <div className="h-10 rounded-xl bg-slate-100" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ConfirmedStudentsPage() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const { notify } = useToast();
  const canCleanup = can('admissions.delete');

  const [students, setStudents] = useState<Admission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Search, Filters & View Toggle
  const [search, setSearch] = useState('');
  const [gradeFilter, setGradeFilter] = useState('ALL');
  const [yearFilter, setYearFilter] = useState('ALL');
  const [retentionFilter, setRetentionFilter] = useState<'ALL' | 'ELIGIBLE_1Y'>('ALL');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');

  // Manual Retention Selection & Confirmation Modal (authorized admins only, 1+ year records only)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [cleanupConfirm, setCleanupConfirm] = useState<EnrollmentCleanupConfirm>(null);
  const [cleaning, setCleaning] = useState(false);

  const cutoffDateIso = useMemo(() => getEnrollmentCutoff().toISOString(), []);

  function openStudentProfile(student: Admission) {
    navigate(`/confirmed-students/${encodeURIComponent(student.id)}`, {
      state: { student },
    });
  }

  const loadConfirmedStudents = useCallback(async () => {
    setError('');
    try {
      const list = await admissionsApi.listConfirmed();
      const confirmedOnly = list
        .filter((a) => isConfirmedOrApprovedStatus(a.status))
        .sort((a, b) => {
          const da = new Date(getApprovalDate(a)).getTime() || 0;
          const db = new Date(getApprovalDate(b)).getTime() || 0;
          return db - da;
        });
      setStudents(confirmedOnly);
      // Remove any selected IDs no longer present or no longer eligible
      const eligibleIdSet = new Set(
        confirmedOnly.filter((s) => isConfirmedEnrollmentOlderThanRetention(s)).map((s) => s.id)
      );
      setSelectedIds((prev) => {
        if (prev.size === 0) return prev;
        const next = new Set(Array.from(prev).filter((id) => eligibleIdSet.has(id)));
        return next.size === prev.size ? prev : next;
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load confirmed enrollments. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConfirmedStudents();
    const onUpdated = () => {
      void loadConfirmedStudents();
    };
    window.addEventListener('cms:admissions-updated', onUpdated);
    return () => window.removeEventListener('cms:admissions-updated', onUpdated);
  }, [loadConfirmedStudents]);

  // All confirmed enrollments strictly older than 1 year (eligible for retention cleanup)
  const allEligibleStudents = useMemo(
    () => students.filter((s) => isConfirmedEnrollmentOlderThanRetention(s)),
    [students]
  );

  // Compact Class/Grade-wise Count Breakdown (sorted logically)
  const gradeBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    students.forEach((s) => {
      const g = (s.student?.classApplying || 'Unassigned').trim();
      counts.set(g, (counts.get(g) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([grade, count]) => ({ grade, count }))
      .sort((a, b) => compareGrades(a.grade, b.grade));
  }, [students]);

  const academicYears = useMemo(() => {
    const set = new Set<string>();
    students.forEach((s) => {
      set.add((s.sessionYear || '2026–2027').trim());
    });
    return Array.from(set).sort().reverse();
  }, [students]);

  // Real-time Search & Filters
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, '');

    return students.filter((s) => {
      const grade = (s.student?.classApplying || 'Unassigned').trim();
      const year = (s.sessionYear || '2026–2027').trim();

      if (gradeFilter !== 'ALL' && grade !== gradeFilter) return false;
      if (yearFilter !== 'ALL' && year !== yearFilter) return false;
      if (retentionFilter === 'ELIGIBLE_1Y' && !isConfirmedEnrollmentOlderThanRetention(s)) {
        return false;
      }

      if (q) {
        const textHaystack = [
          s.student?.fullName,
          s.id,
          s.parent?.phone,
          s.parent?.alternatePhone,
          s.student?.mobile,
          s.parent?.fatherName,
          s.parent?.motherName,
          s.student?.classApplying,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        if (textHaystack.includes(q)) return true;

        if (qDigits.length >= 3) {
          const phoneDigits = [s.parent?.phone, s.parent?.alternatePhone, s.student?.mobile]
            .filter(Boolean)
            .map((p) => String(p).replace(/\D/g, ''))
            .join(' ');
          if (phoneDigits.includes(qDigits)) return true;
        }

        return false;
      }

      return true;
    });
  }, [students, search, gradeFilter, yearFilter, retentionFilter]);

  const visibleEligibleStudents = useMemo(
    () => filtered.filter((s) => isConfirmedEnrollmentOlderThanRetention(s)),
    [filtered]
  );

  const visibleEligibleIds = useMemo(
    () => visibleEligibleStudents.map((s) => s.id),
    [visibleEligibleStudents]
  );

  const allVisibleEligibleSelected =
    visibleEligibleIds.length > 0 && visibleEligibleIds.every((id) => selectedIds.has(id));

  const selectedRecords = useMemo(
    () => students.filter((s) => selectedIds.has(s.id) && isConfirmedEnrollmentOlderThanRetention(s)),
    [students, selectedIds]
  );

  const hasActiveFilters =
    search.trim() !== '' ||
    gradeFilter !== 'ALL' ||
    yearFilter !== 'ALL' ||
    retentionFilter !== 'ALL';

  function resetFilters() {
    setSearch('');
    setGradeFilter('ALL');
    setYearFilter('ALL');
    setRetentionFilter('ALL');
  }

  function toggleStudentSelection(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleToggleSelectAllEligible() {
    if (visibleEligibleIds.length === 0) return;
    if (allVisibleEligibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(visibleEligibleIds));
    }
  }

  async function handleConfirmCleanup() {
    if (!cleanupConfirm) return;
    setCleaning(true);
    try {
      const result =
        cleanupConfirm.mode === 'selected'
          ? await admissionsApi.cleanupConfirmed({
              mode: 'selected',
              ids: cleanupConfirm.records.map((r) => r.id),
            })
          : await admissionsApi.cleanupConfirmed({ mode: 'all_eligible' });

      setCleanupConfirm(null);
      setSelectedIds(new Set());

      if (result.deletedCount > 0) {
        notify(
          'Old enrollments cleaned up',
          `Permanently deleted ${result.deletedCount} confirmed enrollment record${result.deletedCount === 1 ? '' : 's'} older than ${ENROLLMENT_RETENTION_YEARS} year. Action logged to Audit Log.`,
          'success'
        );
      } else {
        notify(
          'No eligible enrollments to remove',
          `No confirmed enrollments are older than ${ENROLLMENT_RETENTION_YEARS} year.`,
          'info'
        );
      }

      window.dispatchEvent(new CustomEvent('cms:admissions-updated'));
      await loadConfirmedStudents();
    } catch (err) {
      notify(
        'Cleanup failed',
        err instanceof Error ? err.message : 'Could not delete expired enrollments.',
        'error'
      );
      setCleanupConfirm(null);
    } finally {
      setCleaning(false);
    }
  }

  if (loading) {
    return <ConfirmedStudentsSkeleton />;
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Top Summary Section — Obsidian-Navy / Cobalt / Emerald Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0A1426] via-[#122647] to-[#1B3A6B] p-5 sm:p-6 text-white shadow-lg border border-blue-900/40">
        {/* Subtle ambient glow accents */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-emerald-500/12 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-16 -bottom-20 h-56 w-56 rounded-full bg-blue-500/15 blur-3xl"
        />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Protected Official Directory · 1-Year Retention
            </div>
            <h2 className="mt-2.5 font-display text-2xl sm:text-3xl font-bold tracking-wide text-white">
              Confirmed Enrollments
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-blue-100/80 max-w-2xl">
              Roster of confirmed and approved students. Records within 1 year of confirmation are
              strictly protected; records older than 1 year are eligible for scheduled or manual
              retention cleanup.
            </p>
          </div>

          {/* Primary KPI Boxes */}
          <div className="flex flex-wrap sm:flex-nowrap items-stretch gap-3 shrink-0">
            <div className="flex-1 sm:flex-none min-w-[148px] rounded-2xl bg-white/10 border border-white/15 backdrop-blur-xs px-4 py-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-blue-200">
                  Total Confirmed
                </span>
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300">
                  <UserCheck className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-1.5 text-3xl font-bold text-white leading-none">
                {students.length}
              </p>
              <p className="mt-1 text-[11px] text-emerald-300/90 font-medium">
                {hasActiveFilters
                  ? `${filtered.length} matching filter${filtered.length === 1 ? '' : 's'}`
                  : 'Verified seats enrolled'}
              </p>
            </div>

            <div className="flex-1 sm:flex-none min-w-[140px] rounded-2xl bg-white/10 border border-white/15 backdrop-blur-xs px-4 py-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-blue-200">
                  Classes Active
                </span>
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-400/20 text-blue-200">
                  <GraduationCap className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-1.5 text-3xl font-bold text-white leading-none">
                {gradeBreakdown.length}
              </p>
              <p className="mt-1 text-[11px] text-blue-200/80 font-medium">
                {academicYears.length === 1
                  ? `Session ${academicYears[0]}`
                  : `${academicYears.length} academic year${academicYears.length === 1 ? '' : 's'}`}
              </p>
            </div>
          </div>
        </div>

        {/* Compact Class / Grade-wise Count Breakdown */}
        <div className="relative z-10 mt-5 pt-4 border-t border-white/12">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-200/90">
              Class / Grade-Wise Breakdown
            </span>
            {gradeFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setGradeFilter('ALL')}
                className="text-[11px] font-semibold text-emerald-300 hover:underline"
              >
                Show all classes
              </button>
            )}
          </div>

          {gradeBreakdown.length === 0 ? (
            <p className="text-xs text-blue-200/75">
              No confirmed enrollments yet — class counts will appear automatically as students are
              approved.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setGradeFilter('ALL')}
                className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold border transition ${
                  gradeFilter === 'ALL'
                    ? 'bg-emerald-500 text-[#062117] border-emerald-400 shadow-xs'
                    : 'bg-white/8 text-blue-100 border-white/15 hover:bg-white/15'
                }`}
              >
                <span>All Classes</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10.5px] font-bold ${
                    gradeFilter === 'ALL'
                      ? 'bg-[#062117]/15 text-[#062117]'
                      : 'bg-white/15 text-white'
                  }`}
                >
                  {students.length}
                </span>
              </button>

              {gradeBreakdown.map(({ grade, count }) => {
                const active = gradeFilter === grade;
                return (
                  <button
                    key={grade}
                    type="button"
                    onClick={() => setGradeFilter(active ? 'ALL' : grade)}
                    className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold border transition ${
                      active
                        ? 'bg-emerald-500 text-[#062117] border-emerald-400 shadow-xs'
                        : 'bg-white/8 text-white/90 border-white/15 hover:bg-white/15'
                    }`}
                  >
                    <span>{grade}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10.5px] font-bold ${
                        active
                          ? 'bg-[#062117]/15 text-[#062117]'
                          : 'bg-emerald-500/25 text-emerald-200'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 1-Year Data Retention & Cleanup Toolbar */}
      <section className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-2xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0F1E36] px-3 py-1 text-[11px] font-bold text-emerald-300">
            <Clock className="h-3.5 w-3.5" />
            1-Year Auto-Retention Active
          </span>
          <span className="text-slate-600">
            Cutoff:{' '}
            <strong className="text-slate-900">{formatDisplayDate(cutoffDateIso)}</strong>
          </span>
          <span className="text-slate-300 hidden sm:inline">•</span>
          <span className="text-slate-600">
            <strong className={allEligibleStudents.length > 0 ? 'text-amber-700' : 'text-emerald-700'}>
              {allEligibleStudents.length}
            </strong>{' '}
            record{allEligibleStudents.length === 1 ? '' : 's'} older than 1 year
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setRetentionFilter('ALL')}
              className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                retentionFilter === 'ALL'
                  ? 'bg-[#0F1E36] text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Confirmed
            </button>
            <button
              type="button"
              onClick={() => setRetentionFilter('ELIGIBLE_1Y')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold transition ${
                retentionFilter === 'ELIGIBLE_1Y'
                  ? 'bg-amber-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Older than 1 Year
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  retentionFilter === 'ELIGIBLE_1Y'
                    ? 'bg-white/20 text-white'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {allEligibleStudents.length}
              </span>
            </button>
          </div>

          {canCleanup && (
            <>
              {visibleEligibleIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleToggleSelectAllEligible}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 transition"
                >
                  <CheckSquare className="h-3.5 w-3.5" />
                  {allVisibleEligibleSelected
                    ? 'Deselect Eligible'
                    : `Select All Eligible (${visibleEligibleIds.length})`}
                </button>
              )}
              <button
                type="button"
                disabled={allEligibleStudents.length === 0}
                onClick={() =>
                  setCleanupConfirm({ mode: 'all_eligible', records: allEligibleStudents })
                }
                title={
                  allEligibleStudents.length === 0
                    ? 'No confirmed enrollments are older than 1 year'
                    : `Permanently delete ${allEligibleStudents.length} confirmed enrollment(s) older than 1 year`
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-600 hover:text-white hover:border-rose-600 transition disabled:opacity-50 disabled:hover:bg-rose-50 disabled:hover:text-rose-700 disabled:hover:border-rose-200"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clean Up Old Enrollments (1+ Year)
                <span className="rounded-full bg-rose-600/15 px-1.5 py-0.5 text-[10px] font-bold">
                  {allEligibleStudents.length}
                </span>
              </button>
            </>
          )}
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800 flex items-center justify-between gap-3"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void loadConfirmedStudents();
            }}
            className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
          >
            Retry
          </button>
        </div>
      )}

      {/* Smart Search, Filter Bar & Cards / Table View Toggle */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          {/* Search Input */}
          <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by Student Name, Admission No, Phone, or Parent Name…"
              aria-label="Search confirmed students"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15 transition"
            />
          </div>

          {/* Dropdown Filters + View Toggle */}
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={gradeFilter}
              onChange={(e) => setGradeFilter(e.target.value)}
              aria-label="Filter by Class or Grade"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 focus:border-[#1D4ED8] focus:outline-none min-w-[140px]"
            >
              <option value="ALL">All Classes / Grades</option>
              {gradeBreakdown.map(({ grade, count }) => (
                <option key={grade} value={grade}>
                  {grade} ({count})
                </option>
              ))}
            </select>

            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              aria-label="Filter by Academic Year"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 focus:border-[#1D4ED8] focus:outline-none min-w-[145px]"
            >
              <option value="ALL">All Academic Years</option>
              {academicYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 transition"
              >
                <X className="h-3.5 w-3.5" />
                Reset
              </button>
            )}

            {/* Cards / Table View Toggle */}
            <div
              className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs ml-auto sm:ml-0"
              role="group"
              aria-label="Switch view mode"
            >
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                aria-pressed={viewMode === 'cards'}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 font-semibold transition ${
                  viewMode === 'cards'
                    ? 'bg-[#0F1E36] text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Cards
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-pressed={viewMode === 'table'}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 font-semibold transition ${
                  viewMode === 'table'
                    ? 'bg-[#0F1E36] text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" />
                Table
              </button>
            </div>
          </div>
        </div>

        {/* Bulk Manual Selection Bar (Authorized admins only, 1+ year eligible enrollments) */}
        {canCleanup && selectedRecords.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs">
            <span className="font-bold text-rose-900">
              {selectedRecords.length} eligible confirmed enrollment
              {selectedRecords.length === 1 ? '' : 's'} (1+ year old) selected
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {!allVisibleEligibleSelected && visibleEligibleIds.length > selectedRecords.length && (
                <button
                  type="button"
                  onClick={handleToggleSelectAllEligible}
                  className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                >
                  Select All Eligible ({visibleEligibleIds.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => setCleanupConfirm({ mode: 'selected', records: selectedRecords })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 shadow-2xs transition"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Selected ({selectedRecords.length})
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:text-rose-950"
              >
                Clear
              </button>
            </div>
          </div>
        )}

        {/* Results Meta Line */}
        {students.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 px-0.5">
            <p>
              Showing <strong className="text-slate-900">{filtered.length}</strong> of{' '}
              <strong className="text-slate-900">{students.length}</strong> confirmed enrollment
              {students.length === 1 ? '' : 's'}
            </p>
            <p className="text-[11px] text-slate-400">
              Click any student to open their full profile &amp; print view
            </p>
          </div>
        )}

        {/* Content Area: Empty State OR Smart Cards OR Table View */}
        {students.length === 0 ? (
          <EmptyState
            icon={<UserCheck className="h-6 w-6" />}
            title="No confirmed enrollments yet"
            description="Once applicants are approved or marked Confirmed / Enrolled in Admission Monitoring, they will automatically appear in this protected directory."
            action={
              <Link
                to="/admissions"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F1E36] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1E3A5F] transition"
              >
                Go to Admission Monitoring
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Search className="h-6 w-6" />}
            title={
              retentionFilter === 'ELIGIBLE_1Y'
                ? 'No confirmed enrollments older than 1 year'
                : 'No confirmed students match your search'
            }
            description={
              retentionFilter === 'ELIGIBLE_1Y'
                ? 'All confirmed enrollments in this filter are within the protected 1-year retention period.'
                : 'Try searching with a different student name, admission number, parent name, or phone number, or clear the class and academic year filters.'
            }
            action={
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-xl bg-[#0F1E36] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1E3A5F] transition"
              >
                Clear Search &amp; Filters
              </button>
            }
          />
        ) : viewMode === 'cards' ? (
          /* SMART CARDS VIEW */
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map((student) => {
              const photoUrl = getStudentPhoto(student);
              const approvalDate = getApprovalDate(student);
              const section = getStudentSection(student);
              const phone = buildPhoneLinks(student.parent?.phone);
              const eligible = isConfirmedEnrollmentOlderThanRetention(student);
              const checked = selectedIds.has(student.id);

              return (
                <article
                  key={student.id}
                  onClick={() => openStudentProfile(student)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openStudentProfile(student);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  className={`group relative flex flex-col rounded-2xl border bg-white overflow-hidden shadow-2xs hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 transition cursor-pointer ${
                    checked
                      ? 'border-rose-400 ring-2 ring-rose-200'
                      : 'border-slate-200 hover:border-[#1D4ED8]/45'
                  }`}
                >
                  {/* Top subtle emerald/cobalt accent bar */}
                  <div className="h-1 w-full bg-gradient-to-r from-[#0F1E36] via-[#1D4ED8] to-emerald-500" />

                  <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
                    {/* Card Header: Optional Eligible Checkbox + Photo + Name + Confirmed Badge */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {canCleanup && eligible && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="shrink-0 flex items-center"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleStudentSelection(student.id)}
                              aria-label={`Select expired enrollment ${student.student.fullName} (${student.id})`}
                              title="Eligible for 1+ year retention cleanup"
                              className="h-4 w-4 rounded accent-rose-600 cursor-pointer"
                            />
                          </div>
                        )}
                        {photoUrl ? (
                          <img
                            src={photoUrl}
                            alt={student.student.fullName}
                            className="h-12 w-12 rounded-xl object-cover border border-slate-200 shadow-2xs shrink-0"
                          />
                        ) : (
                          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0F1E36] to-[#1D3A69] text-sm font-bold text-[#F6DF8F] border border-[#1E3A5F]/20">
                            {getInitials(student.student.fullName)}
                          </span>
                        )}
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900 group-hover:text-[#1D4ED8] transition truncate">
                            {student.student.fullName}
                          </h3>
                          <p className="mt-0.5 font-mono text-[11px] font-semibold text-[#1E3A5F]">
                            {student.id}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            {student.parent?.fatherName ||
                              student.parent?.motherName ||
                              'Parent / Guardian'}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span
                          title={`Enrollment Status: ${student.status}`}
                          className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700"
                        >
                          <BadgeCheck className="h-3.5 w-3.5 text-emerald-600" />
                          Confirmed
                        </span>
                        {eligible && (
                          <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[9.5px] font-bold text-amber-800">
                            1+ Year · Eligible
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Key Details Grid */}
                    <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-slate-50 border border-slate-100 p-3 text-xs">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Class / Grade
                        </p>
                        <p className="mt-0.5 font-bold text-[#0F1E36] truncate">
                          {student.student.classApplying}
                          {section ? ` (${section})` : ''}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Approval Date
                        </p>
                        <p className="mt-0.5 font-semibold text-slate-800 flex items-center gap-1">
                          <Calendar className="h-3 w-3 text-emerald-600 shrink-0" />
                          <span className="truncate">{formatDisplayDate(approvalDate)}</span>
                        </p>
                      </div>
                      <div className="col-span-2 pt-2 border-t border-slate-200/70 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            Contact Number
                          </p>
                          <p className="mt-0.5 font-semibold text-slate-800 truncate">
                            {phone.display}
                          </p>
                        </div>
                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {phone.telHref && (
                            <a
                              href={phone.telHref}
                              title={`Call ${phone.display}`}
                              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:border-[#1D4ED8] hover:text-[#1D4ED8] transition"
                            >
                              <Phone className="h-3.5 w-3.5" />
                            </a>
                          )}
                          {phone.whatsappHref && (
                            <a
                              href={phone.whatsappHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Message on WhatsApp"
                              className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-600 hover:text-white transition"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Footer Action Row */}
                    <div className="flex items-center justify-between text-[11px] pt-0.5">
                      <span className="text-slate-500 font-medium">
                        Session {student.sessionYear || '2026–2027'}
                      </span>
                      <span className="inline-flex items-center gap-1 font-bold text-[#1D4ED8] group-hover:translate-x-0.5 transition">
                        View Full Profile
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          /* SMART TABLE VIEW */
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0F1E36] text-[11px] font-semibold uppercase tracking-wider text-blue-100">
                <tr>
                  {canCleanup && (
                    <th className="px-3.5 py-3 w-10">
                      <input
                        type="checkbox"
                        checked={allVisibleEligibleSelected}
                        disabled={visibleEligibleIds.length === 0}
                        onChange={handleToggleSelectAllEligible}
                        aria-label="Select all eligible enrollments older than 1 year"
                        title={
                          visibleEligibleIds.length === 0
                            ? 'No confirmed enrollments older than 1 year in this view'
                            : 'Select all eligible enrollments (1+ year old)'
                        }
                        className="h-3.5 w-3.5 rounded accent-rose-500 disabled:opacity-35"
                      />
                    </th>
                  )}
                  <th className="px-4 py-3">Student Name</th>
                  <th className="px-4 py-3">Admission No</th>
                  <th className="px-4 py-3">Class / Grade</th>
                  <th className="px-4 py-3">Contact Number</th>
                  <th className="px-4 py-3">Approval Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filtered.map((student) => {
                  const photoUrl = getStudentPhoto(student);
                  const approvalDate = getApprovalDate(student);
                  const section = getStudentSection(student);
                  const phone = buildPhoneLinks(student.parent?.phone);
                  const eligible = isConfirmedEnrollmentOlderThanRetention(student);
                  const checked = selectedIds.has(student.id);

                  return (
                    <tr
                      key={student.id}
                      onClick={() => openStudentProfile(student)}
                      className={`transition cursor-pointer ${
                        checked ? 'bg-rose-50/50' : 'hover:bg-blue-50/40'
                      }`}
                    >
                      {canCleanup && (
                        <td className="px-3.5 py-3.5" onClick={(e) => e.stopPropagation()}>
                          {eligible ? (
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleStudentSelection(student.id)}
                              aria-label={`Select expired enrollment ${student.student.fullName}`}
                              className="h-3.5 w-3.5 rounded accent-rose-600"
                            />
                          ) : (
                            <span
                              title="Protected — within 1-year retention period"
                              className="inline-flex items-center justify-center text-slate-300"
                            >
                              <Lock className="h-3.5 w-3.5" />
                            </span>
                          )}
                        </td>
                      )}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          {photoUrl ? (
                            <img
                              src={photoUrl}
                              alt={student.student.fullName}
                              className="h-9 w-9 rounded-full object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0F1E36] text-xs font-bold text-[#F6DF8F]">
                              {getInitials(student.student.fullName)}
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">
                              {student.student.fullName}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {student.parent?.fatherName || student.parent?.motherName || '—'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="font-mono font-bold text-[#1E3A5F]">{student.id}</span>
                        <span className="block text-[10px] text-slate-400">
                          {student.sessionYear || '2026–2027'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="inline-flex items-center rounded-lg bg-[#1E3A5F]/10 px-2.5 py-1 font-semibold text-[#0F1E36]">
                          {student.student.classApplying}
                          {section ? ` · ${section}` : ''}
                        </span>
                      </td>
                      <td
                        className="px-4 py-3.5 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center gap-2">
                          <div>
                            <p className="font-semibold text-slate-800">{phone.display}</p>
                            {student.parent?.email && (
                              <p className="text-[10.5px] text-slate-500 truncate max-w-[165px]">
                                {student.parent.email}
                              </p>
                            )}
                          </div>
                          {phone.telHref && (
                            <a
                              href={phone.telHref}
                              title={`Call ${phone.display}`}
                              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-[#1D4ED8]"
                            >
                              <Phone className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-slate-700 font-medium">
                        <p>{formatDisplayDate(approvalDate)}</p>
                        {eligible && (
                          <span className="mt-0.5 inline-block rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[9.5px] font-bold text-amber-800">
                            1+ Year · Eligible
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          title={`Underlying status: ${student.status}`}
                          className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700"
                        >
                          <BadgeCheck className="h-3.5 w-3.5 text-emerald-600" />
                          Confirmed
                        </span>
                      </td>
                      <td
                        className="px-4 py-3.5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => openStudentProfile(student)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E3A5F]/20 bg-[#1E3A5F]/5 px-2.5 py-1.5 text-[11px] font-semibold text-[#1E3A5F] hover:bg-[#0F1E36] hover:text-white transition"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View Full Profile
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Safety Confirmation Modal for Manual Retention Cleanup */}
      <ConfirmModal
        open={Boolean(cleanupConfirm)}
        title={
          cleanupConfirm?.mode === 'selected'
            ? `Delete ${cleanupConfirm.records.length} Selected Enrollment${cleanupConfirm.records.length === 1 ? '' : 's'}?`
            : `Clean Up ${cleanupConfirm?.records.length || 0} Old Enrollment${cleanupConfirm?.records.length === 1 ? '' : 's'}?`
        }
        description={
          cleanupConfirm
            ? `This will permanently delete ${cleanupConfirm.records.length} confirmed enrollment record${cleanupConfirm.records.length === 1 ? '' : 's'} confirmed on or before ${formatDisplayDate(cutoffDateIso)} (1+ year old), along with any privately stored application documents. Enrollments within the 1-year retention window will not be affected, and this cleanup will be logged in the Audit Log.`
            : ''
        }
        warningTitle="Confirmed enrollment records to be permanently removed:"
        warningItems={
          cleanupConfirm
            ? cleanupConfirm.records
                .slice(0, 8)
                .map(
                  (r) =>
                    `${r.student.fullName} (${r.id} · ${r.student.classApplying} · Confirmed ${formatDisplayDate(getApprovalDate(r))})`
                )
            : undefined
        }
        confirmLabel={`Permanently Delete (${cleanupConfirm?.records.length || 0})`}
        destructive
        busy={cleaning}
        onConfirm={handleConfirmCleanup}
        onCancel={() => {
          if (!cleaning) setCleanupConfirm(null);
        }}
      />
    </div>
  );
}
