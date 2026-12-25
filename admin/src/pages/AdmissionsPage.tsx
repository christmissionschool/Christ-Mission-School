import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarCheck2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  FileSliders,
  FileSpreadsheet,
  GraduationCap,
  Kanban,
  Plus,
  Search,
  Table2,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { admissionFormApi, admissionsApi, type ActiveSessionSummary } from '../services/api';
import type { Admission, AdmissionStatus, EnquiryType } from '../types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { isConfirmedOrApprovedStatus } from '../lib/confirmedStatus';
import { exportTable } from '../lib/exportUtils';
import { localDateYmd } from '../lib/sanitize';
import { PaymentBadge, StatusBadge, getPaymentBucket } from '../components/ui/StatusBadge';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { KpiSkeletonGrid, TableSkeleton } from '../components/ui/Skeletons';
import { AdmissionCharts } from '../components/admissions/AdmissionCharts';
import { ApplicantReportView } from '../components/admissions/ApplicantReportView';
import { AdmissionKanbanBoard } from '../components/admissions/AdmissionKanbanBoard';
import {
  SmartDeskPanel,
  isCallbackDue,
  isCallbackOverdue,
  isIncompleteRecord,
  isOverdueEnquiry,
  isUpcomingInterview,
  parseFollowUpDate,
  type SmartQueueFilter,
} from '../components/admissions/SmartDeskPanel';

const PAGE_SIZE = 6;

function getStudentPhoto(adm: Admission): string {
  if (adm.student.photoUrl) return adm.student.photoUrl;
  const photoDoc = (adm.documents || []).find(
    (d) => /photo/i.test(d.label || '') && Boolean(d.url)
  );
  return photoDoc?.url || '';
}

function getInitials(name: string): string {
  const parts = (name || 'S').trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || parts[0]?.[1] || '')).toUpperCase();
}

function getMainScrollContainer(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  return (
    document.getElementById('admin-main-scroll') ||
    (document.querySelector('main') as HTMLElement | null)
  );
}

