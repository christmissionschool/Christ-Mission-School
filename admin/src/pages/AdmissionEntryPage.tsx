import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Eraser,
  FileCheck2,
  Info,
  Link2,
  Loader2,
  Lock,
  Search,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import type { Admission, AdmissionEntryPayload, AdmissionFormField, AdmissionFormSession } from '../types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { admissionEntryApi, admissionsApi } from '../services/api';
import { evaluateCondition } from '../components/form-editor/LiveFormPreview';
import { PassportPhotoUploader } from '../components/form-editor/PassportPhotoUploader';
import {
  EntryPaymentPanel,
  computeTotals,
  emptyPaymentState,
  localDateTime,
  type EntryPaymentState,
} from '../components/admission-entry/EntryPaymentPanel';
import { EntrySuccessModal } from '../components/admission-entry/EntrySuccessModal';
import { TableSkeleton } from '../components/ui/Skeletons';

/** Field keys the public form maps onto the main record; everything else is kept as a custom field. */
const CORE_KEYS = new Set([
  'class_applying', 'student_name', 'dob', 'gender', 'nationality', 'religion', 'blood_group', 'aadhaar',
  'father_name', 'father_occupation', 'mother_name', 'parent_phone', 'parent_email', 'residential_address',
  'pin_code', 'previous_school_name', 'previous_board', 'tc_number',
]);

interface DocFile {
  fileName: string;
  dataUrl: string;
}

interface Draft {
  sessionId: string;
  values: Record<string, string>;
  docsVerified: string[];
  pay: EntryPaymentState;
  fromEnquiry: { id: string; name: string } | null;
  notes: string;
  savedAt: string;
}

const inputCls =
  'w-full rounded-lg border bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/15';
const digits = (s: string) => String(s || '').replace(/\D/g, '');
const normalizeIndianPhoneDigits = (s: string) => {
  const d = digits(s);
  if (d.length === 12 && d.startsWith('91')) return d.slice(2);
  if (d.length === 11 && d.startsWith('0')) return d.slice(1);
  return d;
};

function fieldValueError(field: AdmissionFormField, raw: string): string {
  const v = String(raw || '').trim();
  if (!v) return field.required ? `${field.label} is required.` : '';
  const rules = field.validation || {};
  if (rules.minLength && v.length < rules.minLength) return `${field.label} must be at least ${rules.minLength} characters.`;
  if (rules.maxLength && v.length > rules.maxLength) return `${field.label} must be at most ${rules.maxLength} characters.`;
  if (rules.pattern) {
    try {
      if (!new RegExp(rules.pattern).test(v)) return rules.patternMessage || `${field.label} is not in the right format.`;
    } catch {
      // a broken pattern in the form settings must not block the office
    }
  }
  if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return 'Enter a valid email address.';
  if (field.type === 'phone' && normalizeIndianPhoneDigits(v).length !== 10) return 'Enter a valid 10-digit mobile number.';
  return '';
}

