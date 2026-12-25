import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BadgeCheck,
  Calendar,
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  FileText,
  GraduationCap,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Printer,
  School,
  ShieldCheck,
  User,
  UserCheck,
  Users,
  X,
  ZoomIn,
} from 'lucide-react';
import { admissionsApi } from '../services/api';
import type { Admission, AdmissionDocument } from '../types';
import { useEscapeKey } from '../lib/useEscapeKey';
import { safeUrl } from '../lib/sanitize';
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
} from '../lib/confirmedStatus';
import { PaymentBadge } from '../components/ui/StatusBadge';
import { EmptyState } from '../components/ui/EmptyState';

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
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

function ProfilePageSkeleton() {
  return (
    <div className="space-y-6 max-w-7xl mx-auto animate-pulse">
      <div className="flex items-center justify-between gap-3">
        <div className="h-9 w-56 rounded-xl bg-slate-200" />
        <div className="h-9 w-36 rounded-xl bg-slate-200" />
      </div>
      <div className="rounded-2xl bg-[#0E1C34] p-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
          <div className="w-[96px] h-[122px] rounded-2xl bg-white/15 shrink-0" />
          <div className="flex-1 space-y-2.5 w-full">
            <div className="h-5 w-48 rounded-full bg-white/15" />
            <div className="h-8 w-72 max-w-full rounded-lg bg-white/15" />
            <div className="h-4 w-64 max-w-full rounded bg-white/10" />
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 xl:col-span-8 space-y-6">
          <div className="h-64 rounded-2xl border border-slate-200 bg-white" />
          <div className="h-60 rounded-2xl border border-slate-200 bg-white" />
          <div className="h-52 rounded-2xl border border-slate-200 bg-white" />
        </div>
        <div className="lg:col-span-5 xl:col-span-4 space-y-6">
          <div className="h-64 rounded-2xl border border-slate-200 bg-white" />
          <div className="h-44 rounded-2xl border border-slate-200 bg-white" />
        </div>
      </div>
    </div>
  );
}