export function AdmissionsPage() {
  const { user, isSuperAdmin, isAdmissionAdmin, can } = useAuth();
  const canEdit = can('admissions.edit');
  const canApprove = can('admissions.approve');
  const canDelete = can('admissions.delete');
  const canExport = can('admissions.export');
  const { notify } = useToast();
  const navigate = useNavigate();
  const { applicantId: routeApplicantId } = useParams<{ applicantId?: string }>();
  const [searchParams] = useSearchParams();

  const [admissions, setAdmissions] = useState<Admission[]>([]);
  const [activeSession, setActiveSession] = useState<ActiveSessionSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // View Mode (Table vs Visual Kanban Board)
  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');

  // Smart Filters & Priority Queue
  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>(searchParams.get('status') || 'ALL');
  const [gradeFilter, setGradeFilter] = useState<string>('ALL');
  const [paymentFilter, setPaymentFilter] = useState<'ALL' | 'Paid' | 'Pending' | 'Free' | 'To Verify'>(() => {
    const p = searchParams.get('payment');
    return p === 'Paid' || p === 'Pending' || p === 'Free' || p === 'To Verify' ? p : 'ALL';
  });
  const [enquiryTypeFilter, setEnquiryTypeFilter] = useState<string>('ALL');
  const [followUpFilter, setFollowUpFilter] = useState<
    'ALL' | 'DUE_TODAY_OVERDUE' | 'OVERDUE' | 'UPCOMING' | 'SCHEDULED' | 'NONE'
  >('ALL');
  const [docsFilter, setDocsFilter] = useState<'ALL' | 'TO_REVIEW'>(
    searchParams.get('docs') === 'TO_REVIEW' ? 'TO_REVIEW' : 'ALL'
  );
  const [dateRange, setDateRange] = useState<'ALL' | '7D' | '30D' | '90D'>('ALL');
  const [smartQueue, setSmartQueue] = useState<SmartQueueFilter>(
    (searchParams.get('queue') as SmartQueueFilter) || 'NONE'
  );
  const [page, setPage] = useState(1);

  // Bulk Selection
  const [selectedRows, setSelectedRows] = useState<Set<string>>(new Set());
  const [bulkStatusTarget, setBulkStatusTarget] = useState<AdmissionStatus>('Contacted');
  const [applyingBulk, setApplyingBulk] = useState(false);

  // Full-page report view tracking & scroll position preservation (React Router already decodes params)
  const activeApplicantId = routeApplicantId || null;
  const savedScrollTopRef = useRef<number | null>(null);
  const prevApplicantIdRef = useRef<string | null>(activeApplicantId);
  const [justConfirmedId, setJustConfirmedId] = useState<string | null>(null);
  const [enquiryModalOpen, setEnquiryModalOpen] = useState(false);
  const [enqStudentName, setEnqStudentName] = useState('');
  const [enqGrade, setEnqGrade] = useState('Nursery');
  const [enqParentName, setEnqParentName] = useState('');
  const [enqPhone, setEnqPhone] = useState('');
  const [enqEmail, setEnqEmail] = useState('');
  const [enqType, setEnqType] = useState<EnquiryType>('Walk-in Enquiry');
  const [enqNotes, setEnqNotes] = useState('');
  const [savingEnquiry, setSavingEnquiry] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Admission | null>(null);
  const [deleting, setDeleting] = useState(false);

  function loadData() {
    setLoading(true);
    setLoadError('');
    Promise.all([admissionsApi.list(), admissionFormApi.getActiveSummary()])
      .then(([list, summary]) => {
        setAdmissions(list);
        setActiveSession(summary);
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : 'Could not load admissions.';
        setLoadError(msg);
        notify('Could not load admissions', msg, 'error');
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // React to top-bar follow-up bell & dashboard deep-links (?queue=...&open=...&status=...&payment=...&docs=...)
  useEffect(() => {
    const qParam = searchParams.get('queue') as SmartQueueFilter | null;
    const statusParam = searchParams.get('status');
    const paymentParam = searchParams.get('payment');
    const docsParam = searchParams.get('docs');
    const openParam = searchParams.get('open');
    if (qParam) {
      setSmartQueue(qParam);
      setPage(1);
    }
    if (statusParam) {
      setStatusFilter(statusParam);
      setPage(1);
    }
    if (
      paymentParam === 'Paid' ||
      paymentParam === 'Pending' ||
      paymentParam === 'Free' ||
      paymentParam === 'To Verify'
    ) {
      setPaymentFilter(paymentParam);
      setPage(1);
    }
    if (docsParam === 'TO_REVIEW') {
      setDocsFilter('TO_REVIEW');
      setPage(1);
    }
    if (openParam) {
      const container = getMainScrollContainer();
      if (container && savedScrollTopRef.current === null) {
        savedScrollTopRef.current = container.scrollTop;
      }
      navigate(`/admissions/${encodeURIComponent(openParam)}`, { replace: true });
    }
  }, [searchParams, navigate]);

  // Manage scroll position cleanly between full-page report view (scroll to top) and monitoring list (restore scroll)
  useLayoutEffect(() => {
    if (loading) return;
    const container = getMainScrollContainer();
    if (!container) return;

    const prevId = prevApplicantIdRef.current;
    prevApplicantIdRef.current = activeApplicantId;

    if (activeApplicantId) {
      container.scrollTop = 0;
      return;
    }

    if (prevId && savedScrollTopRef.current !== null) {
      const targetScroll = savedScrollTopRef.current;
      savedScrollTopRef.current = null;
      requestAnimationFrame(() => {
        container.scrollTop = targetScroll;
        requestAnimationFrame(() => {
          container.scrollTop = targetScroll;
        });
      });
    }
  }, [activeApplicantId, loading]);

  function openApplicantReport(id: string, opts?: { justConfirmed?: boolean }) {
    const container = getMainScrollContainer();
    if (container && !activeApplicantId) {
      savedScrollTopRef.current = container.scrollTop;
    }
    setJustConfirmedId(opts?.justConfirmed ? id : null);
    navigate(`/admissions/${encodeURIComponent(id)}`);
  }

  function handleBackToMonitoring() {
    setJustConfirmedId(null);
    navigate('/admissions');
  }

  function broadcastAdmissionsChanged() {
    window.dispatchEvent(new CustomEvent('cms:admissions-updated'));
  }

  const academicYears = useMemo(() => {
    const set = new Set<string>();
    if (activeSession?.academicYear) set.add(activeSession.academicYear);
    admissions.forEach((a) => set.add(a.sessionYear || '2026–2027'));
    return Array.from(set).sort().reverse();
  }, [admissions, activeSession]);

  const grades = useMemo(() => {
    const fromSession = (activeSession?.grades || [])
      .filter((g) => g.enabled)
      .map((g) => g.name);
    const fromRecords = admissions.map((a) => a.student.classApplying).filter(Boolean);
    return Array.from(new Set([...fromSession, ...fromRecords]));
  }, [admissions, activeSession]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = Date.now();
    const todayStr = localDateYmd();
    const rangeDays: Record<string, number> = { '7D': 7, '30D': 30, '90D': 90 };

    return admissions.filter((a) => {
      if (smartQueue === 'OVERDUE' && !isOverdueEnquiry(a)) return false;
      if (smartQueue === 'CALLBACKS_DUE' && !isCallbackDue(a)) return false;
      if (smartQueue === 'UPCOMING_INTERVIEWS' && !isUpcomingInterview(a)) return false;
      if (smartQueue === 'INCOMPLETE' && !isIncompleteRecord(a)) return false;
      if (docsFilter === 'TO_REVIEW') {
        const closed = ['Confirmed / Enrolled', 'Approved', 'Rejected'].includes(a.status);
        const hasPendingDoc = (a.documents || []).some(
          (d) => !d.missingFile && (d.verification?.status || 'Pending') === 'Pending'
        );
        if (closed || !hasPendingDoc) return false;
      }

      if (yearFilter !== 'ALL' && (a.sessionYear || '2026–2027') !== yearFilter) return false;

      if (statusFilter !== 'ALL') {
        const matchesApproved =
          statusFilter === 'Confirmed / Enrolled' &&
          (a.status === 'Confirmed / Enrolled' || a.status === 'Approved');
        const matchesPending =
          statusFilter === 'New Enquiry' &&
          (a.status === 'New Enquiry' || a.status === 'Pending');
        if (!matchesApproved && !matchesPending && a.status !== statusFilter) return false;
      }
      if (gradeFilter !== 'ALL' && a.student.classApplying !== gradeFilter) return false;
      if (paymentFilter === 'To Verify') {
        if (a.payment?.status !== 'Verification Pending') return false;
      } else if (paymentFilter !== 'ALL' && getPaymentBucket(a.payment) !== paymentFilter) return false;
      if (enquiryTypeFilter !== 'ALL' && (a.enquiryType || 'Online Application') !== enquiryTypeFilter) {
        return false;
      }
      if (followUpFilter !== 'ALL') {
        if (followUpFilter === 'DUE_TODAY_OVERDUE' && !isCallbackDue(a)) return false;
        if (followUpFilter === 'OVERDUE' && !isCallbackOverdue(a)) return false;
        if (followUpFilter === 'UPCOMING') {
          if (!a.followUpAt || parseFollowUpDate(a.followUpAt) <= todayStr) return false;
        }
        if (followUpFilter === 'SCHEDULED' && !a.followUpAt) return false;
        if (followUpFilter === 'NONE' && Boolean(a.followUpAt)) return false;
      }
      if (dateRange !== 'ALL') {
        const diffDays = (now - new Date(a.submittedAt).getTime()) / (1000 * 60 * 60 * 24);
        if (diffDays > rangeDays[dateRange]) return false;
      }
      if (q) {
        const hay = [
          a.id,
          a.student.fullName,
          a.parent.fatherName,
          a.parent.motherName,
          a.parent.phone,
          a.parent.email,
          a.student.classApplying,
          a.enquiryType,
          a.payment.reference,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    admissions,
    search,
    yearFilter,
    statusFilter,
    gradeFilter,
    paymentFilter,
    enquiryTypeFilter,
    followUpFilter,
    docsFilter,
    dateRange,
    smartQueue,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = useMemo(
    () => filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [filtered, currentPage]
  );

  const selectedAdmission = useMemo(
    () => admissions.find((a) => a.id === activeApplicantId) || null,
    [admissions, activeApplicantId]
  );

  const selectedGradeSeatSummary = useMemo(() => {
    if (!selectedAdmission || !activeSession) return null;
    const cfg = activeSession.grades.find(
      (g) => g.name === selectedAdmission.student.classApplying
    );
    if (!cfg || !cfg.seatLimit) return null;
    const confirmed = admissions.filter(
      (a) =>
        a.student.classApplying === cfg.name &&
        (a.status === 'Confirmed / Enrolled' || a.status === 'Approved')
    ).length;
    return { confirmed, limit: cfg.seatLimit };
  }, [selectedAdmission, activeSession, admissions]);

  function toggleRowSelection(id: string) {
    setSelectedRows((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAllPage() {
    const pageIds = paginated.map((a) => a.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedRows.has(id));
    setSelectedRows((prev) => {
      const next = new Set(prev);
      if (allSelected) pageIds.forEach((id) => next.delete(id));
      else pageIds.forEach((id) => next.add(id));
      return next;
    });
  }

  async function handleBulkApplyStatus() {
    const ids = Array.from(selectedRows);
    if (ids.length === 0) return;
    setApplyingBulk(true);
    try {
      const refreshed = await admissionsApi.bulkUpdateStatus(ids, bulkStatusTarget);
      setAdmissions(refreshed);
      setSelectedRows(new Set());
      broadcastAdmissionsChanged();
      notify(
        'Bulk update complete',
        `Moved ${ids.length} applicant${ids.length === 1 ? '' : 's'} to "${bulkStatusTarget}" with Audit Log entries.`,
        'success'
      );
    } finally {
      setApplyingBulk(false);
    }
  }

  // KPI metrics (Total Enquiries, Pending, Follow-up, Approved/Enrolled, Rejected)
  const kpis = useMemo(() => {
    const total = admissions.length;
    const pending = admissions.filter(
      (a) => a.status === 'New Enquiry' || a.status === 'Pending' || a.status === 'Under Review'
    ).length;
    const followUp = admissions.filter(
      (a) => a.status === 'Contacted' || a.status === 'Interview Scheduled'
    ).length;
    const approved = admissions.filter(
      (a) => a.status === 'Confirmed / Enrolled' || a.status === 'Approved'
    ).length;
    const rejected = admissions.filter((a) => a.status === 'Rejected').length;
    return { total, pending, followUp, approved, rejected };
  }, [admissions]);

  async function handleLogAudit(id: string, action: string, details: string) {
    try {
      const updated = await admissionsApi.logAudit(id, action, details);
      setAdmissions((prev) => prev.map((item) => (item.id === id ? updated : item)));
    } catch {
      // non-blocking audit log
    }
  }

  async function handleCreateEnquiry(e: React.FormEvent) {
    e.preventDefault();
    if (!enqStudentName.trim() || !enqParentName.trim() || !enqPhone.trim()) return;
    setSavingEnquiry(true);
    try {
      const created = await admissionsApi.create({
        status: 'New Enquiry',
        enquiryType: enqType,
        student: {
          fullName: enqStudentName.trim(),
          dob: '',
          gender: '',
          classApplying: enqGrade,
          nationality: 'Indian',
          religion: '',
          bloodGroup: '',
          aadhaar: '',
        },
        parent: {
          fatherName: enqParentName.trim(),
          fatherOccupation: '',
          fatherQualification: '',
          motherName: '',
          motherOccupation: '',
          motherQualification: '',
          phone: enqPhone.trim(),
          email: enqEmail.trim(),
          annualIncome: '',
        },
        address: { street: '', city: 'Purnea', district: 'Purnea', state: 'Bihar', pin: '854304' },
        previousSchool: { name: 'N/A', board: '', lastClass: '', tcNo: '', tcDate: '' },
        payment: { amount: 0, currency: 'INR', status: 'Pending', method: '', reference: '' },
        documents: [],
        notes: enqNotes.trim(),
        interview: null,
      });
      setAdmissions((prev) => [created, ...prev]);
      broadcastAdmissionsChanged();
      setEnquiryModalOpen(false);
      setEnqStudentName('');
      setEnqParentName('');
      setEnqPhone('');
      setEnqEmail('');
      setEnqNotes('');
      notify('Enquiry recorded', `Logged ${created.id} for ${created.student.fullName}.`, 'success');
    } finally {
      setSavingEnquiry(false);
    }
  }

  async function handleUpdate(id: string, patch: Partial<Admission>) {
    try {
      const updated = await admissionsApi.update(id, patch);
      setAdmissions((prev) => prev.map((item) => (item.id === id ? updated : item)));
      broadcastAdmissionsChanged();
      notify(
        'Application updated',
        patch.status
          ? `${updated.student.fullName} moved to "${patch.status}".`
          : `Saved updates for ${updated.student.fullName}.`,
        'success'
      );
    } catch (err) {
      notify(
        'Update failed',
        err instanceof Error ? err.message : 'Could not update application.',
        'error'
      );
      throw err;
    }
  }

  async function handleQuickConfirmAdmission(adm: Admission) {
    await handleUpdate(adm.id, { status: 'Confirmed / Enrolled' });
    openApplicantReport(adm.id, { justConfirmed: true });
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await admissionsApi.remove(deleteTarget.id);
      setAdmissions((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      broadcastAdmissionsChanged();
      if (activeApplicantId === deleteTarget.id) handleBackToMonitoring();
      notify('Application deleted', `Removed record ${deleteTarget.id}.`, 'info');
      setDeleteTarget(null);
    } catch (err) {
      notify(
        'Cannot delete enrollment',
        err instanceof Error ? err.message : 'Could not delete this application.',
        'error'
      );
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  async function exportCsv(format: 'csv' | 'excel', subset?: Admission[]) {
    if (!canExport) {
      notify('Permission required', 'Your account does not have permission to export admissions data.', 'error');
      return;
    }
    const targetList = subset && subset.length > 0 ? subset : filtered;
    if (targetList.length === 0) {
      notify('Nothing to export', 'No applications match your active filters.', 'warning');
      return;
    }
    const headers = [
      'Application ID',
      'Enquiry Type',
      'Student Name',
      'Grade Applying For',
      'Father / Guardian',
      'Mother',
      'Phone',
      'Email',
      'Submitted Date',
      'Status',
      'Payment Status',
      'Previous School',
      'Interview Date',
      'Follow-Up Date',
      'Internal Notes',
    ];
    const rows = targetList.map((a) => [
      a.id,
      a.enquiryType || 'Online Application',
      a.student.fullName,
      a.student.classApplying,
      a.parent.fatherName,
      a.parent.motherName,
      a.parent.phone,
      a.parent.email,
      new Date(a.submittedAt).toLocaleDateString('en-IN'),
      a.status,
      a.payment.status,
      a.previousSchool.name,
      a.interview ? `${a.interview.date} ${a.interview.time}` : '',
      a.followUpAt || '',
      a.notes,
    ]);

    try {
      await admissionsApi.recordExportAudit(format, targetList.length);
    } catch (err) {
      notify(
        'Export blocked',
        err instanceof Error ? err.message : 'Your account does not have permission to export.',
        'error'
      );
      return;
    }

    exportTable(format, 'cms-admissions', 'Admissions', headers, rows);
    notify(
      format === 'csv' ? 'CSV exported' : 'Excel sheet exported',
      `Exported ${targetList.length} applications.`,
      'success'
    );
  }

  if (loading) {
    return (
      <div className="space-y-6 max-w-7xl mx-auto">
        <KpiSkeletonGrid count={5} />
        <TableSkeleton rows={6} />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-3xl mx-auto">
        <EmptyState
          icon={<GraduationCap className="h-6 w-6" />}
          title="Could not load admission applications"
          description={loadError}
          action={
            <button
              type="button"
              onClick={loadData}
              className="rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#142845]"
            >
              Retry
            </button>
          }
        />
      </div>
    );
  }

  // Dedicated Full-Page Student Admission Report View (replaces side panel drawer)
  if (activeApplicantId) {
    if (!selectedAdmission) {
      return (
        <div className="space-y-5 max-w-4xl mx-auto">
          <button
            type="button"
            onClick={handleBackToMonitoring}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-[#1E3A5F] hover:text-[#1E3A5F] shadow-2xs transition"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Admission Monitoring
          </button>
          <EmptyState
            icon={<GraduationCap className="h-6 w-6" />}
            title="Student admission record not found"
            description={`No application matching "${activeApplicantId}" was found in Admission Monitoring.`}
            action={
              <button
                type="button"
                onClick={handleBackToMonitoring}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#142845] transition"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Admission Monitoring
              </button>
            }
          />
        </div>
      );
    }

    return (
      <ApplicantReportView
        admission={selectedAdmission}
        officerName={user?.fullName || user?.displayName || 'Admissions Office'}
        gradeSeatSummary={selectedGradeSeatSummary}
        showConfirmMessagePrompt={Boolean(justConfirmedId === selectedAdmission.id)}
        onDismissConfirmPrompt={() => setJustConfirmedId(null)}
        onBack={handleBackToMonitoring}
        onUpdate={handleUpdate}
        onLogAudit={handleLogAudit}
      />
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Page Header & Exports */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#1E3A5F]">
            Admission Monitoring &amp; Pipeline
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Track inquiries, review student dossiers, schedule family interviews, and manage enrollments.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {canEdit && (
            <button
              type="button"
              onClick={() => setEnquiryModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 shadow-xs transition"
            >
              <Plus className="h-3.5 w-3.5" />
              Log Enquiry
            </button>
          )}
          {isSuperAdmin && (
            <Link
              to="/admissions/form-editor"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/60 bg-[#FDF8E7] px-3.5 py-2 text-xs font-semibold text-[#1E3A5F] hover:bg-[#F8ECC4] shadow-xs transition"
            >
              <FileSliders className="h-3.5 w-3.5 text-[#B59224]" />
              Form Editor &amp; Sessions
            </Link>
          )}
          {canExport && (
            <>
              <button
                type="button"
                onClick={() => void exportCsv('csv')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-xs transition"
              >
                <Download className="h-3.5 w-3.5 text-[#1E3A5F]" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => void exportCsv('excel')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#142845] shadow-xs transition"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-[#D4AF37]" />
                Export Excel
              </button>
            </>
          )}
        </div>
      </div>

      {/* Synced Active Academic Session Strip */}
      {activeSession && (
        <section className="rounded-2xl border border-[#1E3A5F]/15 bg-white px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-full bg-[#1E3A5F] px-3 py-1 font-bold text-[#F6DF8F]">
              Active Session: {activeSession.academicYear}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 font-semibold border ${
                activeSession.window.status === 'open'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : activeSession.window.status === 'waitlist'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
              }`}
            >
              {activeSession.window.status === 'open'
                ? 'Admissions Open'
                : activeSession.window.status === 'waitlist'
                  ? 'Waitlist Only'
                  : 'Admissions Closed'}
            </span>
            {activeSession.submission && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold border ${
                  activeSession.submission.paymentEnabled
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-sky-50 text-sky-800 border-sky-200'
                }`}
                title={
                  isSuperAdmin
                    ? 'Controlled via Super Admin Form Editor'
                    : 'View-only: Global fee payment mode is managed by the Super Admin'
                }
              >
                <CreditCard className="h-3 w-3" />
                {activeSession.submission.paymentEnabled
                  ? `Online Fee ON (₹${activeSession.submission.defaultFeeAmount})`
                  : 'Online Fee OFF · Free Submit'}
              </span>
            )}
            <span className="text-slate-500">
              Prefix <strong className="font-mono text-slate-700">{activeSession.applicationIdPrefix}</strong> ·{' '}
              {activeSession.grades.filter((g) => g.enabled).length} grades open · Schema v{activeSession.version}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href="/admission-status"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-[#1E3A5F]"
            >
              Parent Status Tracker <ExternalLink className="h-3 w-3" />
            </a>
            {isSuperAdmin && (
              <Link
                to="/admissions/form-editor"
                className="font-semibold text-[#1E3A5F] hover:underline"
              >
                Payment Toggle &amp; Form Editor →
              </Link>
            )}
          </div>
        </section>
      )}

      {/* 5 KPI Summary Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          {
            label: 'Total Enquiries',
            value: kpis.total,
            icon: Users,
            tone: 'bg-[#1E3A5F]/10 text-[#1E3A5F]',
            accent: 'border-t-[#1E3A5F]',
          },
          {
            label: 'Pending / Review',
            value: kpis.pending,
            icon: Clock,
            tone: 'bg-amber-50 text-amber-700',
            accent: 'border-t-amber-500',
          },
          {
            label: 'Follow-Up / Interview',
            value: kpis.followUp,
            icon: CalendarCheck2,
            tone: 'bg-indigo-50 text-indigo-700',
            accent: 'border-t-indigo-500',
          },
          {
            label: 'Confirmed / Enrolled',
            value: kpis.approved,
            icon: CheckCircle2,
            tone: 'bg-emerald-50 text-emerald-700',
            accent: 'border-t-emerald-500',
          },
          {
            label: 'Rejected',
            value: kpis.rejected,
            icon: XCircle,
            tone: 'bg-rose-50 text-rose-700',
            accent: 'border-t-rose-500',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <article
              key={card.label}
              className={`rounded-2xl border border-slate-200 border-t-4 ${card.accent} bg-white p-4 shadow-xs`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {card.label}
                </p>
                <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${card.tone}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2.5 text-2xl font-bold text-slate-900">{card.value}</p>
            </article>
          );
        })}
      </section>

      {/* Admissions Officer Smart Desk (Priority Queue + Seat Capacity Board) */}
      <SmartDeskPanel
        officerName={user?.fullName || user?.displayName || 'Admissions Officer'}
        isAdmissionAdmin={isAdmissionAdmin}
        admissions={admissions}
        gradesConfig={activeSession?.grades || []}
        activeQueue={smartQueue}
        activeGrade={gradeFilter}
        onSelectQueue={(q) => {
          setSmartQueue(q);
          setPage(1);
        }}
        onSelectGrade={(g) => {
          setGradeFilter(g);
          setPage(1);
        }}
      />

      {/* Analytics Charts */}
      <AdmissionCharts admissions={admissions} />

      {/* Search, Smart Multi-Filter Controls & Table/Kanban View Switcher */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Instant search: Student name, Application ID, parent, phone, Txn ref…"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-10 pr-3 text-xs text-slate-800 focus:border-[#1E3A5F] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(yearFilter !== 'ALL' ||
              statusFilter !== 'ALL' ||
              gradeFilter !== 'ALL' ||
              paymentFilter !== 'ALL' ||
              enquiryTypeFilter !== 'ALL' ||
              followUpFilter !== 'ALL' ||
              docsFilter !== 'ALL' ||
              dateRange !== 'ALL' ||
              smartQueue !== 'NONE' ||
              search.trim() !== '') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setYearFilter('ALL');
                  setStatusFilter('ALL');
                  setGradeFilter('ALL');
                  setPaymentFilter('ALL');
                  setEnquiryTypeFilter('ALL');
                  setFollowUpFilter('ALL');
                  setDocsFilter('ALL');
                  setDateRange('ALL');
                  setSmartQueue('NONE');
                  setPage(1);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                <X className="h-3.5 w-3.5" /> Reset Filters
              </button>
            )}

            {/* Table / Kanban Toggle */}
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition ${
                  viewMode === 'table'
                    ? 'bg-[#1E3A5F] text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" /> Table View
              </button>
              <button
                type="button"
                onClick={() => setViewMode('kanban')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition ${
                  viewMode === 'kanban'
                    ? 'bg-[#1E3A5F] text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Kanban className="h-3.5 w-3.5" /> Kanban Board
              </button>
            </div>
          </div>
        </div>

        {/* 6 Smart Filter Dropdowns */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5">
          <select
            value={yearFilter}
            onChange={(e) => {
              setYearFilter(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-[#1E3A5F] focus:outline-none"
            aria-label="Filter by academic year"
          >
            <option value="ALL">All Years</option>
            {academicYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>

          <select
            value={gradeFilter}
            onChange={(e) => {
              setGradeFilter(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-[#1E3A5F] focus:outline-none"
            aria-label="Filter by grade"
          >
            <option value="ALL">All Grades</option>
            {grades.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-[#1E3A5F] focus:outline-none"
            aria-label="Filter by status"
          >
            <option value="ALL">All Statuses</option>
            <option value="New Enquiry">New Enquiry / Pending</option>
            <option value="Contacted">Contacted</option>
            <option value="Under Review">Under Review</option>
            <option value="Documents Required">Documents Required</option>
            <option value="Interview Scheduled">Interview Scheduled</option>
            <option value="Waitlisted">Waitlisted</option>
            <option value="Confirmed / Enrolled">Confirmed / Enrolled</option>
            <option value="Rejected">Rejected</option>
          </select>

          <select
            value={paymentFilter}
            onChange={(e) => {
              setPaymentFilter(e.target.value as typeof paymentFilter);
              setPage(1);
            }}
            className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-[#1E3A5F] focus:outline-none"
            aria-label="Filter by payment status"
          >
            <option value="ALL">All Payments</option>
            <option value="Paid">Paid</option>
            <option value="Pending">Payment Pending</option>
            <option value="To Verify">Payment reported — to verify</option>
            <option value="Free">Fee Disabled / Free</option>
          </select>

          <select
            value={enquiryTypeFilter}
            onChange={(e) => {
              setEnquiryTypeFilter(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-[#1E3A5F] focus:outline-none"
            aria-label="Filter by source"
          >
            <option value="ALL">All Sources</option>
            <option value="Online Application">Online Form</option>
            <option value="Walk-in Enquiry">Walk-in Enquiry</option>
            <option value="Phone / WhatsApp Enquiry">Phone / WhatsApp</option>
          </select>

          <select
            value={followUpFilter}
            onChange={(e) => {
              setFollowUpFilter(e.target.value as typeof followUpFilter);
              setPage(1);
            }}
            className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-[#1E3A5F] focus:outline-none"
            aria-label="Filter by follow-up due date"
          >
            <option value="ALL">All Follow-Ups</option>
            <option value="DUE_TODAY_OVERDUE">Due Today / Overdue</option>
            <option value="OVERDUE">Overdue Only</option>
            <option value="UPCOMING">Upcoming Callbacks</option>
            <option value="SCHEDULED">Any Reminder Set</option>
            <option value="NONE">No Reminder</option>
          </select>

          <select
            value={dateRange}
            onChange={(e) => {
              setDateRange(e.target.value as typeof dateRange);
              setPage(1);
            }}
            className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-[#1E3A5F] focus:outline-none"
            aria-label="Filter by date range"
          >
            <option value="ALL">All Dates</option>
            <option value="7D">Last 7 Days</option>
            <option value="30D">Last 30 Days</option>
            <option value="90D">Last 90 Days</option>
          </select>
        </div>

        {/* Interactive Applications Table OR Visual Kanban Board */}
        {filtered.length === 0 ? (
          <EmptyState
            icon={<GraduationCap className="h-6 w-6" />}
            title="No applications match your filters"
            description="Try clearing the search query or widening the year, status, grade, payment, source, or follow-up filters."
            action={
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setYearFilter('ALL');
                  setStatusFilter('ALL');
                  setGradeFilter('ALL');
                  setPaymentFilter('ALL');
                  setEnquiryTypeFilter('ALL');
                  setFollowUpFilter('ALL');
                  setDocsFilter('ALL');
                  setDateRange('ALL');
                  setSmartQueue('NONE');
                }}
                className="rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#142845]"
              >
                Reset Filters
              </button>
            }
          />
        ) : viewMode === 'kanban' ? (
          <AdmissionKanbanBoard
            admissions={filtered}
            canEdit={canEdit}
            canApprove={canApprove}
            onMoveStatus={(id, nextStatus) => handleUpdate(id, { status: nextStatus })}
            onSelect={(id) => openApplicantReport(id)}
            onQuickConfirm={handleQuickConfirmAdmission}
          />
        ) : (
          <>
            {/* Bulk Actions Strip (visible when rows are selected) */}
            {selectedRows.size > 0 && (canEdit || canExport) && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1E3A5F]/25 bg-[#1E3A5F]/5 px-4 py-2.5 text-xs">
                <span className="font-bold text-[#1E3A5F]">
                  {selectedRows.size} application{selectedRows.size === 1 ? '' : 's'} selected
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {canEdit && (
                    <>
                      <select
                        value={bulkStatusTarget}
                        onChange={(e) => setBulkStatusTarget(e.target.value as AdmissionStatus)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                        aria-label="Bulk status target"
                      >
                        <option value="Contacted">Move to: Contacted</option>
                        <option value="Under Review">Move to: Under Review</option>
                        <option value="Documents Required">Move to: Documents Required</option>
                        <option value="Interview Scheduled">Move to: Interview Scheduled</option>
                        <option value="Waitlisted">Move to: Waitlisted</option>
                        {canApprove && <option value="Confirmed / Enrolled">Move to: Confirmed / Enrolled</option>}
                        {canApprove && <option value="Rejected">Move to: Rejected</option>}
                      </select>
                      <button
                        type="button"
                        disabled={applyingBulk}
                        onClick={handleBulkApplyStatus}
                        className="rounded-lg bg-[#1E3A5F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#142845] disabled:opacity-50"
                      >
                        {applyingBulk ? 'Updating…' : 'Apply Status'}
                      </button>
                    </>
                  )}
                  {canExport && (
                    <button
                      type="button"
                      onClick={() =>
                        void exportCsv(
                          'csv',
                          admissions.filter((a) => selectedRows.has(a.id))
                        )
                      }
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Export Selected
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedRows(new Set())}
                    className="rounded-lg px-2 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-3 w-9">
                      <input
                        type="checkbox"
                        checked={
                          paginated.length > 0 &&
                          paginated.every((a) => selectedRows.has(a.id))
                        }
                        onChange={toggleSelectAllPage}
                        aria-label="Select all applications on page"
                        className="h-3.5 w-3.5 rounded accent-[#1E3A5F]"
                      />
                    </th>
                    <th className="px-4 py-3">Application ID</th>
                    <th className="px-4 py-3">Student Name</th>
                    <th className="px-4 py-3">Parent / Guardian</th>
                    <th className="px-4 py-3">Grade</th>
                    <th className="px-4 py-3">Payment</th>
                    <th className="px-4 py-3">Submission Date</th>
                    <th className="px-4 py-3">Contact</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginated.map((adm) => (
                    <tr
                      key={adm.id}
                      onClick={() => openApplicantReport(adm.id)}
                      className={`hover:bg-slate-50/90 transition cursor-pointer ${
                        selectedRows.has(adm.id) ? 'bg-[#1E3A5F]/5' : ''
                      }`}
                    >
                      <td
                        className="px-3 py-3.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={selectedRows.has(adm.id)}
                          onChange={() => toggleRowSelection(adm.id)}
                          aria-label={`Select ${adm.student.fullName}`}
                          className="h-3.5 w-3.5 rounded accent-[#1E3A5F]"
                        />
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <p className="font-mono font-semibold text-[#1E3A5F]">{adm.id}</p>
                        <div className="mt-0.5 flex flex-wrap gap-1">
                          <span className="inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                            {adm.enquiryType || 'Online Application'}
                          </span>
                          {adm.followUpAt && (
                            <span
                              title={adm.followUpNote || `Follow-up scheduled for ${adm.followUpAt}`}
                              className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                                isCallbackOverdue(adm)
                                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                                  : 'bg-amber-50 border-amber-200 text-amber-800'
                              }`}
                            >
                              {isCallbackOverdue(adm) ? 'Overdue ' : 'Callback '}
                              {adm.followUpAt.replace('T', ' ').slice(0, 16)}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          {getStudentPhoto(adm) ? (
                            <img
                              src={getStudentPhoto(adm)}
                              alt={adm.student.fullName}
                              className="h-9 w-9 rounded-full object-cover border border-slate-200 shadow-2xs shrink-0"
                            />
                          ) : (
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1E3A5F] text-xs font-bold text-[#F6DF8F] border border-[#D4AF37]/40">
                              {getInitials(adm.student.fullName)}
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">
                              {adm.student.fullName}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {adm.student.gender} · DOB {adm.student.dob || '—'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-slate-800">{adm.parent.fatherName || '—'}</p>
                        <p className="text-[11px] text-slate-500">{adm.parent.motherName || ''}</p>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="rounded-lg bg-[#1E3A5F]/8 px-2.5 py-1 font-semibold text-[#1E3A5F]">
                          {adm.student.classApplying}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <PaymentBadge payment={adm.payment} />
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-slate-600">
                        {new Date(adm.submittedAt).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-slate-800 whitespace-nowrap">
                          {adm.parent.phone}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate max-w-[165px]">
                          {adm.parent.email}
                        </p>
                      </td>
                      <td
                        className="px-4 py-3.5 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {canEdit && (canApprove || !['Confirmed / Enrolled', 'Approved', 'Rejected'].includes(adm.status)) && (
                          <select
                            value={adm.status}
                            onChange={(e) =>
                              handleUpdate(adm.id, { status: e.target.value as AdmissionStatus })
                            }
                            aria-label={`Change status for ${adm.student.fullName}`}
                            className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 focus:border-[#1E3A5F] focus:outline-none"
                          >
                            <option value="New Enquiry">New Enquiry</option>
                            <option value="Contacted">Contacted</option>
                            <option value="Pending">Pending</option>
                            <option value="Under Review">Under Review</option>
                            <option value="Documents Required">Documents Required</option>
                            <option value="Interview Scheduled">Interview Scheduled</option>
                            <option value="Waitlisted">Waitlisted</option>
                            {canApprove && <option value="Confirmed / Enrolled">Confirmed / Enrolled</option>}
                            {canApprove && <option value="Approved">Approved</option>}
                            {canApprove && <option value="Rejected">Rejected</option>}
                          </select>
                        )}
                        <div className="mt-1">
                          <StatusBadge status={adm.status} />
                        </div>
                      </td>
                      <td
                        className="px-4 py-3.5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {(() => {
                          const isProtected = isConfirmedOrApprovedStatus(adm.status);
                          return (
                            <div className="inline-flex items-center gap-1">
                              {canApprove && !isProtected && adm.status !== 'Rejected' && (
                                <button
                                  type="button"
                                  onClick={() => handleQuickConfirmAdmission(adm)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 transition mr-0.5"
                                  title="One-click Confirm Admission"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Confirm
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openApplicantReport(adm.id)}
                                className="rounded-lg p-1.5 text-slate-600 hover:bg-[#1E3A5F]/10 hover:text-[#1E3A5F] transition"
                                title="View full student report"
                              >
                                <Eye className="h-4 w-4" />
                              </button>
                              {canDelete && !isProtected && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(adm)}
                                  className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 transition"
                                  title="Delete application"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1 text-xs text-slate-500">
              <p>
                Showing{' '}
                <strong className="text-slate-800">
                  {(currentPage - 1) * PAGE_SIZE + 1}–
                  {Math.min(currentPage * PAGE_SIZE, filtered.length)}
                </strong>{' '}
                of <strong className="text-slate-800">{filtered.length}</strong> applications
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Prev
                </button>
                <span className="px-2.5 font-semibold text-slate-800">
                  Page {currentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Quick Log Walk-in / Phone Enquiry Modal */}
      {enquiryModalOpen && (
        <div className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-slate-900/55">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 bg-[#1E3A5F] text-white">
              <h3 className="text-sm font-semibold">Log Walk-in / Phone Admission Enquiry</h3>
              <button
                type="button"
                onClick={() => setEnquiryModalOpen(false)}
                className="rounded-lg p-1 text-white/80 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateEnquiry} className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Student Name *</label>
                  <input
                    type="text"
                    required
                    value={enqStudentName}
                    onChange={(e) => setEnqStudentName(e.target.value)}
                    placeholder="Full name"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Grade Applying For</label>
                  <select
                    value={enqGrade}
                    onChange={(e) => setEnqGrade(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                  >
                    {(grades.length ? grades : ['Nursery', 'LKG', 'UKG', 'Class 1', 'Class 2']).map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Parent / Guardian *</label>
                  <input
                    type="text"
                    required
                    value={enqParentName}
                    onChange={(e) => setEnqParentName(e.target.value)}
                    placeholder="Father / Mother name"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone / WhatsApp *</label>
                  <input
                    type="tel"
                    required
                    value={enqPhone}
                    onChange={(e) => setEnqPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email (optional)</label>
                  <input
                    type="email"
                    value={enqEmail}
                    onChange={(e) => setEnqEmail(e.target.value)}
                    placeholder="parent@example.com"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Enquiry Channel</label>
                  <select
                    value={enqType}
                    onChange={(e) => setEnqType(e.target.value as EnquiryType)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                  >
                    <option value="Walk-in Enquiry">Walk-in Enquiry</option>
                    <option value="Phone / WhatsApp Enquiry">Phone / WhatsApp Enquiry</option>
                    <option value="Online Application">Online Application</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Initial Follow-up Notes</label>
                <textarea
                  rows={2}
                  value={enqNotes}
                  onChange={(e) => setEnqNotes(e.target.value)}
                  placeholder="Parent questions, preferred interview date, transport inquiry…"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEnquiryModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEnquiry}
                  className="rounded-xl bg-[#1E3A5F] px-4 py-2 font-semibold text-white hover:bg-[#142845]"
                >
                  {savingEnquiry ? 'Saving…' : 'Save Enquiry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Admission Application?"
        description={
          deleteTarget
            ? `Permanently delete application ${deleteTarget.id} for ${deleteTarget.student.fullName}? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete Application"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
