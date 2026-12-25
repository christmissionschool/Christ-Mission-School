import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BellRing,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  FileText,
  GraduationCap,
  History,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Phone,
  Printer,
  Save,
  School,
  ShieldCheck,
  Sparkles,
  User,
  Users,
  X,
  ZoomIn,
} from 'lucide-react';
import type { Admission, AdmissionDocument, AdmissionStatus, InterviewSchedule } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useEscapeKey } from '../../lib/useEscapeKey';
import { escapeHtml, safeUrl } from '../../lib/sanitize';
import {
  buildPhoneLinks,
  calculateAgeLabel,
  formatDisplayDate,
  formatFullAddress,
  getApprovalDate,
  getInitials,
  getStudentPhoto,
  getStudentSection,
  isConfirmedOrApprovedStatus,
} from '../../lib/confirmedStatus';
import { PaymentBadge, StatusBadge, getPaymentBucket } from '../ui/StatusBadge';
import { SmartMessageTemplates } from './SmartMessageTemplates';

const WORKFLOW_STEPS: AdmissionStatus[] = [
  'New Enquiry',
  'Contacted',
  'Under Review',
  'Documents Required',
  'Interview Scheduled',
  'Waitlisted',
  'Confirmed / Enrolled',
  'Rejected',
];

interface ApplicantReportViewProps {
  admission: Admission;
  officerName?: string;
  gradeSeatSummary?: { confirmed: number; limit: number } | null;
  showConfirmMessagePrompt?: boolean;
  onDismissConfirmPrompt?: () => void;
  onBack: () => void;
  onUpdate: (id: string, patch: Partial<Admission>) => Promise<void>;
  onLogAudit?: (id: string, action: string, details: string) => Promise<void>;
}