function PrintableStudentProfile({ student }: { student: Admission }) {
  const photoUrl = getStudentPhoto(student);
  const approvalDate = getApprovalDate(student);
  const section = getStudentSection(student);
  const ageLabel = calculateAgeLabel(student.student.dob);
  const fullAddress = formatFullAddress(student);
  const docs = student.documents || [];
  const pay = student.payment;
  const totalFee = pay?.amountTotal ?? pay?.amount ?? 0;
  const amountPaid = pay?.amountPaid ?? (pay?.status === 'Paid' ? totalFee : 0);
  const balanceDue = pay?.balanceDue ?? Math.max(0, totalFee - amountPaid);

  return (
    <div className="cms-print-profile-root" aria-hidden="true">
      <div className="mx-auto max-w-[780px] text-slate-900 font-sans text-[12px] leading-relaxed">
        {/* Institutional Letterhead */}
        <header className="flex items-center justify-between gap-4 border-b-[3px] border-[#0F1E36] pb-3.5 mb-5">
          <div className="flex items-center gap-3.5">
            <img
              src="/assets/cms-logo.png"
              alt="Christ Mission School Crest"
              className="h-14 w-14 rounded-xl border border-slate-200 bg-white p-1 object-contain"
            />
            <div>
              <h1 className="font-display text-[22px] font-bold tracking-wide text-[#0F1E36] leading-none">
                CHRIST MISSION SCHOOL
              </h1>
              <p className="text-[11px] text-slate-600 mt-1">
                India Mission Campus, Mirganj, Purnea, Bihar – 854304
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-[#1D4ED8] mt-0.5">
                Confirmed Student Admission Profile
              </p>
            </div>
          </div>
          <div className="text-right">
            <span className="inline-block rounded-full border border-emerald-600 bg-emerald-50 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800">
              Confirmed Enrollment
            </span>
            <p className="mt-1.5 font-mono text-[14px] font-bold text-[#0F1E36]">{student.id}</p>
            <p className="text-[10.5px] text-slate-500">
              Session: {student.sessionYear || '2026–2027'}
            </p>
          </div>
        </header>

        {/* 1. Student Photo & Basic Info */}
        <section className="cms-print-section rounded-xl border border-slate-300 overflow-hidden mb-4">
          <div className="bg-[#0F1E36] px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-white">
            1. Student Photo &amp; Basic Information
          </div>
          <div className="p-4 flex items-start justify-between gap-5">
            <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 flex-1">
              <div className="col-span-2 pb-2 border-b border-slate-200">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Student Full Name
                </p>
                <p className="text-[17px] font-bold text-[#0F1E36] mt-0.5">
                  {student.student.fullName || '—'}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Admission No.
                </p>
                <p className="font-mono font-bold text-slate-900">{student.id}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Class / Section
                </p>
                <p className="font-bold text-slate-900">
                  {student.student.classApplying || '—'}
                  {section ? ` · Section ${section}` : ''}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Date of Birth
                </p>
                <p className="font-semibold text-slate-900">
                  {formatDisplayDate(student.student.dob)}
                  {ageLabel ? ` (${ageLabel})` : ''}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Gender &amp; Blood Group
                </p>
                <p className="font-semibold text-slate-900">
                  {student.student.gender || '—'} · {student.student.bloodGroup || '—'}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Nationality &amp; Religion
                </p>
                <p className="font-semibold text-slate-900">
                  {student.student.nationality || 'Indian'} · {student.student.religion || '—'}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Aadhaar Number
                </p>
                <p className="font-mono font-semibold text-slate-900">
                  {student.student.aadhaar || '—'}
                </p>
              </div>
              {student.previousSchool?.name && student.previousSchool.name !== 'N/A' && (
                <div className="col-span-2 pt-1.5 border-t border-slate-100">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Previous School
                  </p>
                  <p className="font-semibold text-slate-900">
                    {student.previousSchool.name}
                    {student.previousSchool.board ? ` (${student.previousSchool.board})` : ''}
                    {student.previousSchool.lastClass
                      ? ` · Last Class: ${student.previousSchool.lastClass}`
                      : ''}
                    {student.previousSchool.tcNo ? ` · TC #${student.previousSchool.tcNo}` : ''}
                  </p>
                </div>
              )}
            </div>
            <div className="shrink-0">
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt={student.student.fullName}
                  className="w-[104px] h-[134px] object-cover rounded-lg border-2 border-[#0F1E36]"
                />
              ) : (
                <div className="w-[104px] h-[134px] rounded-lg border-2 border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-500">
                  <span className="text-xl font-bold text-[#0F1E36]">
                    {getInitials(student.student.fullName)}
                  </span>
                  <span className="text-[9px] uppercase mt-1">Passport Photo</span>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 2. Parent / Guardian Details */}
        <section className="cms-print-section rounded-xl border border-slate-300 overflow-hidden mb-4">
          <div className="bg-[#0F1E36] px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-white">
            2. Parent / Guardian Details
          </div>
          <div className="p-4 grid grid-cols-2 gap-x-6 gap-y-2.5">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Father / Guardian Name
              </p>
              <p className="font-semibold text-slate-900">{student.parent.fatherName || '—'}</p>
              {(student.parent.fatherOccupation || student.parent.fatherQualification) && (
                <p className="text-[11px] text-slate-600">
                  {[student.parent.fatherOccupation, student.parent.fatherQualification]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Mother&apos;s Name
              </p>
              <p className="font-semibold text-slate-900">{student.parent.motherName || '—'}</p>
              {(student.parent.motherOccupation || student.parent.motherQualification) && (
                <p className="text-[11px] text-slate-600">
                  {[student.parent.motherOccupation, student.parent.motherQualification]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Primary Contact Phone
              </p>
              <p className="font-semibold text-slate-900">{student.parent.phone || '—'}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Alternate Phone
              </p>
              <p className="font-semibold text-slate-900">{student.parent.alternatePhone || '—'}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Email Address
              </p>
              <p className="font-semibold text-slate-900">{student.parent.email || '—'}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Annual Family Income
              </p>
              <p className="font-semibold text-slate-900">{student.parent.annualIncome || '—'}</p>
            </div>
          </div>
        </section>

        {/* 3. Full Address */}
        <section className="cms-print-section rounded-xl border border-slate-300 overflow-hidden mb-4">
          <div className="bg-[#0F1E36] px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-white">
            3. Full Residential Address
          </div>
          <div className="p-4">
            <p className="font-semibold text-slate-900">{fullAddress}</p>
          </div>
        </section>

        {/* 4. Uploaded Documents */}
        <section className="cms-print-section rounded-xl border border-slate-300 overflow-hidden mb-4">
          <div className="bg-[#0F1E36] px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-white">
            4. Submitted Documents ({docs.length})
          </div>
          <div className="p-4">
            {docs.length === 0 ? (
              <p className="text-slate-600">No digital documents attached to this record.</p>
            ) : (
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-slate-100 text-left">
                    <th className="border border-slate-300 px-2.5 py-1.5 font-bold">Document</th>
                    <th className="border border-slate-300 px-2.5 py-1.5 font-bold">File Name</th>
                    <th className="border border-slate-300 px-2.5 py-1.5 font-bold">Verification</th>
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

        {/* 5. Enrollment Metadata */}
        <section className="cms-print-section rounded-xl border border-slate-300 overflow-hidden mb-6">
          <div className="bg-[#0F1E36] px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-white">
            5. Enrollment &amp; Payment Metadata
          </div>
          <div className="p-4 grid grid-cols-2 gap-x-6 gap-y-2.5">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Application Date
              </p>
              <p className="font-semibold text-slate-900">
                {formatDisplayDate(student.submittedAt, true)}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Approved / Confirmed Date
              </p>
              <p className="font-semibold text-emerald-800">
                {formatDisplayDate(approvalDate, true)}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Enrollment Status
              </p>
              <p className="font-bold text-emerald-800">Confirmed ({student.status})</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Payment Status
              </p>
              <p className="font-semibold text-slate-900">
                {pay?.status || '—'}
                {totalFee > 0 ? ` · ₹${totalFee.toLocaleString('en-IN')}` : ''}
                {pay?.method ? ` via ${pay.method}` : ''}
              </p>
            </div>
            {(pay?.reference || pay?.receiptNumber) && (
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Receipt / Transaction Ref.
                </p>
                <p className="font-mono font-semibold text-slate-900">
                  {pay.receiptNumber || pay.reference}
                </p>
              </div>
            )}
            {balanceDue > 0 && (
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Paid / Balance Due
                </p>
                <p className="font-semibold text-slate-900">
                  ₹{amountPaid.toLocaleString('en-IN')} paid · ₹{balanceDue.toLocaleString('en-IN')}{' '}
                  due
                </p>
              </div>
            )}
            {student.notes && (
              <div className="col-span-2 pt-1.5 border-t border-slate-100">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Office Remarks
                </p>
                <p className="text-slate-800 mt-0.5">{student.notes}</p>
              </div>
            )}
          </div>
        </section>

        {/* Signatures & Footer */}
        <footer className="cms-print-section pt-8">
          <div className="grid grid-cols-3 gap-8 text-center text-[11px] text-slate-600">
            <div className="border-t border-slate-400 pt-2">Parent / Guardian Signature</div>
            <div className="border-t border-slate-400 pt-2">Admissions Office Verification</div>
            <div className="border-t border-slate-400 pt-2">Principal Signature &amp; Seal</div>
          </div>
          <p className="mt-5 text-center text-[10px] text-slate-400">
            Generated from Christ Mission School Admin Portal on{' '}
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

export function ConfirmedStudentProfilePage() {
  const { studentId } = useParams<{ studentId: string }>();
  const location = useLocation();
  const navigate = useNavigate();

  const preloaded = (location.state as { student?: Admission } | null)?.student;
  const initialStudent =
    preloaded &&
    studentId &&
    preloaded.id === studentId &&
    isConfirmedOrApprovedStatus(preloaded.status)
      ? preloaded
      : null;

  const [student, setStudent] = useState<Admission | null>(initialStudent);
  const [loading, setLoading] = useState(!initialStudent);
  const [error, setError] = useState('');
  const [previewDoc, setPreviewDoc] = useState<AdmissionDocument | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<{
    url: string;
    title: string;
    subtitle: string;
    fileName: string;
  } | null>(null);

  useEscapeKey(Boolean(lightboxPhoto), () => setLightboxPhoto(null));

  const loadStudent = useCallback(async () => {
    if (!studentId) {
      setStudent(null);
      setLoading(false);
      return;
    }
    setError('');
    try {
      const record = await admissionsApi.getConfirmedById(studentId);
      setStudent(record && isConfirmedOrApprovedStatus(record.status) ? record : null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not load this student profile. Please retry.'
      );
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    setPreviewDoc(null);
    setLightboxPhoto(null);
    if (initialStudent) {
      setStudent(initialStudent);
      setLoading(false);
    } else {
      setLoading(true);
    }
    void loadStudent();
  }, [studentId, initialStudent, loadStudent]);

  // Enable clean @media print mode for this full-page student profile
  useEffect(() => {
    if (!student) return;
    document.body.classList.add('cms-printing-profile');
    return () => {
      document.body.classList.remove('cms-printing-profile');
    };
  }, [student]);

  function handlePrintProfile() {
    document.body.classList.add('cms-printing-profile');
    window.print();
  }

  if (loading) {
    return <ProfilePageSkeleton />;
  }

  if (error && !student) {
    return (
      <div className="space-y-4 max-w-4xl mx-auto">
        <Link
          to="/confirmed-students"
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-[#1E3A5F] hover:text-[#1E3A5F] shadow-2xs transition"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Confirmed Enrollments
        </Link>
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center space-y-3"
        >
          <p className="text-sm font-semibold text-rose-900">{error}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void loadStudent();
            }}
            className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!student) {
    return (
      <div className="space-y-5 max-w-4xl mx-auto">
        <Link
          to="/confirmed-students"
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-[#1E3A5F] hover:text-[#1E3A5F] shadow-2xs transition"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Confirmed Enrollments
        </Link>
        <EmptyState
          icon={<UserCheck className="h-6 w-6" />}
          title="Confirmed student profile not found"
          description="This admission record either does not exist or is not currently in Confirmed / Approved status."
          action={
            <button
              type="button"
              onClick={() => navigate('/confirmed-students')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F1E36] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1E3A5F] transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Return to Confirmed Enrollments
            </button>
          }
        />
      </div>
    );
  }

  const photoUrl = getStudentPhoto(student);
  const approvalDate = getApprovalDate(student);
  const section = getStudentSection(student);
  const ageLabel = calculateAgeLabel(student.student.dob);
  const fullAddress = formatFullAddress(student);

  const primaryContact = buildPhoneLinks(
    student.parent.phone,
    `Hello ${student.parent.fatherName || student.parent.motherName || 'Parent'}, this is Christ Mission School regarding confirmed student ${student.student.fullName} (Admission No: ${student.id}, ${student.student.classApplying}).`
  );
  const altContact = student.parent.alternatePhone
    ? buildPhoneLinks(student.parent.alternatePhone)
    : null;

  const pay = student.payment;
  const totalFee = pay?.amountTotal ?? pay?.amount ?? 0;
  const amountPaid = pay?.amountPaid ?? (pay?.status === 'Paid' ? totalFee : 0);
  const balanceDue = pay?.balanceDue ?? Math.max(0, totalFee - amountPaid);

  return (
    <>
      <div className="space-y-6 max-w-7xl mx-auto">
        {/* Top Navigation Bar: Back Button + Primary Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/confirmed-students"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-[#0F1E36] hover:text-[#0F1E36] shadow-2xs transition shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Confirmed Enrollments
            </Link>
            <span className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              View-Only Protected Record
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {primaryContact.telHref && (
              <a
                href={primaryContact.telHref}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-[#1E3A5F] hover:text-[#1E3A5F] shadow-2xs transition"
              >
                <Phone className="h-3.5 w-3.5" />
                Call Parent
              </a>
            )}
            {primaryContact.whatsappHref && (
              <a
                href={primaryContact.whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 shadow-xs transition"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp
              </a>
            )}
            <button
              type="button"
              onClick={handlePrintProfile}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F1E36] px-4 py-2 text-xs font-bold text-white hover:bg-[#1E3A5F] shadow-xs transition"
            >
              <Printer className="h-3.5 w-3.5 text-emerald-300" />
              Print Profile
            </button>
          </div>
        </div>

        {/* Full-Width Student Identity Hero Card (Obsidian-Navy / Cobalt / Emerald) */}
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0A1426] via-[#122647] to-[#1B3A6B] p-5 sm:p-7 text-white shadow-lg border border-blue-900/40">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-emerald-500/12 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-16 -bottom-24 h-64 w-64 rounded-full bg-blue-500/15 blur-3xl"
          />

          <div className="relative z-10 flex flex-col md:flex-row md:items-center gap-5 sm:gap-6">
            {/* Student Passport Photo */}
            <div className="flex items-center gap-4 md:block shrink-0">
              {photoUrl ? (
                <button
                  type="button"
                  onClick={() =>
                    setLightboxPhoto({
                      url: photoUrl,
                      title: student.student.fullName,
                      subtitle: `Student · ${student.id} · ${student.student.classApplying}`,
                      fileName: `${student.student.fullName.toLowerCase().replace(/\s+/g, '-')}-photo.jpg`,
                    })
                  }
                  title="Click to enlarge student photo"
                  className="group relative w-[94px] h-[120px] sm:w-[104px] sm:h-[132px] rounded-2xl overflow-hidden border-2 border-emerald-400/75 bg-white shadow-xl focus:outline-none focus:ring-2 focus:ring-emerald-400"
                >
                  <img
                    src={photoUrl}
                    alt={`${student.student.fullName} passport photo`}
                    className="h-full w-full object-cover group-hover:scale-105 transition duration-200"
                  />
                  <span className="absolute inset-0 bg-[#0A1426]/50 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                    <ZoomIn className="h-5 w-5 text-white" />
                  </span>
                </button>
              ) : (
                <div className="w-[94px] h-[120px] sm:w-[104px] sm:h-[132px] rounded-2xl border-2 border-white/20 bg-white/10 flex flex-col items-center justify-center">
                  <span className="font-display text-3xl font-bold text-[#F6DF8F]">
                    {getInitials(student.student.fullName)}
                  </span>
                  <span className="text-[10px] uppercase tracking-wider text-white/60 mt-1">
                    No Photo
                  </span>
                </div>
              )}
            </div>

            {/* Identity & Quick Key Facts */}
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-3 py-0.5 text-xs font-bold text-emerald-300">
                  <BadgeCheck className="h-3.5 w-3.5" />
                  Confirmed
                </span>
                <span className="font-mono text-xs font-bold text-blue-200 bg-white/10 border border-white/15 px-3 py-0.5 rounded-full">
                  {student.id}
                </span>
                <span className="text-xs font-medium text-white/85 bg-white/10 px-3 py-0.5 rounded-full">
                  Session {student.sessionYear || '2026–2027'}
                </span>
              </div>

              <h1 className="mt-2.5 font-display text-2xl sm:text-4xl font-bold tracking-wide text-white leading-tight">
                {student.student.fullName}
              </h1>

              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm text-blue-100/90">
                <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                  <GraduationCap className="h-4 w-4 text-emerald-300" />
                  {student.student.classApplying}
                  {section ? ` · Section ${section}` : ''}
                </span>
                <span className="text-white/35">•</span>
                <span>{student.student.gender || '—'}</span>
                {student.student.dob && (
                  <>
                    <span className="text-white/35">•</span>
                    <span>
                      DOB {formatDisplayDate(student.student.dob)}
                      {ageLabel ? ` (${ageLabel})` : ''}
                    </span>
                  </>
                )}
              </div>

              {/* Compact Hero Highlight Tiles */}
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5 max-w-2xl">
                <div className="rounded-xl bg-white/8 border border-white/12 px-3.5 py-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-200/80">
                    Approved Date
                  </p>
                  <p className="mt-0.5 text-xs font-bold text-emerald-300">
                    {formatDisplayDate(approvalDate)}
                  </p>
                </div>
                <div className="rounded-xl bg-white/8 border border-white/12 px-3.5 py-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-200/80">
                    Primary Contact
                  </p>
                  <p className="mt-0.5 text-xs font-bold text-white truncate">
                    {primaryContact.display}
                  </p>
                </div>
                <div className="rounded-xl bg-white/8 border border-white/12 px-3.5 py-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-200/80">
                    Fee Status
                  </p>
                  <p className="mt-0.5 text-xs font-bold text-white truncate">
                    {pay?.status || '—'}
                    {totalFee > 0 ? ` · ₹${totalFee.toLocaleString('en-IN')}` : ''}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Responsive Full-Page 12-Column Content Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Primary Left Column: Student Info, Parent/Guardian, Uploaded Documents */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-6">
            {/* 1. Student Photo & Basic Info */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
              <div className="flex items-center justify-between gap-2 pb-3.5 mb-4 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1E3A5F]/10 text-[#1E3A5F]">
                    <User className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-sm font-bold text-[#0F1E36]">
                      Student Basic Information
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Identity, grade placement, and previous academic background
                    </p>
                  </div>
                </div>
                {photoUrl && (
                  <a
                    href={photoUrl}
                    download={`${student.student.fullName.toLowerCase().replace(/\s+/g, '-')}-passport-photo.jpg`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-white hover:border-[#1E3A5F] hover:text-[#1E3A5F] transition"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Photo
                  </a>
                )}
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4 text-xs">
                <div>
                  <dt className="text-[11px] font-medium text-slate-500">Full Name</dt>
                  <dd className="mt-1 font-semibold text-slate-900 text-sm">
                    {student.student.fullName || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium text-slate-500">Admission Number</dt>
                  <dd className="mt-1 font-mono font-bold text-[#1E3A5F] text-sm">{student.id}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium text-slate-500">Class / Section</dt>
                  <dd className="mt-1 font-semibold text-slate-900 flex items-center gap-1.5 flex-wrap">
                    <span>{student.student.classApplying || '—'}</span>
                    {section && (
                      <span className="rounded-md bg-blue-50 border border-blue-200 px-1.5 py-0.5 text-[10px] font-bold text-blue-800">
                        Section {section}
                      </span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium text-slate-500">Date of Birth</dt>
                  <dd className="mt-1 font-semibold text-slate-900">
                    {formatDisplayDate(student.student.dob)}
                    {ageLabel && (
                      <span className="ml-1.5 text-slate-500 font-normal">({ageLabel})</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium text-slate-500">Gender</dt>
                  <dd className="mt-1 font-semibold text-slate-900">
                    {student.student.gender || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium text-slate-500">Blood Group</dt>
                  <dd className="mt-1 font-semibold text-slate-900">
                    {student.student.bloodGroup || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium text-slate-500">Nationality</dt>
                  <dd className="mt-1 font-medium text-slate-800">
                    {student.student.nationality || 'Indian'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium text-slate-500">Religion</dt>
                  <dd className="mt-1 font-medium text-slate-800">
                    {student.student.religion || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium text-slate-500">Aadhaar Number</dt>
                  <dd className="mt-1 font-mono font-medium text-slate-800">
                    {student.student.aadhaar || '—'}
                  </dd>
                </div>
              </dl>

              {student.previousSchool?.name && student.previousSchool.name !== 'N/A' && (
                <div className="mt-5 pt-4 border-t border-slate-100 rounded-xl bg-slate-50/80 p-3.5 flex items-start gap-3 text-xs">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white border border-slate-200 text-[#1E3A5F]">
                    <School className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="font-semibold text-slate-900">
                      Previous School: {student.previousSchool.name}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Board: {student.previousSchool.board || '—'} · Last Class:{' '}
                      {student.previousSchool.lastClass || '—'}
                      {student.previousSchool.tcNo
                        ? ` · TC #${student.previousSchool.tcNo}${student.previousSchool.tcDate ? ` (${student.previousSchool.tcDate})` : ''}`
                        : ''}
                    </p>
                  </div>
                </div>
              )}
            </section>

            {/* 2. Parent / Guardian Details */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 mb-4 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                    <Users className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-sm font-bold text-[#0F1E36]">
                      Parent / Guardian Details
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Direct phone, WhatsApp, and family contact details
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {primaryContact.telHref && (
                    <a
                      href={primaryContact.telHref}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E3A5F]/20 bg-[#1E3A5F]/5 px-3 py-1.5 text-xs font-semibold text-[#1E3A5F] hover:bg-[#1E3A5F] hover:text-white transition"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      Call
                    </a>
                  )}
                  {primaryContact.whatsappHref && (
                    <a
                      href={primaryContact.whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 shadow-2xs transition"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      WhatsApp
                    </a>
                  )}
                </div>
              </div>

              {(student.parent.fatherPhotoUrl || student.parent.motherPhotoUrl) && (
                <div className="flex flex-wrap gap-3 mb-4 pb-4 border-b border-slate-100">
                  {student.parent.fatherPhotoUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxPhoto({
                          url: student.parent.fatherPhotoUrl!,
                          title: student.parent.fatherName || 'Father / Guardian',
                          subtitle: `Father / Guardian of ${student.student.fullName} · ${student.id}`,
                          fileName: `${(student.parent.fatherName || 'father').toLowerCase().replace(/\s+/g, '-')}-photo.jpg`,
                        })
                      }
                      className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2 pr-3.5 hover:border-[#1E3A5F]/40 transition text-left"
                    >
                      <img
                        src={student.parent.fatherPhotoUrl}
                        alt="Father passport photo"
                        className="w-[46px] h-[58px] rounded-lg object-cover border border-[#D4AF37]/60 bg-white shrink-0"
                      />
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#1E3A5F]">
                          Father / Guardian
                        </p>
                        <p className="text-xs font-semibold text-slate-900">
                          {student.parent.fatherName || 'Uploaded'}
                        </p>
                        <p className="text-[10px] text-slate-500">Click to zoom</p>
                      </div>
                    </button>
                  )}
                  {student.parent.motherPhotoUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxPhoto({
                          url: student.parent.motherPhotoUrl!,
                          title: student.parent.motherName || 'Mother',
                          subtitle: `Mother of ${student.student.fullName} · ${student.id}`,
                          fileName: `${(student.parent.motherName || 'mother').toLowerCase().replace(/\s+/g, '-')}-photo.jpg`,
                        })
                      }
                      className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2 pr-3.5 hover:border-[#1E3A5F]/40 transition text-left"
                    >
                      <img
                        src={student.parent.motherPhotoUrl}
                        alt="Mother passport photo"
                        className="w-[46px] h-[58px] rounded-lg object-cover border border-[#D4AF37]/60 bg-white shrink-0"
                      />
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#1E3A5F]">
                          Mother
                        </p>
                        <p className="text-xs font-semibold text-slate-900">
                          {student.parent.motherName || 'Uploaded'}
                        </p>
                        <p className="text-[10px] text-slate-500">Click to zoom</p>
                      </div>
                    </button>
                  )}
                </div>
              )}

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-xs">
                <div>
                  <dt className="text-[11px] font-medium text-slate-500">Father / Guardian</dt>
                  <dd className="mt-1 font-semibold text-slate-900 text-sm">
                    {student.parent.fatherName || '—'}
                  </dd>
                  {(student.parent.fatherOccupation || student.parent.fatherQualification) && (
                    <dd className="text-[11px] text-slate-500 mt-0.5">
                      {[student.parent.fatherOccupation, student.parent.fatherQualification]
                        .filter(Boolean)
                        .join(' · ')}
                    </dd>
                  )}
                </div>
                <div>
                  <dt className="text-[11px] font-medium text-slate-500">Mother</dt>
                  <dd className="mt-1 font-semibold text-slate-900 text-sm">
                    {student.parent.motherName || '—'}
                  </dd>
                  {(student.parent.motherOccupation || student.parent.motherQualification) && (
                    <dd className="text-[11px] text-slate-500 mt-0.5">
                      {[student.parent.motherOccupation, student.parent.motherQualification]
                        .filter(Boolean)
                        .join(' · ')}
                    </dd>
                  )}
                </div>
                <div>
                  <dt className="text-[11px] font-medium text-slate-500">Primary Phone</dt>
                  <dd className="mt-1 font-semibold text-slate-900">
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
                  <dd className="mt-1 font-semibold text-slate-900">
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
                  <dd className="mt-1 font-medium text-slate-800 truncate">
                    {student.parent.email ? (
                      <a
                        href={`mailto:${student.parent.email}`}
                        className="inline-flex items-center gap-1.5 text-[#1D4ED8] hover:underline"
                      >
                        <Mail className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{student.parent.email}</span>
                      </a>
                    ) : (
                      '—'
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium text-slate-500">Annual Family Income</dt>
                  <dd className="mt-1 font-medium text-slate-800">
                    {student.parent.annualIncome || '—'}
                  </dd>
                </div>
              </dl>
            </section>

            {/* 3. Uploaded Documents */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 mb-4 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                    <FileText className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-sm font-bold text-[#0F1E36]">
                      Uploaded Documents ({student.documents?.length || 0})
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Birth Certificate, TC, Aadhaar, report cards, and identity attachments
                    </p>
                  </div>
                </div>
                {student.previousSchool?.tcNo && (
                  <span className="rounded-full bg-slate-100 border border-slate-200 px-3 py-1 text-[11px] font-semibold text-slate-700">
                    TC #{student.previousSchool.tcNo}
                  </span>
                )}
              </div>

              {!student.documents || student.documents.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">
                  No uploaded documents are attached to this student record.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {student.documents.map((doc) => {
                    const docUrl = doc.url || '';
                    const verStatus = doc.verification?.status;
                    const isPreviewing = previewDoc?.id === doc.id;
                    return (
                      <div
                        key={doc.id}
                        className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 transition ${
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
                            {verStatus === 'Verified' && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-700">
                                <CheckCircle2 className="h-2.5 w-2.5" /> Verified
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            {doc.fileName}
                            {doc.size ? ` · ${formatBytes(doc.size)}` : ''}
                          </p>
                        </div>

                        {docUrl ? (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setPreviewDoc(isPreviewing ? null : doc)}
                              className={`rounded-lg p-1.5 border transition ${
                                isPreviewing
                                  ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                                  : 'text-slate-600 hover:bg-white hover:text-[#1E3A5F] border-transparent hover:border-slate-200'
                              }`}
                              title={isPreviewing ? 'Close preview' : `Preview ${doc.label}`}
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <a
                              href={safeUrl(docUrl) || '#'}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-[#1D4ED8] border border-transparent hover:border-slate-200 transition"
                              title={`Open ${doc.label} in new tab`}
                            >
                              <ExternalLink className="h-4 w-4" />
                            </a>
                            <a
                              href={safeUrl(docUrl) || '#'}
                              download={doc.fileName}
                              className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-emerald-700 border border-transparent hover:border-slate-200 transition"
                              title={`Download ${doc.label}`}
                            >
                              <Download className="h-4 w-4" />
                            </a>
                          </div>
                        ) : (
                          <span className="text-[10px] font-medium text-slate-400 shrink-0">
                            {doc.physicalCopy ? 'Physical Copy' : 'No File'}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Inline Document Preview */}
              {previewDoc && safeUrl(previewDoc.url) && (
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-900/5 p-3.5">
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      Preview: {previewDoc.label}{' '}
                      <span className="font-normal text-slate-500">({previewDoc.fileName})</span>
                    </p>
                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={safeUrl(previewDoc.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D4ED8] hover:underline"
                      >
                        Open Full <ExternalLink className="h-3 w-3" />
                      </a>
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(null)}
                        className="rounded-lg p-1 text-slate-500 hover:bg-white hover:text-slate-900"
                        aria-label="Close document preview"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {isPdfDocument(previewDoc) ? (
                    <iframe
                      src={safeUrl(previewDoc.url)}
                      title={previewDoc.label}
                      sandbox="allow-same-origin"
                      className="h-80 w-full rounded-lg border border-slate-200 bg-white"
                    />
                  ) : (
                    <img
                      src={safeUrl(previewDoc.url)}
                      alt={previewDoc.label}
                      className="max-h-80 w-full rounded-lg object-contain bg-white border border-slate-200"
                    />
                  )}
                </div>
              )}
            </section>
          </div>

          {/* Secondary Right Column: Enrollment Metadata, Full Address, Quick Actions */}
          <div className="lg:col-span-5 xl:col-span-4 space-y-6">
            {/* 4. Enrollment Metadata */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
              <div className="flex items-center gap-2.5 pb-3.5 mb-4 border-b border-slate-100">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#D4AF37]/15 text-[#997A18]">
                  <Calendar className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-[#0F1E36]">Enrollment Metadata</h2>
                  <p className="text-[11px] text-slate-500">Timeline, status, and payment summary</p>
                </div>
              </div>

              <dl className="space-y-3.5 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-slate-500 font-medium">Enrollment Status</dt>
                  <dd>
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                      <BadgeCheck className="h-3.5 w-3.5 text-emerald-600" />
                      Confirmed
                    </span>
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-slate-500 font-medium">Application Date</dt>
                  <dd className="font-semibold text-slate-900 text-right">
                    {formatDisplayDate(student.submittedAt, true)}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-slate-500 font-medium">Approved Date</dt>
                  <dd className="font-semibold text-emerald-700 text-right">
                    {formatDisplayDate(approvalDate, true)}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-slate-500 font-medium">Academic Year</dt>
                  <dd className="font-semibold text-slate-900">
                    {student.sessionYear || '2026–2027'}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-slate-500 font-medium">Admission Channel</dt>
                  <dd className="font-medium text-slate-800 text-right">
                    {student.entrySource === 'admin_panel'
                      ? `Office Entry${student.enteredByName ? ` (${student.enteredByName})` : ''}`
                      : student.enquiryType || 'Online Application'}
                  </dd>
                </div>

                {pay && (
                  <div className="pt-3.5 border-t border-slate-100 space-y-2">
                    <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <CreditCard className="h-3.5 w-3.5 text-slate-400" />
                      Payment Status
                    </dt>
                    <dd className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <PaymentBadge payment={pay} />
                        {pay.method && (
                          <span className="text-xs text-slate-600">
                            via <strong className="text-slate-800">{pay.method}</strong>
                          </span>
                        )}
                      </div>
                      {(pay.receiptNumber || pay.reference) && (
                        <p className="font-mono text-[11px] rounded-lg bg-slate-100 px-2.5 py-1 text-slate-700">
                          Ref: {pay.receiptNumber || pay.reference}
                        </p>
                      )}
                      {balanceDue > 0 && (
                        <p className="text-[11px] font-semibold text-rose-700">
                          Paid ₹{amountPaid.toLocaleString('en-IN')} · Balance Due ₹
                          {balanceDue.toLocaleString('en-IN')}
                        </p>
                      )}
                      {pay.paidAt && (
                        <p className="text-[11px] text-slate-500">
                          Paid on {formatDisplayDate(pay.paidAt, true)}
                        </p>
                      )}
                    </dd>
                  </div>
                )}

                {student.notes && (
                  <div className="pt-3.5 border-t border-slate-100">
                    <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                      Office Notes
                    </dt>
                    <dd className="rounded-xl bg-slate-50 border border-slate-100 px-3.5 py-2.5 text-xs text-slate-700 leading-relaxed">
                      {student.notes}
                    </dd>
                  </div>
                )}
              </dl>
            </section>

            {/* 5. Full Residential Address */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
              <div className="flex items-center gap-2.5 pb-3.5 mb-3.5 border-b border-slate-100">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
                  <MapPin className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-[#0F1E36]">Full Address</h2>
                  <p className="text-[11px] text-slate-500">Registered student residence</p>
                </div>
              </div>

              <p className="text-xs sm:text-sm font-medium text-slate-800 leading-relaxed">
                {fullAddress}
              </p>

              <div className="mt-3.5 grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    City
                  </p>
                  <p className="mt-0.5 font-semibold text-slate-800">
                    {student.address?.city || '—'}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    District
                  </p>
                  <p className="mt-0.5 font-semibold text-slate-800">
                    {student.address?.district || '—'}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    State
                  </p>
                  <p className="mt-0.5 font-semibold text-slate-800">
                    {student.address?.state || '—'}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    PIN Code
                  </p>
                  <p className="mt-0.5 font-mono font-semibold text-slate-800">
                    {student.address?.pin || '—'}
                  </p>
                </div>
              </div>
            </section>

            {/* Compact Quick Print & Return Card */}
            <section className="rounded-2xl border border-[#0F1E36]/15 bg-[#0F1E36]/[0.03] p-5 space-y-3">
              <p className="text-xs font-bold text-[#0F1E36]">Official Student Dossier</p>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Print or save a clean A4 admission summary including school letterhead, photo,
                guardian details, documents, and signature blocks.
              </p>
              <button
                type="button"
                onClick={handlePrintProfile}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F1E36] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#1E3A5F] shadow-xs transition"
              >
                <Printer className="h-4 w-4 text-emerald-300" />
                Print Profile (A4 / PDF)
              </button>
            </section>
          </div>
        </div>
      </div>

      {/* Photo Lightbox (Strictly for enlarging passport photos on click) */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-xs"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-md w-full rounded-2xl bg-white shadow-2xl overflow-hidden border border-slate-200"
          >
            <div className="flex items-center justify-between px-4 py-3 bg-[#0F1E36] text-white">
              <div className="min-w-0">
                <p className="text-xs font-bold truncate">{lightboxPhoto.title}</p>
                <p className="text-[10px] text-emerald-300 font-mono truncate">
                  {lightboxPhoto.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                className="rounded-lg p-1 text-white/80 hover:bg-white/10"
                aria-label="Close photo preview"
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
              <span className="text-[11px] text-slate-500">Passport Photo</span>
              <a
                href={lightboxPhoto.url}
                download={lightboxPhoto.fileName}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F1E36] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E3A5F]"
              >
                <Download className="h-3.5 w-3.5 text-emerald-300" /> Download Photo
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Clean @media print A4 Profile Portal */}
      {typeof document !== 'undefined'
        ? createPortal(<PrintableStudentProfile student={student} />, document.body)
        : null}
    </>
  );
}
