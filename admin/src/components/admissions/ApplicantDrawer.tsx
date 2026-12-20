import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  BellRing,
  Calendar,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  History,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Phone,
  Printer,
  Save,
  School,
  Sparkles,
  User,
  X,
  ZoomIn,
} from 'lucide-react';
import type { Admission, AdmissionDocument, AdmissionStatus, InterviewSchedule } from '../../types';
import { PaymentBadge, StatusBadge, getPaymentBucket } from '../ui/StatusBadge';
import { SmartMessageTemplates } from './SmartMessageTemplates';

const WORKFLOW_STEPS: AdmissionStatus[] = [
  'New Enquiry',
  'Contacted',
  'Under Review',
  'Interview Scheduled',
  'Confirmed / Enrolled',
  'Rejected',
];

interface ApplicantDrawerProps {
  admission: Admission | null;
  officerName?: string;
  gradeSeatSummary?: { confirmed: number; limit: number } | null;
  showConfirmMessagePrompt?: boolean;
  onDismissConfirmPrompt?: () => void;
  onClose: () => void;
  onUpdate: (id: string, patch: Partial<Admission>) => Promise<void>;
  onLogAudit?: (id: string, action: string, details: string) => Promise<void>;
}

function formatBytes(bytes: number) {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ApplicantDrawer({
  admission,
  officerName = 'Admissions Office',
  gradeSeatSummary,
  showConfirmMessagePrompt = false,
  onDismissConfirmPrompt,
  onClose,
  onUpdate,
  onLogAudit,
}: ApplicantDrawerProps) {
  const [notes, setNotes] = useState('');
  const [followUpAt, setFollowUpAt] = useState('');
  const [followUpNote, setFollowUpNote] = useState('');
  const [savingFollowUp, setSavingFollowUp] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [activeTemplateId, setActiveTemplateId] = useState<string>('ack');
  const [confirmPromptVisible, setConfirmPromptVisible] = useState(false);
  const [confirmingNow, setConfirmingNow] = useState(false);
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

  useEffect(() => {
    if (!admission) return;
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
  }, [admission, showConfirmMessagePrompt]);

  if (!admission) return null;

  const studentPhotoUrl =
    admission.student.photoUrl ||
    (admission.documents || []).find((d) => /photo/i.test(d.label || '') && Boolean(d.url))?.url ||
    '';

  // Compute Application Readiness Score (0-100%)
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

  async function handleSaveFollowUp(e: React.FormEvent) {
    e.preventDefault();
    if (!admission) return;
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

  function handlePrintSlip() {
    if (!admission) return;
    const win = window.open('', '_blank', 'width=820,height=920');
    if (!win) return;
    const escHtml = (s: string) =>
      String(s || '—')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    const photoTag = studentPhotoUrl
      ? `<img src="${studentPhotoUrl}" style="width:110px;height:142px;object-fit:cover;border-radius:10px;border:2px solid #1E3A5F;" />`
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
            <img src="/assets/cms-logo.png" style="width:52px;height:52px;background:#fff;border-radius:10px;padding:4px;" />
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
            <div><div class="label">Previous School</div><div class="val">${escHtml(admission.previousSchool.name)}</div></div>
            <div><div class="label">Registration Fee</div><div class="val">₹${admission.payment.amount} (${escHtml(admission.payment.status)})</div></div>
            <div style="grid-column:1 / -1;"><div class="label">Address</div><div class="val">${escHtml([admission.address.street, admission.address.city, admission.address.district, admission.address.state, admission.address.pin].filter(Boolean).join(', '))}</div></div>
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
        <button onclick="window.print()" style="background:#1E3A5F;color:#fff;border:0;padding:10px 22px;border-radius:10px;font-weight:700;cursor:pointer;">Print / Save as PDF</button>
      </div>
    </body></html>`);
    win.document.close();
    onLogAudit?.(admission.id, 'Printed Official Slip', `Generated printable admission slip for ${admission.student.fullName}.`);
  }
  const studentInitials = (admission.student.fullName || 'S')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  const cleanPhone = (admission.parent.phone || '').replace(/[^\d+]/g, '');
  const waPhone = cleanPhone.replace(/^\+/, '');
  const waMessage = encodeURIComponent(
    `Hello ${admission.parent.fatherName || 'Parent'}, this is Christ Mission School Admissions Office regarding application ${admission.id} for ${admission.student.fullName} (${admission.student.classApplying}).`
  );
  const confirmedMessageBody = `Dear ${admission.parent.fatherName || admission.parent.motherName || 'Parent'}, Congratulations! Admission for ${admission.student.fullName} (${admission.student.classApplying}, Application ID: ${admission.id}) is CONFIRMED at Christ Mission School, Purnea. Track & download confirmation slip: ${typeof window !== 'undefined' ? window.location.origin : ''}/admission-status?id=${encodeURIComponent(admission.id)}`;
  const isAlreadyConfirmed =
    admission.status === 'Confirmed / Enrolled' || admission.status === 'Approved';

  async function handleOneClickConfirm() {
    if (!admission) return;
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
    if (!admission) return;
    await onUpdate(admission.id, { status: nextStatus });
  }

  async function handleSaveNotes() {
    if (!admission) return;
    setSavingNotes(true);
    try {
      await onUpdate(admission.id, { notes });
    } finally {
      setSavingNotes(false);
    }
  }

  async function handleSaveInterview(e: React.FormEvent) {
    e.preventDefault();
    if (!admission || !interview.date) return;
    setSavingInterview(true);
    try {
      await onUpdate(admission.id, {
        interview,
        status: admission.status === 'Pending' || admission.status === 'Under Review'
          ? 'Interview Scheduled'
          : admission.status,
      });
    } finally {
      setSavingInterview(false);
    }
  }

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-[1px]"
        />

        <motion.div
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', damping: 28, stiffness: 280 }}
          className="relative z-10 flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl border-l border-slate-200"
        >
          {/* Drawer Header with Student Passport-Size Photo */}
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-[#1E3A5F] px-6 py-5 text-white shrink-0">
            <div className="flex items-start gap-4 min-w-0">
              {/* Passport-Size Frame (3.5:4.5 ratio) */}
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
                  className="group relative w-[78px] h-[100px] shrink-0 rounded-xl overflow-hidden border-2 border-[#D4AF37]/80 bg-white shadow-lg focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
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
                <div className="w-[78px] h-[100px] shrink-0 rounded-xl border-2 border-dashed border-white/30 bg-white/10 flex flex-col items-center justify-center text-center">
                  <span className="font-display text-2xl font-bold text-[#F6DF8F]">
                    {studentInitials}
                  </span>
                  <span className="text-[9px] uppercase tracking-wider text-white/60 mt-0.5">
                    No Photo
                  </span>
                </div>
              )}

              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs font-semibold text-[#F6DF8F] bg-white/10 px-2.5 py-0.5 rounded-full">
                    {admission.id}
                  </span>
                  {admission.sessionYear && (
                    <span className="text-[11px] font-semibold text-white/90 bg-white/12 px-2.5 py-0.5 rounded-full">
                      Session {admission.sessionYear}
                      {admission.schemaVersion ? ` · v${admission.schemaVersion}` : ''}
                    </span>
                  )}
                  <StatusBadge status={admission.status} />
                  <PaymentBadge payment={admission.payment} compact />
                </div>
                <h2 className="mt-2 font-display text-2xl font-bold leading-tight truncate">
                  {admission.student.fullName}
                </h2>
                <p className="text-xs text-white/75 mt-0.5">
                  Applying for <strong className="text-white">{admission.student.classApplying}</strong> · Submitted{' '}
                  {new Date(admission.submittedAt).toLocaleString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
                {studentPhotoUrl && (
                  <div className="mt-2 flex items-center gap-3 text-[11px]">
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
                      className="inline-flex items-center gap-1 text-[#F6DF8F] hover:underline font-medium"
                    >
                      <ZoomIn className="h-3 w-3" /> View Passport Photo
                    </button>
                    <a
                      href={studentPhotoUrl}
                      download={`${admission.student.fullName.toLowerCase().replace(/\s+/g, '-')}-passport-photo.jpg`}
                      className="inline-flex items-center gap-1 text-white/80 hover:text-white font-medium"
                    >
                      <Download className="h-3 w-3" /> Download
                    </a>
                  </div>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 text-white/75 hover:bg-white/10 hover:text-white transition shrink-0"
              aria-label="Close applicant details"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* 1-Click Smart Confirm & Parent Quick Actions Bar (Auto-logs to Activity / Audit Log) */}
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-6 py-3 shrink-0">
            {!isAlreadyConfirmed && (
              <button
                type="button"
                disabled={confirmingNow}
                onClick={handleOneClickConfirm}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 shadow-xs transition disabled:opacity-60"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {confirmingNow ? 'Confirming…' : 'Confirm Admission'}
              </button>
            )}
            <a
              href={`tel:${cleanPhone}`}
              onClick={() =>
                onLogAudit?.(
                  admission.id,
                  'Called Parent',
                  `Initiated phone call to ${admission.parent.phone} (${admission.parent.fatherName || 'Guardian'}).`
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#1E3A5F] hover:text-[#1E3A5F] transition"
            >
              <Phone className="h-3.5 w-3.5" />
              Call
            </a>
            <a
              href={`sms:${cleanPhone}?body=${waMessage}`}
              onClick={() =>
                onLogAudit?.(
                  admission.id,
                  'Sent SMS to Parent',
                  `Opened SMS composer to ${admission.parent.phone}.`
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 transition"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              SMS
            </a>
            <a
              href={`mailto:${admission.parent.email}?subject=${encodeURIComponent(
                `Christ Mission School Admission Update — ${admission.id}`
              )}`}
              onClick={() =>
                onLogAudit?.(
                  admission.id,
                  'Sent Email Confirmation',
                  `Opened email confirmation to ${admission.parent.email || 'parent email'}.`
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#1E3A5F] hover:text-[#1E3A5F] transition"
            >
              <Mail className="h-3.5 w-3.5" />
              Email
            </a>
            <a
              href={`https://wa.me/${waPhone}?text=${waMessage}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                onLogAudit?.(
                  admission.id,
                  'Sent WhatsApp Confirmation',
                  `Opened WhatsApp follow-up/confirmation chat with ${admission.parent.phone}.`
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#142845] transition shadow-xs"
            >
              <MessageCircle className="h-3.5 w-3.5 text-[#D4AF37]" />
              WhatsApp
            </a>
            <button
              type="button"
              onClick={() => setShowTemplates((s) => !s)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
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
              className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#1E3A5F] hover:text-[#1E3A5F] transition"
              title="Print official Christ Mission School confirmation slip"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Slip
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Post-Confirmation Instant Send Message Prompt */}
            {confirmPromptVisible && (
              <div className="rounded-2xl border-2 border-emerald-300 bg-emerald-50 p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-bold text-emerald-950">
                        Admission Confirmed &amp; Logged by {officerName}!
                      </p>
                      <p className="text-[11px] text-emerald-800 mt-0.5">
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
                  <a
                    href={`https://wa.me/${waPhone}?text=${encodeURIComponent(confirmedMessageBody)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      onLogAudit?.(
                        admission.id,
                        'Sent Admission Confirmation (WhatsApp)',
                        `Sent official confirmation message via WhatsApp to ${admission.parent.phone}.`
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <MessageCircle className="h-3.5 w-3.5" /> Send WhatsApp Confirmation
                  </a>
                  <a
                    href={`sms:${cleanPhone}?body=${encodeURIComponent(confirmedMessageBody)}`}
                    onClick={() =>
                      onLogAudit?.(
                        admission.id,
                        'Sent Admission Confirmation (SMS)',
                        `Sent official confirmation message via SMS to ${admission.parent.phone}.`
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-50"
                  >
                    <MessageSquare className="h-3.5 w-3.5" /> Send SMS
                  </a>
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
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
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
              </div>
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

            {/* Application Readiness Score Bar */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#1E3A5F]">
                  Application Readiness Score
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    readinessScore === 100
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : readinessScore >= 75
                        ? 'bg-amber-50 text-amber-800 border border-amber-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                  }`}
                >
                  {readinessScore}% Complete
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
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
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {readinessChecks.map((chk) => (
                  <span
                    key={chk.label}
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10.5px] font-semibold border ${
                      chk.ok
                        ? 'bg-emerald-50/70 text-emerald-800 border-emerald-200'
                        : 'bg-rose-50/70 text-rose-700 border-rose-200'
                    }`}
                  >
                    {chk.ok ? '✓' : '✕'} {chk.label}
                  </span>
                ))}
              </div>
            </section>

            {/* Quick Status Workflow Updater */}
            <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Admission Pipeline Stage
                </p>
                {gradeSeatSummary && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold border ${
                      gradeSeatSummary.confirmed >= gradeSeatSummary.limit
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : gradeSeatSummary.confirmed / gradeSeatSummary.limit >= 0.85
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    {gradeSeatSummary.confirmed >= gradeSeatSummary.limit && (
                      <AlertTriangle className="h-3 w-3" />
                    )}
                    {admission.student.classApplying} Seats: {gradeSeatSummary.confirmed}/{gradeSeatSummary.limit}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {WORKFLOW_STEPS.map((step) => {
                  const active =
                    admission.status === step ||
                    (step === 'New Enquiry' && admission.status === 'Pending') ||
                    (step === 'Confirmed / Enrolled' && admission.status === 'Approved');
                  return (
                    <button
                      key={step}
                      type="button"
                      onClick={() => handleStatusChange(step)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold border transition ${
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
                      {step}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Student & Parent Info Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <section className="rounded-2xl border border-slate-200 p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1E3A5F]">
                  <User className="h-4 w-4 text-[#D4AF37]" />
                  Student Details
                </div>
                <dl className="space-y-1.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Full Name</dt>
                    <dd className="font-semibold text-slate-900">{admission.student.fullName}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Date of Birth</dt>
                    <dd className="font-medium text-slate-800">{admission.student.dob || '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Gender / Blood Group</dt>
                    <dd className="font-medium text-slate-800">
                      {admission.student.gender || '—'} · {admission.student.bloodGroup || '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Religion / Nationality</dt>
                    <dd className="font-medium text-slate-800">
                      {admission.student.religion || '—'} · {admission.student.nationality || 'Indian'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Aadhaar No.</dt>
                    <dd className="font-mono text-slate-800">{admission.student.aadhaar || '—'}</dd>
                  </div>
                </dl>
              </section>

              <section className="rounded-2xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1E3A5F]">
                  <MapPin className="h-4 w-4 text-[#D4AF37]" />
                  Parent &amp; Residence
                </div>

                {/* Parent / Guardian Passport-Size Photos */}
                {(admission.parent.fatherPhotoUrl || admission.parent.motherPhotoUrl) && (
                  <div className="flex flex-wrap items-start gap-3 pb-2 border-b border-slate-100">
                    {admission.parent.fatherPhotoUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setLightboxPhoto({
                            url: admission.parent.fatherPhotoUrl!,
                            title: admission.parent.fatherName || "Father / Guardian",
                            subtitle: `Father / Guardian of ${admission.student.fullName} · ${admission.id}`,
                            fileName: `${(admission.parent.fatherName || 'father').toLowerCase().replace(/\s+/g, '-')}-passport-photo.jpg`,
                          })
                        }
                        className="group flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-1.5 pr-3 hover:border-[#1E3A5F]/40 transition text-left"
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
                          <p className="text-[11px] font-semibold text-slate-800 truncate max-w-[105px]">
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
                        className="group flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-1.5 pr-3 hover:border-[#1E3A5F]/40 transition text-left"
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
                          <p className="text-[11px] font-semibold text-slate-800 truncate max-w-[105px]">
                            {admission.parent.motherName || 'Uploaded'}
                          </p>
                          <p className="text-[10px] text-slate-500">Click to zoom</p>
                        </div>
                      </button>
                    )}
                  </div>
                )}

                <dl className="space-y-1.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Father</dt>
                    <dd className="font-semibold text-slate-900 text-right">
                      {admission.parent.fatherName || '—'}
                      {admission.parent.fatherOccupation && (
                        <span className="block font-normal text-slate-500">
                          {admission.parent.fatherOccupation}
                        </span>
                      )}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Mother</dt>
                    <dd className="font-medium text-slate-800 text-right">
                      {admission.parent.motherName || '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Phone</dt>
                    <dd className="font-medium text-slate-800">{admission.parent.phone || '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Email</dt>
                    <dd className="font-medium text-slate-800 truncate max-w-[175px]">
                      {admission.parent.email || '—'}
                    </dd>
                  </div>
                  <div className="pt-1 border-t border-slate-100 text-slate-600">
                    {[
                      admission.address.street,
                      admission.address.city,
                      admission.address.district,
                      admission.address.state,
                      admission.address.pin,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </div>
                </dl>
              </section>
            </div>

            {/* Previous School & Payment Info */}
            <section className="rounded-2xl border border-slate-200 p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1E3A5F] mb-2">
                  <School className="h-4 w-4 text-[#D4AF37]" />
                  Previous School
                </div>
                <p className="text-sm font-semibold text-slate-900">
                  {admission.previousSchool.name || 'First-time entrant'}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Board: {admission.previousSchool.board || '—'} · Last Class:{' '}
                  {admission.previousSchool.lastClass || '—'}
                </p>
                {admission.previousSchool.tcNo && (
                  <p className="text-xs text-slate-500 mt-0.5">
                    TC #{admission.previousSchool.tcNo} ({admission.previousSchool.tcDate})
                  </p>
                )}
              </div>
              <div className="md:border-l md:border-slate-100 md:pl-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#1E3A5F] mb-2">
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
                  <p className="mt-1.5 text-[11px] font-medium text-slate-600">
                    State: {admission.submissionState}
                  </p>
                )}
                {admission.payment.reference && (
                  <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                    Ref: {admission.payment.reference}
                  </p>
                )}
              </div>
            </section>

            {/* Additional Dynamic Form Responses (Module 6 Custom Fields) */}
            {admission.customFields && Object.keys(admission.customFields).length > 0 && (
              <section className="rounded-2xl border border-slate-200 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#1E3A5F] mb-2.5">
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
              </section>
            )}

            {/* Uploaded Documents */}
            <section className="rounded-2xl border border-slate-200 p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1E3A5F]">
                  <FileText className="h-4 w-4 text-[#D4AF37]" />
                  Uploaded Documents ({admission.documents.length})
                </div>
              </div>
              {admission.documents.length === 0 ? (
                <p className="text-xs text-slate-500">No documents uploaded with this application.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {admission.documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">{doc.label}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {doc.fileName} · {formatBytes(doc.size)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(doc)}
                          className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-[#1E3A5F] border border-transparent hover:border-slate-200"
                          title="Preview document"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <a
                          href={doc.url || '/assets/cms-admission-students.png'}
                          download={doc.fileName}
                          className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-[#1E3A5F] border border-transparent hover:border-slate-200"
                          title="Download document"
                        >
                          <Download className="h-4 w-4" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {previewDoc && (
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-900/5 p-3">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-xs font-semibold text-slate-800">
                      Preview: {previewDoc.label} ({previewDoc.fileName})
                    </p>
                    <button
                      type="button"
                      onClick={() => setPreviewDoc(null)}
                      className="text-xs text-slate-500 hover:text-slate-900"
                    >
                      Close preview
                    </button>
                  </div>
                  <img
                    src={previewDoc.url || '/assets/cms-admission-students.png'}
                    alt={previewDoc.label}
                    className="max-h-64 w-full rounded-lg object-contain bg-white border border-slate-200"
                  />
                </div>
              )}
            </section>

            {/* Interview Date/Time Scheduler */}
            <section className="rounded-2xl border border-slate-200 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1E3A5F] mb-3">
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
                    value={interview.date}
                    onChange={(e) => setInterview({ ...interview, date: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Time *</label>
                  <input
                    type="time"
                    required
                    value={interview.time}
                    onChange={(e) => setInterview({ ...interview, time: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Venue / Room</label>
                  <input
                    type="text"
                    value={interview.location}
                    onChange={(e) => setInterview({ ...interview, location: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Interviewer</label>
                  <input
                    type="text"
                    value={interview.interviewer}
                    onChange={(e) => setInterview({ ...interview, interviewer: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={savingInterview || !interview.date}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#142845] disabled:opacity-50 transition"
                  >
                    <Calendar className="h-3.5 w-3.5 text-[#D4AF37]" />
                    {savingInterview ? 'Scheduling…' : 'Save Interview Schedule'}
                  </button>
                </div>
              </form>
            </section>

            {/* Next Follow-Up Callback Reminder */}
            <section className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-900">
                  <BellRing className="h-4 w-4 text-amber-600" />
                  Next Follow-Up Callback Reminder
                </div>
                {admission.followUpAt && (
                  <button
                    type="button"
                    onClick={() => {
                      setFollowUpAt('');
                      setFollowUpNote('');
                      onUpdate(admission.id, { followUpAt: '', followUpNote: '' });
                    }}
                    className="text-[11px] font-semibold text-amber-800 hover:underline"
                  >
                    Clear reminder
                  </button>
                )}
              </div>
              <form onSubmit={handleSaveFollowUp} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Callback Date &amp; Time
                  </label>
                  <input
                    type="datetime-local"
                    value={followUpAt}
                    onChange={(e) => setFollowUpAt(e.target.value)}
                    className="w-full rounded-xl border border-amber-200 bg-white px-2.5 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Follow-Up Reason
                  </label>
                  <input
                    type="text"
                    value={followUpNote}
                    onChange={(e) => setFollowUpNote(e.target.value)}
                    placeholder="e.g. Confirm TC & interview"
                    className="w-full rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-3 flex items-end">
                  <button
                    type="submit"
                    disabled={savingFollowUp || !followUpAt}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-45"
                  >
                    <BellRing className="h-3.5 w-3.5" />
                    {savingFollowUp ? 'Saving…' : 'Set Alert'}
                  </button>
                </div>
              </form>
            </section>

            {/* Internal Admin Notes */}
            <section className="rounded-2xl border border-slate-200 p-4">
              <label
                htmlFor="admin-notes-box"
                className="block text-xs font-semibold uppercase tracking-wider text-[#1E3A5F] mb-2"
              >
                Internal Admin Notes
              </label>
              <textarea
                id="admin-notes-box"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Add screening remarks, scholarship eligibility notes, or transport requests…"
                className="w-full rounded-xl border border-slate-200 p-3 text-xs text-slate-800 focus:border-[#1E3A5F] focus:outline-none"
              />
              <div className="mt-2.5 flex justify-end">
                <button
                  type="button"
                  disabled={savingNotes}
                  onClick={handleSaveNotes}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E3A5F] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1E3A5F] hover:bg-[#1E3A5F] hover:text-white transition"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingNotes ? 'Saving…' : 'Save Notes'}
                </button>
              </div>
            </section>

            {/* Activity / Audit Log Timeline */}
            <section className="rounded-2xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1E3A5F]">
                  <History className="h-4 w-4 text-[#D4AF37]" />
                  Activity &amp; Audit Log ({admission.auditLog?.length || 0})
                </div>
                <span className="text-[10px] text-slate-400">Tracked by staff member &amp; timestamp</span>
              </div>

              {!admission.auditLog || admission.auditLog.length === 0 ? (
                <p className="text-xs text-slate-500">No recorded activity yet.</p>
              ) : (
                <ol className="relative border-l-2 border-slate-200 ml-2 space-y-3.5 pl-4">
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
                          className={`rounded-full px-1.5 py-0.2 text-[9.5px] font-bold uppercase ${
                            entry.actorRole === 'super_admin'
                              ? 'bg-[#1E3A5F]/10 text-[#1E3A5F]'
                              : 'bg-teal-50 text-teal-800 border border-teal-200'
                          }`}
                        >
                          {entry.actorRole === 'super_admin' ? 'Super Admin' : 'Admission Admin'}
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
        </motion.div>

        {/* Full-Screen Passport Photo Lightbox (Student / Father / Mother) */}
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
      </div>
    </AnimatePresence>
  );
}