function formatBytes(bytes?: number) {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isPdfDocument(doc: AdmissionDocument): boolean {
  const mime = (doc.type || '').toLowerCase();
  const url = (doc.url || '').toLowerCase();
  const fileName = (doc.fileName || '').toLowerCase();
  if (mime === 'application/pdf') {
    if (/\.(png|jpe?g|webp|gif)(\?|$)/i.test(url)) return false;
    return true;
  }
  return (
    /\.pdf(\?|$)/i.test(url) ||
    (fileName.endsWith('.pdf') && !/\.(png|jpe?g|webp|gif)(\?|$)/i.test(url))
  );
}

function PrintableApplicantReport({
  admission,
  officerName,
}: {
  admission: Admission;
  officerName: string;
}) {
  const photoUrl = getStudentPhoto(admission);
  const section = getStudentSection(admission);
  const ageLabel = calculateAgeLabel(admission.student.dob);
  const fullAddress = formatFullAddress(admission);
  const isConfirmed = isConfirmedOrApprovedStatus(admission.status);
  const approvalDate = isConfirmed ? getApprovalDate(admission) : '';
  const docs = admission.documents || [];
  const pay = admission.payment;
  const totalFee = pay?.amountTotal ?? pay?.amount ?? 0;
  const amountPaid = pay?.amountPaid ?? (pay?.status === 'Paid' ? totalFee : 0);
  const balanceDue = pay?.balanceDue ?? Math.max(0, totalFee - amountPaid);

  return (
    <div className="cms-print-profile-root" aria-hidden="true">
      <div className="mx-auto max-w-[780px] text-slate-900 font-sans text-[12px] leading-relaxed">
        {/* Institutional Letterhead */}
        <header className="flex items-center justify-between gap-4 border-b-[3px] border-[#1E3A5F] pb-3.5 mb-5">
          <div className="flex items-center gap-3.5">
            <img
              src="/assets/cms-logo.png"
              alt="Christ Mission School Crest"
              className="h-14 w-14 rounded-xl border border-slate-200 bg-white p-1 object-contain"
            />
            <div>
              <h1 className="font-display text-[22px] font-bold tracking-wide text-[#1E3A5F] leading-none">
                CHRIST MISSION SCHOOL
              </h1>
              <p className="text-[11px] text-slate-600 mt-1">
                India Mission Campus, Mirganj, Purnea, Bihar – 854304
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-[#1D4ED8] mt-0.5">
                Official Student Admission Report
              </p>
            </div>
          </div>
          <div className="text-right">
            <span className="inline-block rounded-full border border-[#1E3A5F] bg-slate-50 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#1E3A5F]">
              {admission.status}
            </span>
            <p className="mt-1.5 font-mono text-[14px] font-bold text-[#1E3A5F]">{admission.id}</p>
            <p className="text-[10.5px] text-slate-500">
              Session: {admission.sessionYear || '2026–2027'}
            </p>
          </div>
        </header>

        {/* 1. Personal Details & Guardian Information */}
        <section className="cms-print-section rounded-xl border border-slate-300 overflow-hidden mb-4">
          <div className="bg-[#1E3A5F] px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-white">
            1. Personal Details &amp; Family Information
          </div>
          <div className="p-4 flex items-start justify-between gap-5">
            <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 flex-1">
              <div className="col-span-2 pb-2 border-b border-slate-200">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Applicant Student Name
                </p>
                <p className="text-[17px] font-bold text-[#1E3A5F] mt-0.5">
                  {admission.student.fullName || '—'}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Date of Birth
                </p>
                <p className="font-semibold text-slate-900">
                  {formatDisplayDate(admission.student.dob)}
                  {ageLabel ? ` (${ageLabel})` : ''}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Gender &amp; Blood Group
                </p>
                <p className="font-semibold text-slate-900">
                  {admission.student.gender || '—'} · {admission.student.bloodGroup || '—'}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Nationality &amp; Religion
                </p>
                <p className="font-semibold text-slate-900">
                  {admission.student.nationality || 'Indian'} · {admission.student.religion || '—'}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Aadhaar Number
                </p>
                <p className="font-mono font-semibold text-slate-900">
                  {admission.student.aadhaar || '—'}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Father / Guardian
                </p>
                <p className="font-semibold text-slate-900">{admission.parent.fatherName || '—'}</p>
                {(admission.parent.fatherOccupation || admission.parent.fatherQualification) && (
                  <p className="text-[10.5px] text-slate-600">
                    {[admission.parent.fatherOccupation, admission.parent.fatherQualification]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Mother
                </p>
                <p className="font-semibold text-slate-900">{admission.parent.motherName || '—'}</p>
                {(admission.parent.motherOccupation || admission.parent.motherQualification) && (
                  <p className="text-[10.5px] text-slate-600">
                    {[admission.parent.motherOccupation, admission.parent.motherQualification]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Primary &amp; Alternate Phone
                </p>
                <p className="font-semibold text-slate-900">
                  {admission.parent.phone || '—'}
                  {admission.parent.alternatePhone ? ` / ${admission.parent.alternatePhone}` : ''}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Parent Email
                </p>
                <p className="font-semibold text-slate-900">{admission.parent.email || '—'}</p>
              </div>
              <div className="col-span-2 pt-1.5 border-t border-slate-100">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Residential Address
                </p>
                <p className="font-semibold text-slate-900">{fullAddress}</p>
              </div>
            </div>
            <div className="shrink-0">
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt={admission.student.fullName}
                  className="w-[104px] h-[134px] object-cover rounded-lg border-2 border-[#1E3A5F]"
                />
              ) : (
                <div className="w-[104px] h-[134px] rounded-lg border-2 border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-500">
                  <span className="text-xl font-bold text-[#1E3A5F]">
                    {getInitials(admission.student.fullName)}
                  </span>
                  <span className="text-[9px] uppercase mt-1">Passport Photo</span>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 2. Academic Information & Fee Payment */}
        <section className="cms-print-section rounded-xl border border-slate-300 overflow-hidden mb-4">
          <div className="bg-[#1E3A5F] px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-white">
            2. Academic Information &amp; Registration Fee
          </div>
          <div className="p-4 grid grid-cols-2 gap-x-6 gap-y-2.5">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Class / Grade Applying For
              </p>
              <p className="font-bold text-slate-900">
                {admission.student.classApplying || '—'}
                {section ? ` · Section ${section}` : ''}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Academic Session &amp; Source
              </p>
              <p className="font-semibold text-slate-900">
                {admission.sessionYear || '2026–2027'} ·{' '}
                {admission.enquiryType || 'Online Application'}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Previous School
              </p>
              <p className="font-semibold text-slate-900">
                {admission.previousSchool?.name || 'First-time entrant'}
                {admission.previousSchool?.board ? ` (${admission.previousSchool.board})` : ''}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Last Class &amp; TC Details
              </p>
              <p className="font-semibold text-slate-900">
                {admission.previousSchool?.lastClass || '—'}
                {admission.previousSchool?.tcNo
                  ? ` · TC #${admission.previousSchool.tcNo}${admission.previousSchool.tcDate ? ` (${admission.previousSchool.tcDate})` : ''}`
                  : ''}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Fee Payment Status
              </p>
              <p className="font-semibold text-slate-900">
                {pay?.status || '—'}
                {totalFee > 0 ? ` · ₹${totalFee.toLocaleString('en-IN')}` : ''}
                {pay?.method ? ` via ${pay.method}` : ''}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Receipt / Transaction Ref.
              </p>
              <p className="font-mono font-semibold text-slate-900">
                {pay?.receiptNumber || pay?.reference || '—'}
                {balanceDue > 0
                  ? ` (Paid ₹${amountPaid.toLocaleString('en-IN')}, Due ₹${balanceDue.toLocaleString('en-IN')})`
                  : ''}
              </p>
            </div>
          </div>
        </section>

        {/* 3. Admission Status, Schedule & Timeline */}
        <section className="cms-print-section rounded-xl border border-slate-300 overflow-hidden mb-4">
          <div className="bg-[#1E3A5F] px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-white">
            3. Admission Status &amp; Schedule
          </div>
          <div className="p-4 grid grid-cols-2 gap-x-6 gap-y-2.5">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Current Pipeline Stage
              </p>
              <p className="font-bold text-[#1E3A5F]">{admission.status}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Submitted Date
              </p>
              <p className="font-semibold text-slate-900">
                {formatDisplayDate(admission.submittedAt, true)}
              </p>
            </div>
            {approvalDate && (
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Confirmed / Approved Date
                </p>
                <p className="font-semibold text-emerald-800">
                  {formatDisplayDate(approvalDate, true)}
                </p>
              </div>
            )}
            {admission.interview?.date && (
              <div className="col-span-2 rounded-lg bg-[#FDF8E7] border border-[#D4AF37] px-3 py-2">
                <strong>Scheduled Interview / Interaction:</strong> {admission.interview.date} at{' '}
                {admission.interview.time || '10:00'} · {admission.interview.location || 'Campus'} (
                {admission.interview.interviewer || 'Admissions Panel'})
              </div>
            )}
          </div>
        </section>

        {/* 4. Documents */}
        <section className="cms-print-section rounded-xl border border-slate-300 overflow-hidden mb-4">
          <div className="bg-[#1E3A5F] px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-white">
            4. Uploaded Documents ({docs.length})
          </div>
          <div className="p-4">
            {docs.length === 0 ? (
              <p className="text-slate-600">No documents uploaded with this application.</p>
            ) : (
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-slate-100 text-left">
                    <th className="border border-slate-300 px-2.5 py-1.5 font-bold">Document</th>
                    <th className="border border-slate-300 px-2.5 py-1.5 font-bold">File Name</th>
                    <th className="border border-slate-300 px-2.5 py-1.5 font-bold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {docs.map((doc) => (
                    <tr key={doc.id}>
                      <td className="border border-slate-300 px-2.5 py-1.5 font-semibold">
                        {doc.label}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5 text-slate-700">
                        {doc.fileName}
                        {doc.size ? ` (${formatBytes(doc.size)})` : ''}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-1.5 font-semibold">
                        {doc.verification?.status ||
                          (doc.physicalCopy ? 'Physical Copy' : 'Attached')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* 5. Notes & Remarks */}
        {admission.notes && (
          <section className="cms-print-section rounded-xl border border-slate-300 overflow-hidden mb-6">
            <div className="bg-[#1E3A5F] px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-white">
              5. Internal Notes &amp; Remarks
            </div>
            <div className="p-4 text-slate-800 whitespace-pre-wrap">{admission.notes}</div>
          </section>
        )}

        {/* Signatures */}
        <footer className="cms-print-section pt-8">
          <div className="grid grid-cols-3 gap-8 text-center text-[11px] text-slate-600">
            <div className="border-t border-slate-400 pt-2">Parent / Guardian Signature</div>
            <div className="border-t border-slate-400 pt-2">
              Prepared by: <strong>{officerName}</strong>
            </div>
            <div className="border-t border-slate-400 pt-2">Admissions Office Seal</div>
          </div>
          <p className="mt-5 text-center text-[10px] text-slate-400">
            Printed from Christ Mission School Admission Monitoring on{' '}
            {new Date().toLocaleString('en-IN', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </p>
        </footer>
      </div>
    </div>
  );
}

export function ApplicantReportView({
  admission,
  officerName = 'Admissions Office',
  gradeSeatSummary,
  showConfirmMessagePrompt = false,
  onDismissConfirmPrompt,
  onBack,
  onUpdate,
  onLogAudit,
}: ApplicantReportViewProps) {
  const { can } = useAuth();
  const canEdit = can('admissions.edit');
  const canApprove = can('admissions.approve');

  const [notes, setNotes] = useState('');
  const [followUpAt, setFollowUpAt] = useState('');
  const [followUpNote, setFollowUpNote] = useState('');
  const [savingFollowUp, setSavingFollowUp] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [activeTemplateId, setActiveTemplateId] = useState<string>('ack');
  const [confirmPromptVisible, setConfirmPromptVisible] = useState(false);
  const [confirmingNow, setConfirmingNow] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState<AdmissionStatus | null>(null);
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [interview, setInterview] = useState<InterviewSchedule>({
    date: '',
    time: '10:00',
    location: 'Principal Office, Admin Block',
    interviewer: 'Principal Rev. Thomas Mathew',
  });
  const [savingNotes, setSavingNotes] = useState(false);
  const [savingInterview, setSavingInterview] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<AdmissionDocument | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<{
    url: string;
    title: string;
    subtitle: string;
    fileName: string;
  } | null>(null);

  useEscapeKey(Boolean(lightboxPhoto), () => setLightboxPhoto(null));

  useEffect(() => {
    setNotes(admission.notes || '');
    const rawFollow = admission.followUpAt || '';
    setFollowUpAt(rawFollow && !rawFollow.includes('T') ? `${rawFollow}T10:00` : rawFollow);
    setFollowUpNote(admission.followUpNote || '');
    setShowTemplates(false);
    setActiveTemplateId('ack');
    setConfirmPromptVisible(showConfirmMessagePrompt);
    setInterview(
      admission.interview || {
        date: '',
        time: '10:30',
        location: 'Principal Office, Admin Block',
        interviewer: 'Principal Rev. Thomas Mathew',
      }
    );
    setPreviewDoc(null);
    setLightboxPhoto(null);
    // Reset only when switching to a different student record so post-confirm banner is not wiped by parent state refresh
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [admission.id]);

  useEffect(() => {
    if (showConfirmMessagePrompt) setConfirmPromptVisible(true);
  }, [showConfirmMessagePrompt]);

  // Enable clean @media print A4 report styling while viewing this student report
  useEffect(() => {
    document.body.classList.add('cms-printing-profile');
    return () => {
      document.body.classList.remove('cms-printing-profile');
    };
  }, [admission.id]);

  const studentPhotoUrl = getStudentPhoto(admission);
  const studentInitials = getInitials(admission.student.fullName);
  const section = getStudentSection(admission);
  const ageLabel = calculateAgeLabel(admission.student.dob);
  const fullAddress = formatFullAddress(admission);

  // Application Readiness Score (0-100%)
  const paymentBucket = getPaymentBucket(admission.payment);
  const readinessChecks = [
    { label: 'Passport Photo', ok: Boolean(studentPhotoUrl) },
    {
      label: 'Birth Certificate',
      ok: (admission.documents || []).some((d) => /birth/i.test(d.label || '')),
    },
    { label: 'Parent Phone', ok: Boolean(admission.parent.phone) },
    {
      label: paymentBucket === 'Free' ? 'Fee Waived / Free' : 'Fee Verified',
      ok: paymentBucket !== 'Pending',
    },
  ];
  const readinessScore = Math.round(
    (readinessChecks.filter((c) => c.ok).length / readinessChecks.length) * 100
  );
  const missingItems = readinessChecks.filter((c) => !c.ok).map((c) => c.label);

  const waDefaultMsg = `Hello ${admission.parent.fatherName || 'Parent'}, this is Christ Mission School Admissions Office regarding application ${admission.id} for ${admission.student.fullName} (${admission.student.classApplying}).`;
  const primaryContact = buildPhoneLinks(admission.parent.phone, waDefaultMsg);
  const altContact = admission.parent.alternatePhone
    ? buildPhoneLinks(admission.parent.alternatePhone)
    : null;
  const cleanPhone = (admission.parent.phone || '').replace(/[^\d+]/g, '');
  const smsHref = cleanPhone ? `sms:${cleanPhone}?body=${encodeURIComponent(waDefaultMsg)}` : '';

  const confirmedMessageBody = `Dear ${admission.parent.fatherName || admission.parent.motherName || 'Parent'}, Congratulations! Admission for ${admission.student.fullName} (${admission.student.classApplying}, Application ID: ${admission.id}) is CONFIRMED at Christ Mission School, Purnea. Track & download confirmation slip: ${typeof window !== 'undefined' ? window.location.origin : ''}/admission-status?id=${encodeURIComponent(admission.id)}`;
  const confirmedWaHref = buildPhoneLinks(admission.parent.phone, confirmedMessageBody).whatsappHref;
  const isAlreadyConfirmed = isConfirmedOrApprovedStatus(admission.status);

  async function handleOneClickConfirm() {
    setConfirmingNow(true);
    try {
      await onUpdate(admission.id, { status: 'Confirmed / Enrolled' });
      setConfirmPromptVisible(true);
      setActiveTemplateId('confirmed');
    } finally {
      setConfirmingNow(false);
    }
  }

  async function handleStatusChange(nextStatus: AdmissionStatus) {
    setUpdatingStatus(nextStatus);
    try {
      await onUpdate(admission.id, { status: nextStatus });
    } finally {
      setUpdatingStatus(null);
    }
  }

  async function handleSaveNotes() {
    setSavingNotes(true);
    try {
      await onUpdate(admission.id, { notes });
    } finally {
      setSavingNotes(false);
    }
  }

  async function handleSaveFollowUp(e: React.FormEvent) {
    e.preventDefault();
    setSavingFollowUp(true);
    try {
      await onUpdate(admission.id, {
        followUpAt: followUpAt || '',
        followUpNote: followUpNote.trim(),
      });
    } finally {
      setSavingFollowUp(false);
    }
  }

  async function handleVerifyPayment(received: boolean) {
    setVerifyingPayment(true);
    try {
      await onUpdate(admission.id, {
        payment: {
          ...admission.payment,
          status: received ? 'Paid' : 'Pending',
          ...(received ? {} : { reference: '', method: '' }),
        },
      });
    } finally {
      setVerifyingPayment(false);
    }
  }

  async function handleSaveInterview(e: React.FormEvent) {
    e.preventDefault();
    if (!interview.date) return;
    setSavingInterview(true);
    try {
      await onUpdate(admission.id, {
        interview,
        status:
          admission.status === 'Pending' || admission.status === 'Under Review'
            ? 'Interview Scheduled'
            : admission.status,
      });
    } finally {
      setSavingInterview(false);
    }
  }

  function handlePrintReport() {
    document.body.classList.add('cms-printing-profile');
    void onLogAudit?.(
      admission.id,
      'Printed Admission Report',
      `Printed full admission report for ${admission.student.fullName}.`
    );
    window.print();
  }

  function handlePrintSlip() {
    const win = window.open('', '_blank', 'width=820,height=920');
    if (!win) return;
    win.opener = null;
    const escHtml = (s: unknown) => escapeHtml(s || '—');
    const cleanPhoto = safeUrl(studentPhotoUrl, { allowDataImage: true });
    const photoTag = cleanPhoto
      ? `<img src="${escHtml(cleanPhoto)}" alt="${escHtml(admission.student.fullName)}" style="width:110px;height:142px;object-fit:cover;border-radius:10px;border:2px solid #1E3A5F;" />`
      : `<div style="width:110px;height:142px;border:2px dashed #94a3b8;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:11px;color:#64748b;">Paste Photo</div>`;
    const interviewBlock = admission.interview?.date
      ? `<div style="margin-top:16px;padding:12px 16px;border-radius:10px;background:#FDF8E7;border:1px solid #D4AF37;">
           <strong>Scheduled Interaction / Interview:</strong> ${escHtml(admission.interview.date)} at ${escHtml(admission.interview.time)} · ${escHtml(admission.interview.location)} (Interviewer: ${escHtml(admission.interview.interviewer)})
         </div>`
      : '';
    win.document.write(`<!doctype html><html><head><title>Admission Slip — ${escHtml(admission.id)}</title>
      <style>
        body{font-family:Inter,Arial,sans-serif;color:#0f172a;margin:0;padding:28px;background:#fff;}
        .sheet{max-width:740px;margin:0 auto;border:2px solid #1E3A5F;border-radius:14px;overflow:hidden;}
        .head{background:#1E3A5F;color:#fff;padding:20px 24px;display:flex;align-items:center;justify-content:space-between;}
        .body{padding:24px;}
        .top{display:flex;justify-content:space-between;gap:20px;align-items:flex-start;border-bottom:1px solid #e2e8f0;padding-bottom:16px;}
        .grid{display:grid;grid-template-columns:1fr 1fr;gap:12px 24px;margin-top:16px;font-size:13px;}
        .label{font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:.06em;font-weight:700;}
        .val{font-weight:600;color:#0f172a;margin-top:2px;}
        .sigs{display:flex;justify-content:space-between;margin-top:46px;padding-top:14px;border-top:1px dashed #cbd5e1;font-size:12px;color:#475569;}
        @media print { .no-print { display:none; } body{padding:0;} }
      </style></head><body>
      <div class="sheet">
        <div class="head">
          <div style="display:flex;align-items:center;gap:12px;">
            <img src="/assets/cms-logo.png" alt="Christ Mission School logo" style="width:52px;height:52px;background:#fff;border-radius:10px;padding:4px;" />
            <div>
              <div style="font-size:20px;font-weight:700;letter-spacing:.03em;">CHRIST MISSION SCHOOL</div>
              <div style="font-size:12px;color:#F6DF8F;">India Mission Campus, Mirganj, Purnea, Bihar – 854304</div>
            </div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:11px;color:#F6DF8F;text-transform:uppercase;letter-spacing:.08em;">Official Admission Slip</div>
            <div style="font-family:monospace;font-size:16px;font-weight:700;">${escHtml(admission.id)}</div>
          </div>
        </div>
        <div class="body">
          <div class="top">
            <div>
              <div class="label">Applicant Student Name</div>
              <div style="font-size:22px;font-weight:700;color:#1E3A5F;margin-top:3px;">${escHtml(admission.student.fullName)}</div>
              <div style="margin-top:8px;font-size:13px;">
                Grade: <strong>${escHtml(admission.student.classApplying)}</strong> &nbsp;|&nbsp;
                Session: <strong>${escHtml(admission.sessionYear || '2026–2027')}</strong> &nbsp;|&nbsp;
                Status: <strong>${escHtml(admission.status)}</strong>
              </div>
              <div style="margin-top:6px;font-size:12px;color:#475569;">
                DOB: ${escHtml(admission.student.dob)} · Gender: ${escHtml(admission.student.gender)} · Blood Group: ${escHtml(admission.student.bloodGroup)}
              </div>
            </div>
            ${photoTag}
          </div>
          <div class="grid">
            <div><div class="label">Father / Guardian</div><div class="val">${escHtml(admission.parent.fatherName)}</div></div>
            <div><div class="label">Mother</div><div class="val">${escHtml(admission.parent.motherName)}</div></div>
            <div><div class="label">Contact Phone</div><div class="val">${escHtml(admission.parent.phone)}</div></div>
            <div><div class="label">Parent Email</div><div class="val">${escHtml(admission.parent.email)}</div></div>
            <div><div class="label">Previous School</div><div class="val">${escHtml(admission.previousSchool?.name)}</div></div>
            <div><div class="label">Registration Fee</div><div class="val">₹${escHtml(admission.payment?.amount ?? 0)} (${escHtml(admission.payment?.status)})</div></div>
            <div style="grid-column:1 / -1;"><div class="label">Address</div><div class="val">${escHtml(fullAddress)}</div></div>
          </div>
          ${interviewBlock}
          <div class="sigs">
            <div>Parent / Guardian Signature</div>
            <div>Prepared by: <strong>${escHtml(officerName)}</strong></div>
            <div>Admissions Office Seal &amp; Signature</div>
          </div>
        </div>
      </div>
      <div class="no-print" style="text-align:center;margin-top:18px;">
        <button id="cmsAdminSlipPrintBtn" style="background:#1E3A5F;color:#fff;border:0;padding:10px 22px;border-radius:10px;font-weight:700;cursor:pointer;">Print / Save as PDF</button>
      </div>
    </body></html>`);
    win.document.close();
    const btn = win.document.getElementById('cmsAdminSlipPrintBtn');
    if (btn) btn.addEventListener('click', () => win.print());
    void onLogAudit?.(
      admission.id,
      'Printed Official Slip',
      `Generated printable admission slip for ${admission.student.fullName}.`
    );
  }

  return (
    <>
      <div className="space-y-6 max-w-7xl mx-auto">
        {/* Top Navigation & Report Header Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-[#1E3A5F] hover:text-[#1E3A5F] shadow-2xs transition shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Admission Monitoring
            </button>
            {isAlreadyConfirmed && (
              <span className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                Protected Confirmed Enrollment
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isAlreadyConfirmed && canApprove && (
              <button
                type="button"
                disabled={confirmingNow}
                onClick={handleOneClickConfirm}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 shadow-xs transition disabled:opacity-60"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {confirmingNow ? 'Confirming…' : 'Confirm Admission'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowTemplates((s) => !s)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                showTemplates
                  ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white'
                  : 'border-[#D4AF37]/60 bg-[#FDF8E7] text-[#1E3A5F] hover:bg-[#F8ECC4]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 text-[#D4AF37]" />
              Templates
            </button>
            <button
              type="button"
              onClick={handlePrintSlip}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-[#1E3A5F] hover:text-[#1E3A5F] shadow-2xs transition"
              title="Open compact counter admission slip"
            >
              <FileText className="h-3.5 w-3.5" />
              Official Slip
            </button>
            <button
              type="button"
              onClick={handlePrintReport}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F1E36] px-4 py-2 text-xs font-bold text-white hover:bg-[#1E3A5F] shadow-xs transition"
              title="Print or Save Full Student Report as PDF"
            >
              <Printer className="h-3.5 w-3.5 text-emerald-300" />
              Print / Export PDF
            </button>
          </div>
        </div>

        {/* Full-Width Report Identity Banner */}
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0A1426] via-[#13284A] to-[#1E3A5F] p-5 sm:p-7 text-white shadow-lg border border-blue-900/35">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 h-60 w-60 rounded-full bg-emerald-500/12 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-16 -bottom-20 h-60 w-60 rounded-full bg-blue-400/15 blur-3xl"
          />

          <div className="relative z-10 flex flex-col md:flex-row md:items-start gap-5 sm:gap-6">
            {/* Student Passport Photo */}
            <div className="shrink-0">
              {studentPhotoUrl ? (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxPhoto({
                      url: studentPhotoUrl,
                      title: admission.student.fullName,
                      subtitle: `Student · ${admission.id} · ${admission.student.classApplying}`,
                      fileName: `${admission.student.fullName.toLowerCase().replace(/\s+/g, '-')}-student-photo.jpg`,
                    })
                  }
                  title="Click to view full-screen or download passport photo"
                  className="group relative w-[92px] h-[118px] sm:w-[104px] sm:h-[132px] rounded-2xl overflow-hidden border-2 border-[#D4AF37]/85 bg-white shadow-xl focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
                >
                  <img
                    src={studentPhotoUrl}
                    alt={`${admission.student.fullName} passport photo`}
                    className="h-full w-full object-cover group-hover:scale-105 transition duration-200"
                  />
                  <span className="absolute inset-0 bg-slate-950/50 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                    <ZoomIn className="h-5 w-5 text-white" />
                  </span>
                </button>
              ) : (
                <div className="w-[92px] h-[118px] sm:w-[104px] sm:h-[132px] rounded-2xl border-2 border-dashed border-white/30 bg-white/10 flex flex-col items-center justify-center text-center">
                  <span className="font-display text-3xl font-bold text-[#F6DF8F]">
                    {studentInitials}
                  </span>
                  <span className="text-[10px] uppercase tracking-wider text-white/60 mt-1">
                    No Photo
                  </span>
                </div>
              )}
            </div>

            {/* Identity Metadata & Quick Communication Bar */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-bold text-[#F6DF8F] bg-white/10 border border-white/15 px-3 py-0.5 rounded-full">
                  {admission.id}
                </span>
                {admission.sessionYear && (
                  <span className="text-xs font-semibold text-white/90 bg-white/12 px-2.5 py-0.5 rounded-full">
                    Session {admission.sessionYear}
                    {admission.schemaVersion ? ` · v${admission.schemaVersion}` : ''}
                  </span>
                )}
                <StatusBadge status={admission.status} />
                <PaymentBadge payment={admission.payment} compact />
                {admission.enquiryType && (
                  <span className="text-[11px] font-medium text-blue-100 bg-white/10 px-2.5 py-0.5 rounded-full">
                    {admission.enquiryType}
                  </span>
                )}
              </div>

              <h1 className="mt-2.5 font-display text-2xl sm:text-4xl font-bold leading-tight text-white">
                {admission.student.fullName}
              </h1>

              <p className="mt-1.5 text-xs sm:text-sm text-blue-100/90 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                  <GraduationCap className="h-4 w-4 text-[#D4AF37]" />
                  Applying for {admission.student.classApplying}
                  {section ? ` · Section ${section}` : ''}
                </span>
                <span className="text-white/35">•</span>
                <span>Submitted {formatDisplayDate(admission.submittedAt, true)}</span>
              </p>

              {/* Quick Parent Communication Actions (auto-logged to Audit Trail) */}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {primaryContact.telHref && (
                  <a
                    href={primaryContact.telHref}
                    onClick={() =>
                      onLogAudit?.(
                        admission.id,
                        'Called Parent',
                        `Initiated phone call to ${admission.parent.phone} (${admission.parent.fatherName || 'Guardian'}).`
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 border border-white/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 transition"
                  >
                    <Phone className="h-3.5 w-3.5 text-[#F6DF8F]" />
                    Call
                  </a>
                )}
                {smsHref && (
                  <a
                    href={smsHref}
                    onClick={() =>
                      onLogAudit?.(
                        admission.id,
                        'Sent SMS to Parent',
                        `Opened SMS composer to ${admission.parent.phone}.`
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 border border-white/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 transition"
                  >
                    <MessageSquare className="h-3.5 w-3.5 text-blue-200" />
                    SMS
                  </a>
                )}
                {admission.parent.email && (
                  <a
                    href={`mailto:${admission.parent.email}?subject=${encodeURIComponent(
                      `Christ Mission School Admission Update — ${admission.id}`
                    )}`}
                    onClick={() =>
                      onLogAudit?.(
                        admission.id,
                        'Sent Email Confirmation',
                        `Opened email confirmation to ${admission.parent.email}.`
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 border border-white/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 transition"
                  >
                    <Mail className="h-3.5 w-3.5 text-blue-200" />
                    Email
                  </a>
                )}
                {primaryContact.whatsappHref && (
                  <a
                    href={primaryContact.whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      onLogAudit?.(
                        admission.id,
                        'Sent WhatsApp Confirmation',
                        `Opened WhatsApp follow-up/confirmation chat with ${admission.parent.phone}.`
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-[#062117] hover:bg-emerald-400 shadow-xs transition"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    WhatsApp
                  </a>
                )}
                {studentPhotoUrl && (
                  <a
                    href={studentPhotoUrl}
                    download={`${admission.student.fullName.toLowerCase().replace(/\s+/g, '-')}-passport-photo.jpg`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/8 border border-white/15 px-3 py-1.5 text-xs font-medium text-white/85 hover:bg-white/15 transition"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Photo
                  </a>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Post-Confirmation Instant Send Message Prompt */}
        {confirmPromptVisible && (
          <section className="rounded-2xl border-2 border-emerald-300 bg-emerald-50 p-4 sm:p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs sm:text-sm font-bold text-emerald-950">
                    Admission Confirmed &amp; Logged by {officerName}!
                  </p>
                  <p className="text-xs text-emerald-800 mt-0.5">
                    Would you like to send the official confirmation message to{' '}
                    <strong>{admission.parent.fatherName || 'Parent'}</strong> right now?
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConfirmPromptVisible(false);
                  onDismissConfirmPrompt?.();
                }}
                className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-100"
                aria-label="Dismiss confirmation prompt"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {confirmedWaHref && (
                <a
                  href={confirmedWaHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    onLogAudit?.(
                      admission.id,
                      'Sent Admission Confirmation (WhatsApp)',
                      `Sent official confirmation message via WhatsApp to ${admission.parent.phone}.`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <MessageCircle className="h-3.5 w-3.5" /> Send WhatsApp Confirmation
                </a>
              )}
              {cleanPhone && (
                <a
                  href={`sms:${cleanPhone}?body=${encodeURIComponent(confirmedMessageBody)}`}
                  onClick={() =>
                    onLogAudit?.(
                      admission.id,
                      'Sent Admission Confirmation (SMS)',
                      `Sent official confirmation message via SMS to ${admission.parent.phone}.`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-50"
                >
                  <MessageSquare className="h-3.5 w-3.5" /> Send SMS
                </a>
              )}
              {admission.parent.email && (
                <a
                  href={`mailto:${admission.parent.email}?subject=${encodeURIComponent(
                    `Congratulations! Admission Confirmed — ${admission.student.fullName} (${admission.id})`
                  )}&body=${encodeURIComponent(confirmedMessageBody)}`}
                  onClick={() =>
                    onLogAudit?.(
                      admission.id,
                      'Sent Admission Confirmation (Email)',
                      `Sent official confirmation email to ${admission.parent.email}.`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                >
                  <Mail className="h-3.5 w-3.5" /> Send Email
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  setActiveTemplateId('confirmed');
                  setShowTemplates(true);
                }}
                className="text-xs font-semibold text-[#1E3A5F] hover:underline ml-auto"
              >
                Customize Message
              </button>
            </div>
          </section>
        )}

        {/* Smart Parent Message Templates Composer */}
        {showTemplates && (
          <SmartMessageTemplates
            admission={admission}
            missingItems={missingItems}
            initialTemplateId={activeTemplateId}
            onSentAction={(channel, tplLabel) =>
              onLogAudit?.(
                admission.id,
                `${channel} Template: ${tplLabel}`,
                `Used smart template "${tplLabel}" via ${channel} for ${admission.student.fullName}.`
              )
            }
          />
        )}

        {/* Structured Full-Page Report Layout (12-column responsive grid) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT REPORT COLUMN (7–8 cols): Personal Details, Academic Info, Documents, Notes */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-6">
            {/* Section 1: Personal Details & Parent / Residence */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5">
              <div className="flex items-center gap-2.5 pb-3.5 border-b border-slate-100">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1E3A5F]/10 text-[#1E3A5F]">
                  <User className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-[#1E3A5F]">Personal Details</h2>
                  <p className="text-[11px] text-slate-500">
                    Student identity, family &amp; guardian profile, and residence
                  </p>
                </div>
              </div>

              {/* Student Fields */}
              <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4 text-xs">
                <div>
                  <dt className="text-[11px] font-medium text-slate-500">Full Name</dt>
                  <dd className="mt-1 font-semibold text-slate-900 text-sm">
                    {admission.student.fullName}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium text-slate-500">Date of Birth</dt>
                  <dd className="mt-1 font-semibold text-slate-900">
                    {formatDisplayDate(admission.student.dob)}
                    {ageLabel && (
                      <span className="ml-1.5 text-slate-500 font-normal">({ageLabel})</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium text-slate-500">Gender &amp; Blood Group</dt>
                  <dd className="mt-1 font-semibold text-slate-900">
                    {admission.student.gender || '—'} · {admission.student.bloodGroup || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium text-slate-500">Religion &amp; Nationality</dt>
                  <dd className="mt-1 font-medium text-slate-800">
                    {admission.student.religion || '—'} · {admission.student.nationality || 'Indian'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium text-slate-500">Aadhaar Number</dt>
                  <dd className="mt-1 font-mono font-medium text-slate-800">
                    {admission.student.aadhaar || '—'}
                  </dd>
                </div>
                {admission.student.mobile && (
                  <div>
                    <dt className="text-[11px] font-medium text-slate-500">Student Mobile</dt>
                    <dd className="mt-1 font-medium text-slate-800">{admission.student.mobile}</dd>
                  </div>
                )}
              </dl>

              {/* Parent / Guardian Sub-section */}
              <div className="pt-4 border-t border-slate-100 space-y-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#1E3A5F]">
                  <Users className="h-4 w-4 text-[#D4AF37]" />
                  Parent / Guardian &amp; Residence
                </div>

                {(admission.parent.fatherPhotoUrl || admission.parent.motherPhotoUrl) && (
                  <div className="flex flex-wrap items-start gap-3">
                    {admission.parent.fatherPhotoUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setLightboxPhoto({
                            url: admission.parent.fatherPhotoUrl!,
                            title: admission.parent.fatherName || 'Father / Guardian',
                            subtitle: `Father / Guardian of ${admission.student.fullName} · ${admission.id}`,
                            fileName: `${(admission.parent.fatherName || 'father').toLowerCase().replace(/\s+/g, '-')}-passport-photo.jpg`,
                          })
                        }
                        className="group flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-2 pr-3.5 hover:border-[#1E3A5F]/40 transition text-left"
                        title="View Father / Guardian passport photo"
                      >
                        <div className="relative w-[46px] h-[60px] rounded-lg overflow-hidden border border-[#D4AF37]/60 bg-white shrink-0">
                          <img
                            src={admission.parent.fatherPhotoUrl}
                            alt="Father / Guardian passport photo"
                            className="h-full w-full object-cover group-hover:scale-105 transition"
                          />
                          <span className="absolute inset-0 bg-slate-900/45 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                            <ZoomIn className="h-3.5 w-3.5 text-white" />
                          </span>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#1E3A5F]">
                            Father / Guardian
                          </p>
                          <p className="text-xs font-semibold text-slate-800 truncate max-w-[140px]">
                            {admission.parent.fatherName || 'Uploaded'}
                          </p>
                          <p className="text-[10px] text-slate-500">Click to zoom</p>
                        </div>
                      </button>
                    )}

                    {admission.parent.motherPhotoUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setLightboxPhoto({
                            url: admission.parent.motherPhotoUrl!,
                            title: admission.parent.motherName || 'Mother',
                            subtitle: `Mother of ${admission.student.fullName} · ${admission.id}`,
                            fileName: `${(admission.parent.motherName || 'mother').toLowerCase().replace(/\s+/g, '-')}-passport-photo.jpg`,
                          })
                        }
                        className="group flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-2 pr-3.5 hover:border-[#1E3A5F]/40 transition text-left"
                        title="View Mother passport photo"
                      >
                        <div className="relative w-[46px] h-[60px] rounded-lg overflow-hidden border border-[#D4AF37]/60 bg-white shrink-0">
                          <img
                            src={admission.parent.motherPhotoUrl}
                            alt="Mother passport photo"
                            className="h-full w-full object-cover group-hover:scale-105 transition"
                          />
                          <span className="absolute inset-0 bg-slate-900/45 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                            <ZoomIn className="h-3.5 w-3.5 text-white" />
                          </span>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#1E3A5F]">
                            Mother
                          </p>
                          <p className="text-xs font-semibold text-slate-800 truncate max-w-[140px]">
                            {admission.parent.motherName || 'Uploaded'}
                          </p>
                          <p className="text-[10px] text-slate-500">Click to zoom</p>
                        </div>
                      </button>
                    )}
                  </div>
                )}

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3.5 text-xs">
                  <div>
                    <dt className="text-[11px] font-medium text-slate-500">Father / Guardian</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">
                      {admission.parent.fatherName || '—'}
                    </dd>
                    {(admission.parent.fatherOccupation || admission.parent.fatherQualification) && (
                      <dd className="text-[11px] text-slate-500 mt-0.5">
                        {[admission.parent.fatherOccupation, admission.parent.fatherQualification]
                          .filter(Boolean)
                          .join(' · ')}
                      </dd>
                    )}
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium text-slate-500">Mother</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">
                      {admission.parent.motherName || '—'}
                    </dd>
                    {(admission.parent.motherOccupation || admission.parent.motherQualification) && (
                      <dd className="text-[11px] text-slate-500 mt-0.5">
                        {[admission.parent.motherOccupation, admission.parent.motherQualification]
                          .filter(Boolean)
                          .join(' · ')}
                      </dd>
                    )}
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium text-slate-500">Primary Phone</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">
                      {primaryContact.telHref ? (
                        <a href={primaryContact.telHref} className="text-[#1D4ED8] hover:underline">
                          {primaryContact.display}
                        </a>
                      ) : (
                        '—'
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium text-slate-500">Alternate Phone</dt>
                    <dd className="mt-0.5 font-medium text-slate-800">
                      {altContact?.telHref ? (
                        <a href={altContact.telHref} className="text-[#1D4ED8] hover:underline">
                          {altContact.display}
                        </a>
                      ) : (
                        '—'
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium text-slate-500">Email Address</dt>
                    <dd className="mt-0.5 font-medium text-slate-800 truncate">
                      {admission.parent.email ? (
                        <a
                          href={`mailto:${admission.parent.email}`}
                          className="text-[#1D4ED8] hover:underline"
                        >
                          {admission.parent.email}
                        </a>
                      ) : (
                        '—'
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium text-slate-500">Annual Family Income</dt>
                    <dd className="mt-0.5 font-medium text-slate-800">
                      {admission.parent.annualIncome || '—'}
                    </dd>
                  </div>
                  <div className="sm:col-span-2 rounded-xl bg-slate-50 border border-slate-100 p-3 flex items-start gap-2.5">
                    <MapPin className="h-4 w-4 text-[#1E3A5F] shrink-0 mt-0.5" />
                    <div>
                      <dt className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                        Residential Address
                      </dt>
                      <dd className="mt-0.5 font-medium text-slate-800 leading-relaxed">
                        {fullAddress}
                      </dd>
                    </div>
                  </div>
                </dl>
              </div>

              {/* Additional Dynamic Form Responses (Module 6 Custom Fields) */}
              {admission.customFields && Object.keys(admission.customFields).length > 0 && (
                <div className="pt-4 border-t border-slate-100">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#1E3A5F] mb-2.5">
                    Additional Form Responses
                  </p>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    {Object.entries(admission.customFields).map(([k, v]) => (
                      <div
                        key={k}
                        className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2"
                      >
                        <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          {k.replace(/_/g, ' ')}
                        </dt>
                        <dd className="mt-0.5 font-medium text-slate-900 break-words">
                          {String(v || '—')}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </section>

            {/* Section 2: Academic Information & Fee Payment */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
              <div className="flex items-center gap-2.5 pb-3.5 mb-4 border-b border-slate-100">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                  <School className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-[#1E3A5F]">
                    Academic Information &amp; Fee Payment
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Grade placement, previous schooling, and registration fee verification
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Academic Details */}
                <div className="space-y-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#1E3A5F]">
                    Academic Background
                  </p>
                  <dl className="space-y-2.5 text-xs">
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Class Applying For</dt>
                      <dd className="font-bold text-[#1E3A5F]">
                        {admission.student.classApplying}
                        {section ? ` · Section ${section}` : ''}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Previous School</dt>
                      <dd className="font-semibold text-slate-900 text-right">
                        {admission.previousSchool.name || 'First-time entrant'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Previous Board</dt>
                      <dd className="font-medium text-slate-800">
                        {admission.previousSchool.board || '—'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Last Class Attended</dt>
                      <dd className="font-medium text-slate-800">
                        {admission.previousSchool.lastClass || '—'}
                      </dd>
                    </div>
                    {admission.previousSchool.tcNo && (
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">Transfer Certificate</dt>
                        <dd className="font-mono font-medium text-slate-800 text-right">
                          #{admission.previousSchool.tcNo}
                          {admission.previousSchool.tcDate
                            ? ` (${admission.previousSchool.tcDate})`
                            : ''}
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>

                {/* Registration Fee Payment */}
                <div className="md:border-l md:border-slate-100 md:pl-5 space-y-2.5">
                  <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#1E3A5F]">
                    <CreditCard className="h-3.5 w-3.5 text-[#D4AF37]" />
                    Registration Fee Payment
                  </p>

                  <div className="flex flex-wrap items-center gap-2">
                    <PaymentBadge payment={admission.payment} />
                    {paymentBucket !== 'Free' && (
                      <span className="text-xs text-slate-500">
                        via {admission.payment.method || 'Online Checkout'}
                      </span>
                    )}
                  </div>

                  {admission.submissionState && (
                    <p className="text-[11px] font-medium text-slate-600">
                      State: {admission.submissionState}
                    </p>
                  )}

                  {admission.entrySource === 'admin_panel' && (
                    <dl
                      className="grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-xl bg-slate-50 border border-slate-200 p-3 text-[11px]"
                      data-testid="office-payment"
                    >
                      <dt className="text-slate-500">Entered at office by</dt>
                      <dd className="font-semibold text-slate-800">
                        {admission.enteredByName || '—'}
                      </dd>
                      {admission.payment.receiptNumber && (
                        <>
                          <dt className="text-slate-500">Receipt No.</dt>
                          <dd className="font-mono font-semibold text-slate-800">
                            {admission.payment.receiptNumber}
                          </dd>
                        </>
                      )}
                      <dt className="text-slate-500">Paid / Total</dt>
                      <dd className="font-semibold text-slate-800">
                        ₹{admission.payment.amountPaid ?? 0} / ₹
                        {admission.payment.amountTotal ?? admission.payment.amount}
                      </dd>
                      {Boolean(admission.payment.balanceDue) && (
                        <>
                          <dt className="text-slate-500">Balance due</dt>
                          <dd className="font-bold text-rose-600">
                            ₹{admission.payment.balanceDue}
                          </dd>
                        </>
                      )}
                      {admission.payment.adjustmentReason && (
                        <>
                          <dt className="text-slate-500">Fee adjusted</dt>
                          <dd className="text-slate-800">
                            ₹{admission.payment.feeBase} → ₹{admission.payment.amountTotal} (
                            {admission.payment.adjustmentReason})
                          </dd>
                        </>
                      )}
                      {admission.payment.transactionRef && (
                        <>
                          <dt className="text-slate-500">Transaction ref</dt>
                          <dd className="font-mono text-slate-800">
                            {admission.payment.transactionRef}
                          </dd>
                        </>
                      )}
                      {safeUrl(admission.payment.paymentProofUrl) && (
                        <>
                          <dt className="text-slate-500">Payment proof</dt>
                          <dd>
                            <a
                              href={safeUrl(admission.payment.paymentProofUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold text-[#1E3A5F] underline"
                            >
                              Open
                            </a>
                          </dd>
                        </>
                      )}
                      {safeUrl(admission.payment.paymentLink, { allowHttp: true }) && (
                        <>
                          <dt className="text-slate-500">Payment link</dt>
                          <dd className="truncate">
                            <a
                              href={safeUrl(admission.payment.paymentLink, { allowHttp: true })}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold text-[#1E3A5F] underline"
                            >
                              {admission.payment.paymentLink}
                            </a>
                          </dd>
                        </>
                      )}
                    </dl>
                  )}

                  {admission.payment.reference && (
                    <p className="font-mono text-[11px] text-slate-500">
                      Ref: {admission.payment.reference}
                    </p>
                  )}

                  {admission.payment.status === 'Verification Pending' && canApprove && (
                    <div className="rounded-xl border border-orange-200 bg-orange-50 p-3">
                      <p className="text-[11px] text-orange-900">
                        The parent reported this payment. Match the reference with the bank
                        statement or cash receipt book before confirming.
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={verifyingPayment}
                          onClick={() => handleVerifyPayment(true)}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                        >
                          Confirm payment received
                        </button>
                        <button
                          type="button"
                          disabled={verifyingPayment}
                          onClick={() => handleVerifyPayment(false)}
                          className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                        >
                          Not received
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Section 3: Documents & Application Readiness */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                    <FileText className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-sm font-bold text-[#1E3A5F]">
                      Documents &amp; Application Readiness ({admission.documents.length})
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Uploaded records and admission dossier completeness
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold border ${
                    readinessScore === 100
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : readinessScore >= 75
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}
                >
                  {readinessScore}% Complete
                </span>
              </div>

              {/* Readiness Progress Bar */}
              <div className="rounded-xl bg-slate-50 border border-slate-100 p-3.5 space-y-2.5">
                <div className="h-2 w-full rounded-full bg-slate-200/80 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      readinessScore === 100
                        ? 'bg-emerald-500'
                        : readinessScore >= 75
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                    }`}
                    style={{ width: `${readinessScore}%` }}
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {readinessChecks.map((chk) => (
                    <span
                      key={chk.label}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-0.5 text-[11px] font-semibold border ${
                        chk.ok
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}
                    >
                      {chk.ok ? '✓' : '✕'} {chk.label}
                    </span>
                  ))}
                </div>
              </div>

              {/* Uploaded Documents List */}
              {admission.documents.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
                  No documents uploaded with this application.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {admission.documents.map((doc) => {
                    const isPreviewing = previewDoc?.id === doc.id;
                    const docUrl = doc.url || '/assets/cms-admission-students.png';
                    return (
                      <div
                        key={doc.id}
                        className={`flex items-center justify-between gap-2.5 rounded-xl border p-3.5 transition ${
                          isPreviewing
                            ? 'border-[#1D4ED8] bg-blue-50/40'
                            : 'border-slate-200 bg-slate-50/70 hover:border-[#1E3A5F]/35'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-xs font-semibold text-slate-900 truncate">
                              {doc.label}
                            </p>
                            {doc.verification?.status === 'Verified' && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-700">
                                <CheckCircle2 className="h-2.5 w-2.5" /> Verified
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            {doc.fileName} · {formatBytes(doc.size)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(isPreviewing ? null : doc)}
                            className={`rounded-lg p-1.5 border transition ${
                              isPreviewing
                                ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                                : 'text-slate-600 hover:bg-white hover:text-[#1E3A5F] border-transparent hover:border-slate-200'
                            }`}
                            title={isPreviewing ? 'Close preview' : 'Preview document'}
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <a
                            href={docUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-[#1D4ED8] border border-transparent hover:border-slate-200"
                            title="Open document in new tab"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </a>
                          <a
                            href={docUrl}
                            download={doc.fileName}
                            className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-emerald-700 border border-transparent hover:border-slate-200"
                            title="Download document"
                          >
                            <Download className="h-4 w-4" />
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Inline Document Preview */}
              {previewDoc && (
                <div className="rounded-xl border border-slate-200 bg-slate-900/5 p-3.5">
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <p className="text-xs font-semibold text-slate-800 truncate">
                      Preview: {previewDoc.label} ({previewDoc.fileName})
                    </p>
                    <button
                      type="button"
                      onClick={() => setPreviewDoc(null)}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-900"
                    >
                      Close preview
                    </button>
                  </div>
                  {isPdfDocument(previewDoc) && safeUrl(previewDoc.url) ? (
                    <iframe
                      src={safeUrl(previewDoc.url)}
                      title={previewDoc.label}
                      sandbox="allow-same-origin"
                      className="h-80 w-full rounded-lg border border-slate-200 bg-white"
                    />
                  ) : (
                    <img
                      src={safeUrl(previewDoc.url) || '/assets/cms-admission-students.png'}
                      alt={previewDoc.label}
                      className="max-h-80 w-full rounded-lg object-contain bg-white border border-slate-200"
                    />
                  )}
                </div>
              )}
            </section>

            {/* Section 4: Notes & Remarks */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
              <div className="flex items-center gap-2.5 pb-3.5 mb-4 border-b border-slate-100">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#D4AF37]/15 text-[#997A18]">
                  <ClipboardCheck className="h-4 w-4" />
                </span>
                <div>
                  <label
                    htmlFor="admin-report-notes-box"
                    className="block text-sm font-bold text-[#1E3A5F]"
                  >
                    Internal Notes &amp; Remarks
                  </label>
                  <p className="text-[11px] text-slate-500">
                    Screening remarks, scholarship eligibility notes, or transport inquiries
                  </p>
                </div>
              </div>

              <textarea
                id="admin-report-notes-box"
                rows={4}
                value={notes}
                disabled={!canEdit}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Add screening remarks, scholarship eligibility notes, or transport requests…"
                className="w-full rounded-xl border border-slate-200 p-3.5 text-xs sm:text-sm text-slate-800 focus:border-[#1E3A5F] focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
              />
              {canEdit && (
                <div className="mt-3 flex justify-end">
                  <button
                    type="button"
                    disabled={savingNotes}
                    onClick={handleSaveNotes}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#142845] disabled:opacity-50 transition"
                  >
                    <Save className="h-3.5 w-3.5 text-[#D4AF37]" />
                    {savingNotes ? 'Saving…' : 'Save Notes'}
                  </button>
                </div>
              )}
            </section>
          </div>

          {/* RIGHT WORKFLOW & TIMELINE COLUMN (4–5 cols): Pipeline Stage, Interview, Follow-Up, Audit Log */}
          <div className="lg:col-span-5 xl:col-span-4 space-y-6">
            {/* Section 5: Admission Status & Pipeline Controls */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#1E3A5F]">
                  Admission Pipeline Stage
                </h2>
                {gradeSeatSummary && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold border ${
                      gradeSeatSummary.confirmed >= gradeSeatSummary.limit
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : gradeSeatSummary.confirmed / gradeSeatSummary.limit >= 0.85
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    {gradeSeatSummary.confirmed >= gradeSeatSummary.limit && (
                      <AlertTriangle className="h-3 w-3" />
                    )}
                    {admission.student.classApplying} Seats: {gradeSeatSummary.confirmed}/
                    {gradeSeatSummary.limit}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {WORKFLOW_STEPS.map((step) => {
                  const active =
                    admission.status === step ||
                    (step === 'New Enquiry' && admission.status === 'Pending') ||
                    (step === 'Confirmed / Enrolled' && admission.status === 'Approved');
                  const isDecision =
                    step === 'Confirmed / Enrolled' || step === 'Rejected';
                  const disabled =
                    !canEdit ||
                    (isDecision && !canApprove) ||
                    updatingStatus !== null;
                  return (
                    <button
                      key={step}
                      type="button"
                      disabled={disabled}
                      onClick={() => handleStatusChange(step)}
                      title={
                        isDecision && !canApprove
                          ? 'Requires admissions.approve permission'
                          : undefined
                      }
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold border transition disabled:opacity-55 ${
                        active
                          ? step === 'Rejected'
                            ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                            : step === 'Confirmed / Enrolled'
                              ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                              : 'bg-[#1E3A5F] text-white border-[#1E3A5F] shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-[#1E3A5F]/40'
                      }`}
                    >
                      {active && <CheckCircle2 className="h-3.5 w-3.5" />}
                      {updatingStatus === step ? 'Updating…' : step}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Section 6: Interview / Interaction Scheduler */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#1E3A5F] pb-3 mb-3.5 border-b border-slate-100">
                <Calendar className="h-4 w-4 text-[#D4AF37]" />
                Interview / Interaction Scheduler
              </div>
              <form onSubmit={handleSaveInterview} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Interview Date *
                  </label>
                  <input
                    type="date"
                    required
                    disabled={!canEdit}
                    value={interview.date}
                    onChange={(e) => setInterview({ ...interview, date: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Time *
                  </label>
                  <input
                    type="time"
                    required
                    disabled={!canEdit}
                    value={interview.time}
                    onChange={(e) => setInterview({ ...interview, time: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none disabled:bg-slate-50"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Venue / Room
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={interview.location}
                    onChange={(e) => setInterview({ ...interview, location: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none disabled:bg-slate-50"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Interviewer
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={interview.interviewer}
                    onChange={(e) => setInterview({ ...interview, interviewer: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none disabled:bg-slate-50"
                  />
                </div>
                {canEdit && (
                  <div className="sm:col-span-2 flex justify-end pt-1">
                    <button
                      type="submit"
                      disabled={savingInterview || !interview.date}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#142845] disabled:opacity-50 transition"
                    >
                      <Calendar className="h-3.5 w-3.5 text-[#D4AF37]" />
                      {savingInterview ? 'Scheduling…' : 'Save Interview Schedule'}
                    </button>
                  </div>
                )}
              </form>
            </section>

            {/* Section 7: Next Follow-Up Callback Reminder */}
            <section className="rounded-2xl border border-amber-200 bg-amber-50/45 p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-amber-200/70">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-900">
                  <BellRing className="h-4 w-4 text-amber-600" />
                  Follow-Up Callback Reminder
                </div>
                {admission.followUpAt && canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setFollowUpAt('');
                      setFollowUpNote('');
                      void onUpdate(admission.id, { followUpAt: '', followUpNote: '' });
                    }}
                    className="text-[11px] font-semibold text-amber-800 hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>
              <form onSubmit={handleSaveFollowUp} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Callback Date &amp; Time
                  </label>
                  <input
                    type="datetime-local"
                    disabled={!canEdit}
                    value={followUpAt}
                    onChange={(e) => setFollowUpAt(e.target.value)}
                    className="w-full rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Follow-Up Reason
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={followUpNote}
                    onChange={(e) => setFollowUpNote(e.target.value)}
                    placeholder="e.g. Confirm TC & interview"
                    className="w-full rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none disabled:bg-slate-50"
                  />
                </div>
                {canEdit && (
                  <button
                    type="submit"
                    disabled={savingFollowUp || !followUpAt}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-45 transition"
                  >
                    <BellRing className="h-3.5 w-3.5" />
                    {savingFollowUp ? 'Saving…' : 'Set Callback Alert'}
                  </button>
                )}
              </form>
            </section>

            {/* Section 8: Activity & Audit Timeline */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3.5">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#1E3A5F]">
                  <History className="h-4 w-4 text-[#D4AF37]" />
                  Admission Timeline ({admission.auditLog?.length || 0})
                </div>
                <span className="text-[10px] text-slate-400">Staff &amp; timestamps</span>
              </div>

              {!admission.auditLog || admission.auditLog.length === 0 ? (
                <p className="text-xs text-slate-500">No recorded activity yet.</p>
              ) : (
                <ol className="relative border-l-2 border-slate-200 ml-2 space-y-3.5 pl-4 max-h-[420px] overflow-y-auto pr-1">
                  {admission.auditLog.map((entry) => (
                    <li key={entry.id} className="relative">
                      <span
                        className={`absolute -left-[22px] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-white ${
                          entry.actorRole === 'super_admin' ? 'bg-[#1E3A5F]' : 'bg-teal-600'
                        }`}
                      />
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="font-bold text-slate-900">{entry.action}</span>
                        <span className="text-slate-400">by</span>
                        <span className="font-semibold text-[#1E3A5F]">{entry.actorName}</span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-bold uppercase ${
                            entry.actorRole === 'super_admin'
                              ? 'bg-[#1E3A5F]/10 text-[#1E3A5F]'
                              : 'bg-teal-50 text-teal-800 border border-teal-200'
                          }`}
                        >
                          {entry.actorRole === 'super_admin' ? 'Super Admin' : 'Admin'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-600 leading-relaxed">
                        {entry.details}
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-400">
                        {new Date(entry.timestamp).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        </div>
      </div>

      {/* Photo Lightbox (for zooming passport photos only) */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-xs"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-md w-full rounded-2xl bg-white shadow-2xl overflow-hidden border border-slate-200"
          >
            <div className="flex items-center justify-between px-4 py-3 bg-[#1E3A5F] text-white">
              <div className="min-w-0">
                <p className="text-xs font-bold truncate">{lightboxPhoto.title}</p>
                <p className="text-[10px] text-[#F6DF8F] font-mono truncate">
                  {lightboxPhoto.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                className="rounded-lg p-1 text-white/80 hover:bg-white/10"
                aria-label="Close photo lightbox"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="bg-slate-900 p-6 flex items-center justify-center">
              <img
                src={lightboxPhoto.url}
                alt={lightboxPhoto.title}
                className="w-[245px] h-[315px] object-cover rounded-xl border-4 border-white shadow-xl"
              />
            </div>
            <div className="flex items-center justify-between px-4 py-3 bg-slate-50 border-t border-slate-200">
              <span className="text-[11px] text-slate-500">Passport Frame (3.5 × 4.5)</span>
              <a
                href={lightboxPhoto.url}
                download={lightboxPhoto.fileName}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#142845]"
              >
                <Download className="h-3.5 w-3.5 text-[#D4AF37]" /> Download Photo
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Clean @media print A4 Report Portal */}
      {typeof document !== 'undefined'
        ? createPortal(
            <PrintableApplicantReport admission={admission} officerName={officerName} />,
            document.body
          )
        : null}
    </>
  );
}
