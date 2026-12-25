import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  Info,
  Lock,
  Monitor,
  Smartphone,
  Upload,
} from 'lucide-react';
import type { AdmissionFormField, AdmissionFormSession } from '../../types';
import { PassportPhotoUploader } from './PassportPhotoUploader';

export function evaluateCondition(field: AdmissionFormField, values: Record<string, string>): boolean {
  if (!field.visible) return false;
  if (!field.condition || !field.condition.enabled) return true;
  const targetVal = String(values[field.condition.dependsOnFieldKey] || '');
  const expected = String(field.condition.value || '');
  switch (field.condition.operator) {
    case 'equals':
      return targetVal.toLowerCase() === expected.toLowerCase();
    case 'not_equals':
      return targetVal.toLowerCase() !== expected.toLowerCase();
    case 'contains':
      return targetVal.toLowerCase().includes(expected.toLowerCase());
    case 'not_empty':
      return targetVal.trim().length > 0;
    default:
      return true;
  }
}

interface LiveFormPreviewProps {
  session: AdmissionFormSession;
}

export function LiveFormPreview({ session }: LiveFormPreviewProps) {
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const enabledGrades = session.grades.filter((g) => g.enabled);
  const [values, setValues] = useState<Record<string, string>>({
    class_applying: enabledGrades[0]?.name || 'Nursery',
    transport_required: 'No',
  });
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState('');
  const [previewFatherPhotoUrl, setPreviewFatherPhotoUrl] = useState('');
  const [previewMotherPhotoUrl, setPreviewMotherPhotoUrl] = useState('');
  const [submittedDemo, setSubmittedDemo] = useState(false);

  const selectedGradeObj =
    enabledGrades.find((g) => g.name === values.class_applying) || enabledGrades[0];
  const activeFee = selectedGradeObj ? selectedGradeObj.fee : session.submission.defaultFeeAmount;
  const visibleDocs = session.documents.filter((d) => d.status !== 'hidden');

  const today = new Date().toISOString().slice(0, 10);
  const isDeadlinePassed =
    session.window.status === 'open' &&
    Boolean(session.window.closingDate) &&
    today > session.window.closingDate;
  const effectiveStatus = isDeadlinePassed ? 'closed' : session.window.status;

  const sampleAppId = `${session.applicationIdPrefix || 'CMS-'}${String(
    session.nextSequenceNumber || 1
  ).padStart(4, '0')}`;

  return (
    <div className="flex flex-col h-full rounded-2xl border border-slate-200 bg-slate-100 overflow-hidden">
      {/* Preview Bar */}
      <div className="flex items-center justify-between gap-2 bg-[#1E3A5F] px-4 py-2.5 text-white shrink-0">
        <div>
          <p className="text-xs font-semibold">Live Parent Form Preview</p>
          <p className="text-[10px] text-white/70">
            Test conditional logic, grades &amp; fee rules interactively
          </p>
        </div>
        <div className="inline-flex rounded-lg bg-white/10 p-0.5">
          <button
            type="button"
            onClick={() => setViewport('desktop')}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold ${
              viewport === 'desktop' ? 'bg-white text-[#1E3A5F]' : 'text-white/80 hover:text-white'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" /> Desktop
          </button>
          <button
            type="button"
            onClick={() => setViewport('mobile')}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold ${
              viewport === 'mobile' ? 'bg-white text-[#1E3A5F]' : 'text-white/80 hover:text-white'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" /> Mobile
          </button>
        </div>
      </div>

      {/* Scrollable Preview Frame */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5">
        <div
          className={`mx-auto transition-all duration-300 rounded-2xl border border-slate-200 bg-white shadow-lg overflow-hidden ${
            viewport === 'mobile' ? 'max-w-[380px]' : 'max-w-[820px]'
          }`}
        >
          {/* School Admission Banner */}
          <div className="bg-gradient-to-r from-[#1E3A5F] to-[#132744] px-5 py-5 text-white flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-xl bg-white p-1 shrink-0">
                <img src="/assets/cms-logo.png" alt="" className="h-full w-full object-contain" />
              </div>
              <div>
                <p className="font-display text-base font-bold leading-tight">
                  CHRIST MISSION SCHOOL
                </p>
                <p className="text-[11px] text-[#F6DF8F]">Purnea, Bihar</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#D4AF37]">
                {effectiveStatus === 'closed'
                  ? 'ADMISSIONS CLOSED'
                  : effectiveStatus === 'waitlist'
                    ? 'WAITLIST ONLY'
                    : 'ADMISSIONS OPEN'}
              </p>
              <p className="font-display text-xl font-bold leading-tight">{session.academicYear}</p>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-5">
            {/* Title Block */}
            <div className="text-center space-y-1.5">
              <h2 className="font-display text-2xl font-bold text-[#1E3A5F]">
                {session.header.title}
              </h2>
              <p className="text-xs font-semibold text-slate-600">{session.header.subtitle}</p>
              {session.header.mediumBadge && (
                <span className="inline-block rounded-full bg-[#FDF8E7] border border-[#D4AF37]/40 px-3 py-0.5 text-[11px] font-semibold text-[#1E3A5F]">
                  {session.header.mediumBadge}
                </span>
              )}
            </div>

            {/* Closed Banner State */}
            {effectiveStatus === 'closed' ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center space-y-2">
                <Lock className="mx-auto h-8 w-8 text-rose-600" />
                <h3 className="text-sm font-bold text-rose-900">
                  Admissions Currently Closed ({session.academicYear})
                </h3>
                <p className="text-xs text-rose-800 leading-relaxed max-w-md mx-auto">
                  {session.window.closedBannerMessage}
                </p>
              </div>
            ) : submittedDemo ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-center space-y-3">
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
                <h3 className="font-display text-2xl font-bold text-[#1E3A5F]">
                  {session.submission.paymentEnabled
                    ? 'Redirecting to Payment Checkout…'
                    : session.submission.confirmationTitle}
                </h3>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <p className="inline-block rounded-lg bg-white border border-emerald-200 px-3 py-1 font-mono text-xs font-bold text-[#1E3A5F]">
                    Application ID: {sampleAppId}
                  </p>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                      session.submission.paymentEnabled
                        ? 'bg-amber-100 text-amber-800 border border-amber-300'
                        : 'bg-sky-100 text-sky-800 border border-sky-300'
                    }`}
                  >
                    {session.submission.paymentEnabled
                      ? `Draft Saved · Payment Pending (₹${activeFee})`
                      : 'Submitted (No Fee Required)'}
                  </span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed max-w-md mx-auto">
                  {session.submission.paymentEnabled
                    ? `Parents are immediately taken to the Checkout screen to complete the ₹${activeFee} application fee, after which they receive a downloadable receipt & Transaction ID.`
                    : session.submission.confirmationMessage}
                </p>
                <button
                  type="button"
                  onClick={() => setSubmittedDemo(false)}
                  className="rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white"
                >
                  Back to Form Preview
                </button>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setSubmittedDemo(true);
                }}
                className="space-y-5"
              >
                {effectiveStatus === 'waitlist' && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 flex items-start gap-2 text-xs text-amber-900">
                    <Clock className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                    <span>
                      <strong>Waitlist Mode Active:</strong> New applications will be placed on the priority waitlist for {session.academicYear}.
                    </span>
                  </div>
                )}

                {/* Notices */}
                {(session.header.instructions || session.header.ageEligibilityNotice) && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5 text-[11px] text-slate-700">
                    {session.header.instructions && (
                      <p className="flex items-start gap-2">
                        <Info className="h-3.5 w-3.5 text-[#1E3A5F] shrink-0 mt-0.5" />
                        <span>{session.header.instructions}</span>
                      </p>
                    )}
                    {session.header.ageEligibilityNotice && (
                      <p className="flex items-start gap-2 text-amber-900">
                        <AlertCircle className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <span>{session.header.ageEligibilityNotice}</span>
                      </p>
                    )}
                  </div>
                )}

                {/* Grade Selector */}
                <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#1E3A5F]">
                      1. Select Grade / Class ({session.academicYear}) *
                    </p>
                    {selectedGradeObj?.minDob && selectedGradeObj?.maxDob && (
                      <span className="text-[10px] font-medium text-slate-500">
                        DOB: {selectedGradeObj.minDob} to {selectedGradeObj.maxDob}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {enabledGrades.map((g) => {
                      const active = values.class_applying === g.name;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => setValues((prev) => ({ ...prev, class_applying: g.name }))}
                          className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                            active
                              ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white shadow-2xs'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-[#1E3A5F]/40'
                          }`}
                        >
                          {g.name}
                          {session.submission.paymentEnabled && (
                            <span className="ml-1.5 opacity-75 text-[10px]">₹{g.fee}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Dynamic Sections */}
                {session.sections.map((sec, sIdx) => {
                  const activeFields = sec.fields.filter((f) => evaluateCondition(f, values));
                  const isStudentSection = sec.id === 'sec-student' || sIdx === 0;
                  const isParentSection =
                    sec.id === 'sec-parent' || /parent|guardian/i.test(sec.title || '');

                  const showStudentPhoto =
                    isStudentSection &&
                    session.studentPhoto &&
                    session.studentPhoto.status !== 'hidden';
                  const showFatherPhoto =
                    isParentSection &&
                    session.parentPhoto &&
                    session.parentPhoto.status !== 'hidden';
                  const showMotherPhoto =
                    isParentSection &&
                    session.motherPhoto &&
                    session.motherPhoto.status !== 'hidden';
                  const hasAnyPassportBox = showStudentPhoto || showFatherPhoto || showMotherPhoto;

                  if (activeFields.length === 0 && !hasAnyPassportBox) return null;

                  const renderPhotoBoxes = () => (
                    <div className="flex flex-wrap items-start justify-center gap-3 shrink-0">
                      {showStudentPhoto && (
                        <PassportPhotoUploader
                          config={session.studentPhoto}
                          value={previewPhotoUrl}
                          onChange={setPreviewPhotoUrl}
                        />
                      )}
                      {showFatherPhoto && (
                        <PassportPhotoUploader
                          config={session.parentPhoto}
                          value={previewFatherPhotoUrl}
                          onChange={setPreviewFatherPhotoUrl}
                        />
                      )}
                      {showMotherPhoto && (
                        <PassportPhotoUploader
                          config={session.motherPhoto}
                          value={previewMotherPhotoUrl}
                          onChange={setPreviewMotherPhotoUrl}
                        />
                      )}
                    </div>
                  );

                  return (
                    <div key={sec.id} className="rounded-xl border border-slate-200 p-4 space-y-3">
                      <div className="border-b border-slate-100 pb-2">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#1E3A5F]">
                          {sIdx + 2}. {sec.title}
                        </h3>
                        {sec.description && (
                          <p className="text-[11px] text-slate-500 mt-0.5">{sec.description}</p>
                        )}
                      </div>

                      <div
                        className={
                          hasAnyPassportBox && viewport === 'desktop'
                            ? 'flex items-start gap-5'
                            : 'space-y-4'
                        }
                      >
                        {hasAnyPassportBox && viewport === 'mobile' && (
                          <div className="pb-1">{renderPhotoBoxes()}</div>
                        )}

                        <div
                          className={`flex-1 grid gap-3 ${
                            viewport === 'mobile' ? 'grid-cols-1' : 'grid-cols-2'
                          }`}
                        >
                          {activeFields.map((field) => (
                            <div
                              key={field.id}
                              className={
                                field.width === 'full' && viewport === 'desktop' ? 'col-span-2' : ''
                              }
                            >
                              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                {field.label}
                                {field.required && <span className="text-rose-500 ml-0.5">*</span>}
                              </label>

                              {field.type === 'textarea' ? (
                                <textarea
                                  rows={2}
                                  value={values[field.key] || ''}
                                  onChange={(e) =>
                                    setValues((p) => ({ ...p, [field.key]: e.target.value }))
                                  }
                                  placeholder={field.placeholder}
                                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-[#1E3A5F] focus:outline-none"
                                />
                              ) : field.type === 'select' ? (
                                <select
                                  value={values[field.key] || ''}
                                  onChange={(e) =>
                                    setValues((p) => ({ ...p, [field.key]: e.target.value }))
                                  }
                                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                                >
                                  <option value="">{field.placeholder || 'Select an option'}</option>
                                  {(field.options || []).map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                              ) : field.type === 'radio' ? (
                                <div className="flex flex-wrap gap-3 pt-1">
                                  {(field.options || []).map((opt) => (
                                    <label
                                      key={opt}
                                      className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer"
                                    >
                                      <input
                                        type="radio"
                                        name={`prev-${field.id}`}
                                        checked={values[field.key] === opt}
                                        onChange={() =>
                                          setValues((p) => ({ ...p, [field.key]: opt }))
                                        }
                                        className="accent-[#1E3A5F]"
                                      />
                                      {opt}
                                    </label>
                                  ))}
                                </div>
                              ) : field.type === 'checkbox' ? (
                                <div className="flex flex-wrap gap-3 pt-1">
                                  {(field.options || []).map((opt) => (
                                    <label
                                      key={opt}
                                      className="inline-flex items-center gap-1.5 text-xs text-slate-700"
                                    >
                                      <input type="checkbox" className="rounded accent-[#1E3A5F]" />
                                      {opt}
                                    </label>
                                  ))}
                                </div>
                              ) : field.type === 'file' ? (
                                <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-[11px] text-slate-500 flex items-center gap-2">
                                  <Upload className="h-3.5 w-3.5 text-[#1E3A5F]" />
                                  Upload ({(field.validation.acceptedFormats || ['PDF', 'JPG']).join(', ')} · max{' '}
                                  {field.validation.maxFileSizeMb || 5}MB)
                                </div>
                              ) : (
                                <input
                                  type={field.type === 'phone' ? 'tel' : field.type}
                                  value={values[field.key] || ''}
                                  onChange={(e) =>
                                    setValues((p) => ({ ...p, [field.key]: e.target.value }))
                                  }
                                  placeholder={field.placeholder}
                                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-[#1E3A5F] focus:outline-none"
                                />
                              )}

                              {field.helperText && (
                                <p className="mt-0.5 text-[10px] text-slate-400">{field.helperText}</p>
                              )}
                            </div>
                          ))}
                        </div>

                        {hasAnyPassportBox && viewport === 'desktop' && renderPhotoBoxes()}
                      </div>
                    </div>
                  );
                })}

                {/* Document Upload Checklist */}
                {visibleDocs.length > 0 && (
                  <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#1E3A5F]">
                      Document Uploads
                    </h3>
                    <div
                      className={`grid gap-2.5 ${
                        viewport === 'mobile' ? 'grid-cols-1' : 'grid-cols-2'
                      }`}
                    >
                      {visibleDocs.map((doc) => (
                        <div
                          key={doc.id}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900">
                              {doc.label}{' '}
                              {doc.status === 'mandatory' && (
                                <span className="text-rose-500">*</span>
                              )}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {doc.acceptedFormats.join('/')} · Max {doc.maxSizeMb} MB
                            </p>
                          </div>
                          <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-semibold text-[#1E3A5F] shrink-0">
                            Upload
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Declaration & Conditional Fee Breakdown */}
                <div className="rounded-xl border border-[#D4AF37]/35 bg-[#FDF8E7]/60 p-4 space-y-3">
                  <label className="flex items-start gap-2 text-[11px] text-slate-700 cursor-pointer">
                    <input type="checkbox" defaultChecked className="mt-0.5 rounded accent-[#1E3A5F]" />
                    <span>{session.header.declarationTerms}</span>
                  </label>

                  {session.submission.paymentEnabled && (
                    <div className="rounded-xl border border-[#1E3A5F]/15 bg-white p-3 space-y-2 text-[11px]">
                      <div className="flex items-center justify-between font-bold text-[#1E3A5F]">
                        <span className="inline-flex items-center gap-1.5">
                          <CreditCard className="h-3.5 w-3.5 text-[#D4AF37]" />
                          Application Fee Breakdown ({selectedGradeObj?.name})
                        </span>
                        <span className="text-sm">₹{activeFee}.00</span>
                      </div>
                      <div className="flex items-center justify-between text-slate-500">
                        <span>Gateway / Convenience Fee</span>
                        <span>₹0.00</span>
                      </div>
                      <div className="flex items-center justify-between border-t border-slate-100 pt-1.5 font-bold text-slate-900">
                        <span>Total Payable at Checkout</span>
                        <span className="text-[#1E3A5F]">₹{activeFee}.00</span>
                      </div>
                      <p className="text-[10.5px] text-slate-500 leading-relaxed">
                        {session.submission.paymentInstructions}
                      </p>
                    </div>
                  )}

                  <button
                    type="submit"
                    className={`w-full rounded-xl py-2.5 text-xs font-bold text-white transition ${
                      session.submission.paymentEnabled
                        ? 'bg-emerald-700 hover:bg-emerald-800'
                        : 'bg-[#1E3A5F] hover:bg-[#142845]'
                    }`}
                  >
                    {session.submission.paymentEnabled
                      ? `Proceed to Payment (₹${activeFee})`
                      : 'Submit Admission Application'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