export function AdmissionEntryPage() {
  const { user, can } = useAuth();
  const { notify } = useToast();
  const draftKey = `cms_admission_entry_draft:${user?.id || 'anon'}`;

  const [session, setSession] = useState<AdmissionFormSession | null>(null);
  const [windowStatus, setWindowStatus] = useState('open');
  const [loadError, setLoadError] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});
  const [photos, setPhotos] = useState({ student: '', father: '', mother: '' });
  const [docsVerified, setDocsVerified] = useState<string[]>([]);
  const [docFiles, setDocFiles] = useState<Record<string, DocFile>>({});
  const [pay, setPay] = useState<EntryPaymentState>(emptyPaymentState);
  const [autoReceipt, setAutoReceipt] = useState('');
  const [fromEnquiry, setFromEnquiry] = useState<{ id: string; name: string } | null>(null);
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [saved, setSaved] = useState<Admission | null>(null);
  const [lookup, setLookup] = useState('');
  const [lookupResults, setLookupResults] = useState<Admission[] | null>(null);
  const [searching, setSearching] = useState(false);
  const draftReady = useRef(false);

  const enabledGrades = useMemo(() => (session ? session.grades.filter((g) => g.enabled) : []), [session]);
  const grade = enabledGrades.find((g) => g.name === values.class_applying) || null;
  const feeBase = grade ? Number(grade.fee || 0) : Number(session?.submission.defaultFeeAmount || 0);
  const totals = computeTotals(feeBase, pay);
  const visibleDocs = useMemo(() => (session ? session.documents.filter((d) => d.status !== 'hidden') : []), [session]);

  const canEditAdmissions = can('admissions.edit');
  const refreshReceipt = useCallback(() => {
    if (!canEditAdmissions) return;
    admissionEntryApi
      .nextReceipt()
      .then(setAutoReceipt)
      .catch(() => setAutoReceipt(''));
  }, [canEditAdmissions]);

  const blankValues = useCallback(
    (s: AdmissionFormSession) => ({ class_applying: s.grades.find((g) => g.enabled)?.name || '' }),
    []
  );

  // Load the live admission form (the same one parents see) and any saved draft
  useEffect(() => {
    let alive = true;
    admissionEntryApi
      .activeForm()
      .then(({ session: s, effectiveWindowStatus }) => {
        if (!alive) return;
        setSession(s);
        setWindowStatus(effectiveWindowStatus);
        let restored = false;
        try {
          const raw = localStorage.getItem(draftKey);
          if (raw) {
            const d = JSON.parse(raw) as Draft;
            if (d.sessionId === s.id) {
              setValues(d.values || blankValues(s));
              setDocsVerified(d.docsVerified || []);
              setPay({ ...emptyPaymentState(), ...d.pay, proofDataUrl: '', proofFileName: '', cashConfirmed: false });
              setFromEnquiry(d.fromEnquiry || null);
              setNotes(d.notes || '');
              restored = true;
              notify('Draft restored', `Unsaved entry from ${new Date(d.savedAt).toLocaleTimeString('en-IN')} was brought back. Re-attach any photos or files.`, 'info');
            }
          }
        } catch {
          // a damaged draft is simply ignored
        }
        if (!restored) setValues(blankValues(s));
        draftReady.current = true;
      })
      .catch((err) => alive && setLoadError(err instanceof Error ? err.message : 'Could not load the admission form.'));
    refreshReceipt();
    return () => {
      alive = false;
    };
  }, [draftKey, blankValues, notify, refreshReceipt]);

  // Keep a draft in this browser so a walk-in entry survives a refresh or a closed tab
  useEffect(() => {
    if (!draftReady.current || !session || saved) return;
    const timer = window.setTimeout(() => {
      const hasContent = Object.entries(values).some(([k, v]) => k !== 'class_applying' && String(v).trim()) || docsVerified.length > 0;
      if (!hasContent) return;
      const draft: Draft = {
        sessionId: session.id,
        values,
        docsVerified,
        pay: { ...pay, proofDataUrl: '', proofFileName: '' },
        fromEnquiry,
        notes,
        savedAt: new Date().toISOString(),
      };
      try {
        localStorage.setItem(draftKey, JSON.stringify(draft));
      } catch {
        // storage full: the entry still works, it just is not kept
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [values, docsVerified, pay, fromEnquiry, notes, session, saved, draftKey]);

  function setValue(key: string, v: string) {
    setValues((prev) => ({ ...prev, [key]: v }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: '' }));
  }

  function resetForm() {
    if (!session) return;
    setValues(blankValues(session));
    setPhotos({ student: '', father: '', mother: '' });
    setDocsVerified([]);
    setDocFiles({});
    setPay(emptyPaymentState());
    setFromEnquiry(null);
    setNotes('');
    setErrors({});
    setFormError('');
    setLookup('');
    setLookupResults(null);
    localStorage.removeItem(draftKey);
    refreshReceipt();
  }

  function handleClear() {
    if (window.confirm('Clear the whole form? Anything not saved will be lost.')) {
      resetForm();
      notify('Form cleared', 'Ready for a new admission entry.', 'info');
    }
  }

  async function handleLookup(e?: React.FormEvent) {
    e?.preventDefault();
    const q = digits(lookup).slice(-10);
    if (q.length !== 10) {
      notify('Enter a mobile number', 'Type the 10-digit mobile number used for the enquiry.', 'warning');
      return;
    }
    setSearching(true);
    try {
      const all = await admissionsApi.list();
      setLookupResults(
        all.filter((a) => [a.parent?.phone, a.parent?.alternatePhone, a.student?.mobile].some((p) => digits(p || '').slice(-10) === q))
      );
    } catch (err) {
      notify('Search failed', err instanceof Error ? err.message : 'Could not search enquiries.', 'error');
    } finally {
      setSearching(false);
    }
  }

  function fillFrom(a: Admission) {
    if (!session) return;
    if (a.entrySource === 'admin_panel' || ['Paid', 'Partially Paid'].includes(a.payment?.status)) {
      notify('Already admitted', `${a.id} already has an admission entry. Open it in Admission Monitoring instead.`, 'warning');
      return;
    }
    const v: Record<string, string> = {
      ...(a.customFields || {}),
      class_applying: enabledGrades.some((g) => g.name === a.student.classApplying) ? a.student.classApplying : values.class_applying,
      student_name: a.student.fullName || '',
      dob: a.student.dob || '',
      gender: a.student.gender || '',
      nationality: a.student.nationality || '',
      religion: a.student.religion || '',
      blood_group: a.student.bloodGroup || '',
      aadhaar: a.student.aadhaar || '',
      father_name: a.parent.fatherName || '',
      father_occupation: a.parent.fatherOccupation || '',
      mother_name: a.parent.motherName || '',
      parent_phone: a.parent.phone || '',
      parent_email: a.parent.email || '',
      residential_address: a.address?.street || '',
      pin_code: a.address?.pin || '',
      previous_school_name: a.previousSchool?.name && a.previousSchool.name !== 'N/A' ? a.previousSchool.name : '',
      previous_board: a.previousSchool?.board || '',
      tc_number: a.previousSchool?.tcNo || '',
    };
    setValues(v);
    setFromEnquiry({ id: a.id, name: a.student.fullName });
    setLookupResults(null);
    setErrors({});
    notify('Enquiry loaded', `Details from ${a.id} filled in. Saving completes this enquiry instead of creating a duplicate.`, 'success');
  }

  function takeDocFile(key: string, maxMb: number, file?: File | null) {
    if (!file) return;
    if (!/^(image\/(png|jpe?g|webp)|application\/pdf)$/.test(file.type)) {
      setErrors((p) => ({ ...p, [`doc:${key}`]: 'Only PDF, JPG, PNG or WEBP files.' }));
      return;
    }
    const limit = Math.min(maxMb || 5, 5);
    if (file.size > limit * 1024 * 1024) {
      setErrors((p) => ({ ...p, [`doc:${key}`]: `File must be under ${limit} MB.` }));
      return;
    }
    const fr = new FileReader();
    fr.onload = () => {
      setDocFiles((p) => ({ ...p, [key]: { fileName: file.name, dataUrl: String(fr.result) } }));
      setErrors((p) => ({ ...p, [`doc:${key}`]: '' }));
    };
    fr.onerror = () => {
      setErrors((p) => ({ ...p, [`doc:${key}`]: 'Could not read the selected file. Please try again.' }));
    };
    fr.readAsDataURL(file);
  }

  function validate(): Record<string, string> {
    const e: Record<string, string> = {};
    if (!session) return e;
    if (!values.class_applying) e.class_applying = 'Choose the class / grade.';
    session.sections.forEach((sec) =>
      sec.fields
        .filter((f) => f.type !== 'file' && evaluateCondition(f, values))
        .forEach((f) => {
          const msg = fieldValueError(f, values[f.key]);
          if (msg) e[f.key] = msg;
        })
    );
    if (!String(values.student_name || '').trim()) e.student_name = e.student_name || "Student's full name is required.";
    if (normalizeIndianPhoneDigits(values.parent_phone || '').length !== 10) e.parent_phone = e.parent_phone || 'Enter a valid 10-digit parent mobile number.';
    if (grade && values.dob && ((grade.minDob && values.dob < grade.minDob) || (grade.maxDob && values.dob > grade.maxDob))) {
      e.dob = `Date of birth must be between ${grade.minDob || 'any'} and ${grade.maxDob || 'any'} for ${grade.name}.`;
    }
    // Payment
    if (!pay.overrideEnabled && (Number(pay.discount) < 0 || Number(pay.discount) > feeBase)) e.discount = `Discount must be between ₹0 and ₹${feeBase}.`;
    if (pay.overrideEnabled && (pay.feeOverride === '' || Number(pay.feeOverride) < 0 || Number(pay.feeOverride) > 100000)) e.discount = 'Enter a total fee between ₹0 and ₹1,00,000.';
    if (totals.adjusted && !pay.adjustmentReason.trim()) e.adjustmentReason = 'Give a reason for the fee change.';
    const now = localDateTime();
    if (pay.channel === 'Cash') {
      const amt = Number(pay.amountReceived || 0);
      if (Number.isNaN(amt) || amt < 0 || amt > totals.total) e.amountReceived = `Enter an amount between ₹0 and ₹${totals.total}.`;
      if (pay.collectedAt && pay.collectedAt > now) e.collectedAt = 'Collection time cannot be in the future.';
      if (pay.manualReceipt && !/^[A-Za-z0-9/-]{3,30}$/.test(pay.receiptNumber.trim())) e.receiptNumber = 'Use 3–30 letters, numbers, "-" or "/".';
      if (!pay.cashConfirmed) e.cashConfirmed = 'Confirm the cash was received.';
    } else {
      if (pay.onlineStatus !== 'Generate Payment Link' && !/^[A-Za-z0-9_-]{6,40}$/.test(pay.transactionRef)) e.transactionRef = 'Enter the Transaction / UTR reference (6–40 letters or numbers).';
      if (pay.onlineStatus === 'Verified & Paid' && pay.amountReceived !== '' && (Number(pay.amountReceived) <= 0 || Number(pay.amountReceived) > totals.total)) {
        e.amountReceived = `Enter an amount between ₹1 and ₹${totals.total}.`;
      }
      if (pay.onlineStatus !== 'Generate Payment Link' && pay.paymentDate && pay.paymentDate > now.slice(0, 10)) e.paymentDate = 'Payment date cannot be in the future.';
    }
    return e;
  }

  async function handleSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    if (!session || submitting) return;
    setFormError('');
    const e = validate();
    setErrors(e);
    const firstKey = Object.keys(e).find((k) => e[k]);
    if (firstKey) {
      setFormError(`Please fix ${Object.values(e).filter(Boolean).length} highlighted item(s) before saving.`);
      document.getElementById(`f-${firstKey}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const custom: Record<string, string> = {};
    Object.entries(values).forEach(([k, v]) => {
      if (!CORE_KEYS.has(k) && String(v).trim()) custom[k] = String(v);
    });
    const payload: AdmissionEntryPayload = {
      fromEnquiryId: fromEnquiry?.id,
      sessionYear: session.academicYear,
      schemaVersion: session.version,
      customFields: custom,
      student: {
        fullName: values.student_name || '',
        dob: values.dob || '',
        gender: values.gender || '',
        classApplying: values.class_applying || '',
        nationality: values.nationality || 'Indian',
        religion: values.religion || '',
        bloodGroup: values.blood_group || '',
        aadhaar: values.aadhaar || '',
        photoUrl: photos.student,
      },
      parent: {
        fatherName: values.father_name || '',
        fatherOccupation: values.father_occupation || '',
        motherName: values.mother_name || '',
        phone: values.parent_phone || '',
        email: values.parent_email || '',
        fatherPhotoUrl: photos.father,
        motherPhotoUrl: photos.mother,
      },
      address: { street: values.residential_address || '', city: 'Purnea', district: 'Purnea', state: 'Bihar', pin: values.pin_code || '' },
      previousSchool: {
        name: values.previous_school_name || 'First-time School Entrant',
        board: values.previous_board || '',
        lastClass: '',
        tcNo: values.tc_number || '',
        tcDate: '',
      },
      notes: notes.trim(),
      documentsVerified: docsVerified,
      documents: Object.entries(docFiles).map(([key, f]) => ({ key, fileName: f.fileName, dataUrl: f.dataUrl })),
      payment: {
        method: pay.channel,
        discount: pay.overrideEnabled ? 0 : Number(pay.discount || 0),
        feeOverride: pay.overrideEnabled ? Number(pay.feeOverride) : null,
        adjustmentReason: pay.adjustmentReason.trim(),
        amountReceived: pay.amountReceived === '' ? (pay.channel === 'Cash' ? 0 : '') : Number(pay.amountReceived),
        receiptNumber: pay.manualReceipt ? pay.receiptNumber.trim() : '',
        collectedAt: pay.channel === 'Cash' ? pay.collectedAt : undefined,
        cashConfirmed: pay.channel === 'Cash' ? pay.cashConfirmed : undefined,
        mode: pay.channel === 'Online' ? pay.mode : undefined,
        onlineStatus: pay.channel === 'Online' ? pay.onlineStatus : undefined,
        transactionRef: pay.channel === 'Online' ? pay.transactionRef : undefined,
        paymentDate: pay.channel === 'Online' ? pay.paymentDate : undefined,
        proofDataUrl: pay.channel === 'Online' && pay.proofDataUrl ? pay.proofDataUrl : undefined,
        proofFileName: pay.channel === 'Online' ? pay.proofFileName : undefined,
      },
    };
    setSubmitting(true);
    try {
      const rec = await admissionEntryApi.submit(payload);
      localStorage.removeItem(draftKey);
      window.dispatchEvent(new CustomEvent('cms:admissions-updated'));
      setSaved(rec);
      notify('Admission saved', `${rec.id} · ${rec.student.fullName}`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not save the admission.';
      setFormError(msg);
      notify('Save failed', msg, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  if (!can('admissions.edit')) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <Lock className="mx-auto h-8 w-8 text-slate-400" />
        <h1 className="mt-3 font-display text-xl font-bold text-[#1E3A5F]">Admission Entry</h1>
        <p className="mt-1 text-sm text-slate-500">Your account can view admissions but cannot add them. Ask the Super Admin for the “Edit applications” permission.</p>
      </div>
    );
  }
  if (loadError) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-800">
        <AlertTriangle className="mx-auto mb-2 h-6 w-6" /> {loadError}
      </div>
    );
  }
  if (!session) return <TableSkeleton rows={8} />;

  const mandatoryMissing = visibleDocs.filter((d) => d.status === 'mandatory' && !docsVerified.includes(d.key) && !docFiles[d.key]);
  const statusTone: Record<string, string> = {
    Paid: 'bg-emerald-100 text-emerald-800',
    'Partially Paid': 'bg-violet-100 text-violet-800',
    'Verification Pending': 'bg-orange-100 text-orange-800',
    'Payment Link': 'bg-sky-100 text-sky-800',
    'Free / Waived': 'bg-sky-100 text-sky-800',
    Pending: 'bg-amber-100 text-amber-800',
  };
  const cashBlocked = pay.channel === 'Cash' && !pay.cashConfirmed;

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
            <Link to="/" className="hover:text-[#1E3A5F]">Dashboard</Link>
            <ChevronRight className="h-3 w-3" />
            <Link to="/admissions" className="hover:text-[#1E3A5F]">Admissions</Link>
            <ChevronRight className="h-3 w-3" />
            <span className="text-slate-800">Admission Entry</span>
          </nav>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-bold text-[#1E3A5F]">Admission Entry</h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#D4AF37]/50 bg-[#FDF8E7] px-2.5 py-0.5 text-[11px] font-bold text-[#1E3A5F]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#D4AF37]" /> Admin Entry Mode
            </span>
            <span className="text-[11px] text-slate-500">Session {session.academicYear}</span>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <form onSubmit={handleLookup} className="relative flex-1 sm:w-80" role="search">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              aria-label="Find enquiry by mobile number"
              value={lookup}
              onChange={(e) => setLookup(e.target.value)}
              inputMode="tel"
              placeholder="Find enquiry by mobile number"
              className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-20 text-sm focus:border-[#1E3A5F] focus:outline-none"
            />
            <button type="submit" disabled={searching} className="absolute right-1 top-1 bottom-1 rounded-lg bg-[#1E3A5F] px-3 text-xs font-bold text-white disabled:opacity-60">
              {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Find'}
            </button>
            {lookupResults && (
              <div className="absolute right-0 z-30 mt-1 w-full min-w-[18rem] rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
                <div className="flex items-center justify-between px-2 py-1 text-[11px] font-semibold text-slate-500">
                  {lookupResults.length ? `${lookupResults.length} match(es)` : 'No enquiry with this number'}
                  <button type="button" aria-label="Close results" onClick={() => setLookupResults(null)}>
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                {lookupResults.slice(0, 6).map((a) => (
                  <button key={a.id} type="button" onClick={() => fillFrom(a)} className="block w-full rounded-lg px-2 py-1.5 text-left text-xs hover:bg-slate-50">
                    <span className="font-semibold text-slate-900">{a.student.fullName}</span>
                    <span className="text-slate-500"> · {a.student.classApplying} · {a.id}</span>
                    <span className="block text-[10px] text-slate-400">{a.status} · Fee {a.payment?.status}</span>
                  </button>
                ))}
              </div>
            )}
          </form>
          <button type="button" onClick={handleClear} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
            <Eraser className="h-4 w-4" /> Clear Form
          </button>
        </div>
      </div>

      {windowStatus !== 'open' && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          The public admission form is currently {windowStatus === 'closed' ? 'closed' : 'in waitlist mode'}. Office entries can still be recorded here.
        </div>
      )}
      {fromEnquiry && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs text-sky-900">
          <span className="inline-flex items-center gap-1.5">
            <Link2 className="h-4 w-4" /> Completing enquiry <b>{fromEnquiry.id}</b> ({fromEnquiry.name}). The same Application ID will be kept.
          </span>
          <button type="button" onClick={() => setFromEnquiry(null)} className="font-semibold underline">Save as new instead</button>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(300px,3fr)]">
        {/* Left: the admission form, same structure as the public one */}
        <div className="space-y-5 min-w-0">
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="bg-gradient-to-r from-[#1E3A5F] to-[#132744] px-5 py-4 text-white flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-white p-1 shrink-0">
                  <img src="/assets/cms-logo.png" alt="" className="h-full w-full object-contain" />
                </div>
                <div>
                  <p className="font-display text-base font-bold leading-tight">CHRIST MISSION SCHOOL</p>
                  <p className="text-[11px] text-[#F6DF8F]">Purnea, Bihar</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#D4AF37]">ADMISSION FORM</p>
                <p className="font-display text-lg font-bold leading-tight">{session.academicYear}</p>
              </div>
            </div>

            <div className="p-4 sm:p-5 space-y-5">
              {session.header.ageEligibilityNotice && (
                <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
                  <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0 text-amber-600" /> {session.header.ageEligibilityNotice}
                </p>
              )}

              {/* 1. Grade */}
              <div id="f-class_applying" className={`rounded-xl border p-4 space-y-3 ${errors.class_applying ? 'border-rose-300' : 'border-slate-200'}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#1E3A5F]">1. Select Grade / Class ({session.academicYear}) *</p>
                  {grade?.minDob && grade?.maxDob && <span className="text-[10px] font-medium text-slate-500">DOB: {grade.minDob} to {grade.maxDob}</span>}
                </div>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Class / grade">
                  {enabledGrades.map((g) => {
                    const active = values.class_applying === g.name;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setValue('class_applying', g.name)}
                        className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                          active ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-[#1E3A5F]/40'
                        }`}
                      >
                        {g.name}
                        <span className="ml-1.5 text-[10px] opacity-75">₹{g.fee}</span>
                      </button>
                    );
                  })}
                </div>
                {errors.class_applying && <p className="text-[11px] font-medium text-rose-600">{errors.class_applying}</p>}
              </div>

              {/* Dynamic sections from the Form Editor */}
              {session.sections.map((sec, sIdx) => {
                const activeFields = sec.fields.filter((f) => evaluateCondition(f, values));
                const isStudent = sec.id === 'sec-student' || sIdx === 0;
                const isParent = sec.id === 'sec-parent' || /parent|guardian/i.test(sec.title || '');
                const showStudentPhoto = isStudent && session.studentPhoto && session.studentPhoto.status !== 'hidden';
                const showFather = isParent && session.parentPhoto && session.parentPhoto.status !== 'hidden';
                const showMother = isParent && session.motherPhoto && session.motherPhoto.status !== 'hidden';
                const anyPhoto = showStudentPhoto || showFather || showMother;
                if (activeFields.length === 0 && !anyPhoto) return null;
                return (
                  <section key={sec.id} className="rounded-xl border border-slate-200 p-4 space-y-3" aria-labelledby={`sec-${sec.id}`}>
                    <div className="border-b border-slate-100 pb-2">
                      <h2 id={`sec-${sec.id}`} className="text-xs font-bold uppercase tracking-wider text-[#1E3A5F]">
                        {sIdx + 2}. {sec.title}
                      </h2>
                      {sec.description && <p className="mt-0.5 text-[11px] text-slate-500">{sec.description}</p>}
                    </div>
                    <div className="flex flex-col-reverse gap-4 xl:flex-row xl:items-start">
                      <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
                        {activeFields.map((field) => (
                          <FieldInput key={field.id} field={field} value={values[field.key] || ''} error={errors[field.key]} onChange={(v) => setValue(field.key, v)} />
                        ))}
                      </div>
                      {anyPhoto && (
                        <div className="flex flex-wrap justify-center gap-3 shrink-0">
                          {showStudentPhoto && <PassportPhotoUploader config={session.studentPhoto} value={photos.student} onChange={(u) => setPhotos((p) => ({ ...p, student: u }))} />}
                          {showFather && <PassportPhotoUploader config={session.parentPhoto} value={photos.father} onChange={(u) => setPhotos((p) => ({ ...p, father: u }))} />}
                          {showMother && <PassportPhotoUploader config={session.motherPhoto} value={photos.mother} onChange={(u) => setPhotos((p) => ({ ...p, mother: u }))} />}
                        </div>
                      )}
                    </div>
                  </section>
                );
              })}

              {/* Documents verification */}
              {visibleDocs.length > 0 && (
                <section className="rounded-xl border border-slate-200 p-4 space-y-3" aria-labelledby="sec-docs">
                  <div className="border-b border-slate-100 pb-2">
                    <h2 id="sec-docs" className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1E3A5F]">
                      <FileCheck2 className="h-4 w-4" /> Documents Verification Checklist
                    </h2>
                    <p className="mt-0.5 text-[11px] text-slate-500">Tick the originals you have checked at the desk. Scanning a copy is optional.</p>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                    {visibleDocs.map((doc) => {
                      const checked = docsVerified.includes(doc.key);
                      const file = docFiles[doc.key];
                      return (
                        <div key={doc.id} className={`rounded-xl border p-3 space-y-2 ${checked ? 'border-emerald-300 bg-emerald-50/60' : 'border-slate-200 bg-slate-50'}`}>
                          <label className="flex items-start gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => setDocsVerified((p) => (e.target.checked ? [...p, doc.key] : p.filter((k) => k !== doc.key)))}
                              className="mt-0.5 accent-[#1E3A5F]"
                              data-testid={`verify-${doc.key}`}
                            />
                            <span className="min-w-0">
                              <span className="block text-xs font-semibold text-slate-900">
                                {doc.label} {doc.status === 'mandatory' && <span className="text-rose-500">*</span>}
                              </span>
                              <span className="block text-[10px] text-slate-500">{doc.description}</span>
                            </span>
                          </label>
                          {file ? (
                            <div className="flex items-center justify-between gap-2 rounded-lg bg-white px-2 py-1 text-[11px] text-slate-700 border border-slate-200">
                              <span className="truncate">{file.fileName}</span>
                              <button type="button" aria-label={`Remove ${doc.label} file`} onClick={() => setDocFiles((p) => { const n = { ...p }; delete n[doc.key]; return n; })}>
                                <X className="h-3.5 w-3.5 text-slate-400 hover:text-rose-600" />
                              </button>
                            </div>
                          ) : (
                            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1E3A5F] hover:bg-slate-50">
                              <Upload className="h-3.5 w-3.5" /> Attach scan (optional)
                              <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" className="hidden" onChange={(e) => { takeDocFile(doc.key, doc.maxSizeMb, e.target.files?.[0]); e.target.value = ''; }} />
                            </label>
                          )}
                          {errors[`doc:${doc.key}`] && <p className="text-[11px] text-rose-600">{errors[`doc:${doc.key}`]}</p>}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              <div className="rounded-xl border border-slate-200 p-4">
                <label htmlFor="entry-notes" className="block text-[11px] font-semibold text-slate-700 mb-1">Office notes (internal)</label>
                <textarea id="entry-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} className={`${inputCls} border-slate-200`} placeholder="Anything staff should know about this admission" />
              </div>
            </div>
          </div>
        </div>

        {/* Right: live summary + payment, sticky on desktop */}
        <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start" aria-label="Admission summary and payment">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3" data-testid="entry-summary">
            <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1E3A5F]">
              <ClipboardCheck className="h-4 w-4" /> Admission Summary
            </h3>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-slate-500">Applicant</dt><dd className="text-right font-semibold text-slate-900 truncate">{values.student_name || '—'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-500">Class / Grade</dt><dd className="font-semibold text-slate-900">{values.class_applying || '—'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-500">Total Fee</dt><dd className="font-semibold text-slate-900">₹{totals.total.toLocaleString('en-IN')}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-500">Balance Due</dt><dd className={`font-bold ${totals.balance > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>₹{totals.balance.toLocaleString('en-IN')}</dd></div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Payment Status</dt>
                <dd><span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${statusTone[totals.status] || statusTone.Pending}`}>{totals.status}</span></dd>
              </div>
              <div className="flex justify-between gap-3"><dt className="text-slate-500">Documents verified</dt><dd className="font-semibold text-slate-900">{docsVerified.length} / {visibleDocs.length}</dd></div>
            </dl>
            {mandatoryMissing.length > 0 && (
              <p className="flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Not yet verified: {mandatoryMissing.map((d) => d.label).join(', ')}. You can still save and collect them later.
              </p>
            )}
          </div>

          <EntryPaymentPanel
            feeBase={feeBase}
            state={pay}
            onChange={(patch) => {
              setPay((p) => ({ ...p, ...patch }));
              setErrors((prev) => {
                const n = { ...prev };
                Object.keys(patch).forEach((k) => delete n[k]);
                if ('discount' in patch || 'feeOverride' in patch) delete n.discount;
                return n;
              });
            }}
            autoReceipt={autoReceipt}
            onRefreshReceipt={refreshReceipt}
            receivedBy={user?.fullName || user?.displayName || user?.username || ''}
            errors={errors}
          />

          {formError && (
            <p role="alert" className="flex items-start gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {formError}
            </p>
          )}
          <button
            type="submit"
            disabled={submitting || cashBlocked}
            data-testid="entry-submit"
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E3A5F] px-4 py-3 text-sm font-bold text-white shadow hover:bg-[#142845] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4 text-[#D4AF37]" />}
            {submitting ? 'Saving admission…' : 'Save Admission Entry'}
          </button>
          {cashBlocked && <p className="text-center text-[11px] text-slate-500">Tick the cash confirmation to enable saving.</p>}
        </aside>
      </form>

      {saved && (
        <EntrySuccessModal
          admission={saved}
          onClose={() => {
            setSaved(null);
            resetForm();
          }}
          onNewEntry={() => {
            setSaved(null);
            resetForm();
          }}
        />
      )}
    </div>
  );
}

function FieldInput({ field, value, error, onChange }: { field: AdmissionFormField; value: string; error?: string; onChange: (v: string) => void }) {
  const id = `f-${field.key}`;
  const border = error ? 'border-rose-300 focus:border-rose-400' : 'border-slate-200 focus:border-[#1E3A5F]';
  const describedBy = error ? `${id}-err` : field.helperText ? `${id}-help` : undefined;
  const wide = field.width === 'full' || field.type === 'textarea' ? 'sm:col-span-2' : '';
  let control: React.ReactNode;
  if (field.type === 'textarea') {
    control = <textarea id={id} rows={2} value={value} onChange={(e) => onChange(e.target.value)} placeholder={field.placeholder} aria-invalid={Boolean(error)} aria-describedby={describedBy} className={`${inputCls} ${border}`} />;
  } else if (field.type === 'select') {
    control = (
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={Boolean(error)} aria-describedby={describedBy} className={`${inputCls} ${border}`}>
        <option value="">{field.placeholder || 'Select an option'}</option>
        {(field.options || []).map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
    );
  } else if (field.type === 'radio') {
    control = (
      <div id={id} role="radiogroup" aria-describedby={describedBy} className="flex flex-wrap gap-3 pt-1">
        {(field.options || []).map((o) => (
          <label key={o} className="inline-flex items-center gap-1.5 text-sm text-slate-700 cursor-pointer">
            <input type="radio" name={id} checked={value === o} onChange={() => onChange(o)} className="accent-[#1E3A5F]" /> {o}
          </label>
        ))}
      </div>
    );
  } else if (field.type === 'checkbox') {
    const set = value ? value.split(', ').filter(Boolean) : [];
    control = (
      <div id={id} className="flex flex-wrap gap-3 pt-1">
        {(field.options || []).map((o) => (
          <label key={o} className="inline-flex items-center gap-1.5 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={set.includes(o)}
              onChange={(e) => onChange((e.target.checked ? [...set, o] : set.filter((x) => x !== o)).join(', '))}
              className="accent-[#1E3A5F]"
            />
            {o}
          </label>
        ))}
      </div>
    );
  } else if (field.type === 'file') {
    control = <p className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">Collect this in the Documents checklist below.</p>;
  } else {
    control = (
      <input
        id={id}
        type={field.type === 'phone' ? 'tel' : field.type}
        inputMode={field.type === 'phone' ? 'tel' : field.type === 'number' ? 'numeric' : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={field.placeholder}
        max={field.type === 'date' ? new Date().toISOString().slice(0, 10) : undefined}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={`${inputCls} ${border}`}
      />
    );
  }
  return (
    <div className={wide}>
      <label htmlFor={id} className="mb-1 block text-[11px] font-semibold text-slate-700">
        {field.label}
        {field.required && <span className="ml-0.5 text-rose-500">*</span>}
      </label>
      {control}
      {error ? (
        <p id={`${id}-err`} className="mt-1 text-[11px] font-medium text-rose-600">{error}</p>
      ) : field.helperText ? (
        <p id={`${id}-help`} className="mt-0.5 text-[10px] text-slate-400">{field.helperText}</p>
      ) : null}
    </div>
  );
}
