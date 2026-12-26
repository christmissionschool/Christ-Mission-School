import { useState } from 'react';
import {
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  Clock,
  FileText,
  Hash,
  Lock,
  Sparkles,
} from 'lucide-react';
import type { AdmissionFormSession, AdmissionWindowStatus } from '../../types';
import { ConfirmModal } from '../ui/ConfirmModal';

interface SessionSettingsTabProps {
  session: AdmissionFormSession;
  isActiveSession: boolean;
  onChange: (next: AdmissionFormSession) => void;
  onActivateSession: () => void;
  /** Applies Open / Waitlist / Closed to the live public site at once. */
  onWindowStatusLive?: (status: AdmissionWindowStatus) => void | Promise<void>;
}

export function SessionSettingsTab({
  session,
  isActiveSession,
  onChange,
  onActivateSession,
  onWindowStatusLive,
}: SessionSettingsTabProps) {
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);

  const sampleId = `${session.applicationIdPrefix || 'CMS-'}${String(
    session.nextSequenceNumber || 1
  ).padStart(4, '0')}`;

  function updateAcademicYear(nextYear: string) {
    const cleanStart = nextYear.slice(0, 4);
    const shouldSyncPrefix = /^\d{4}$/.test(cleanStart);
    onChange({
      ...session,
      academicYear: nextYear,
      applicationIdPrefix: shouldSyncPrefix ? `CMS-${cleanStart}-` : session.applicationIdPrefix,
      header: {
        ...session.header,
        subtitle: `Academic Session ${nextYear}`,
      },
    });
  }

  function requestWindowStatus(nextStatus: AdmissionWindowStatus) {
    if (nextStatus === 'closed' && session.window.status !== 'closed') {
      setConfirmCloseOpen(true);
      return;
    }
    if (onWindowStatusLive) {
      void onWindowStatusLive(nextStatus);
      return;
    }
    onChange({
      ...session,
      window: { ...session.window, status: nextStatus },
    });
  }

  return (
    <div className="space-y-6">
      {/* 1. Academic Year & Application ID Prefix */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-bold text-[#1E3A5F] flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#D4AF37]" />
              Academic Year &amp; Application Numbering
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Changes automatically propagate to the public admission header, confirmation receipt, and generated Application IDs.
            </p>
          </div>
          <button
            type="button"
            disabled={isActiveSession}
            onClick={onActivateSession}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              isActiveSession
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                : 'bg-[#1E3A5F] text-white hover:bg-[#142845] shadow-xs'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {isActiveSession ? 'Active Live Session' : 'Set as Active Session'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Academic Year / Session Label *
            </label>
            <input
              type="text"
              value={session.academicYear}
              onChange={(e) => updateAcademicYear(e.target.value)}
              placeholder="e.g. 2027–2028"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-semibold text-slate-900 focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Application ID Prefix *
            </label>
            <div className="relative">
              <Hash className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={session.applicationIdPrefix}
                onChange={(e) =>
                  onChange({ ...session, applicationIdPrefix: e.target.value.toUpperCase() })
                }
                placeholder="CMS-2027-"
                className="w-full rounded-xl border border-slate-200 pl-8 pr-3 py-2 font-mono text-sm font-semibold text-[#1E3A5F] focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Next Sequence Number
            </label>
            <input
              type="number"
              min={1}
              value={session.nextSequenceNumber}
              onChange={(e) =>
                onChange({ ...session, nextSequenceNumber: Math.max(1, Number(e.target.value) || 1) })
              }
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 font-mono text-sm text-slate-800 focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>
        </div>

        <div className="rounded-xl bg-[#FDF8E7] border border-[#D4AF37]/35 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-700">
            Next public applicant ID preview:
          </span>
          <span className="font-mono font-bold text-[#1E3A5F] bg-white px-3 py-1 rounded-lg border border-[#D4AF37]/40">
            {sampleId}
          </span>
        </div>
      </section>

      {/* 2. Admission Window & Schedule */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div>
          <h3 className="text-sm font-bold text-[#1E3A5F] flex items-center gap-2">
            <CalendarRange className="h-4 w-4 text-[#D4AF37]" />
            Admission Window &amp; Status Scheduler
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Control whether parents can submit new applications and schedule automatic closing dates.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(
            [
              {
                value: 'open' as const,
                title: 'Admissions Open',
                desc: 'Form is live and accepting applications.',
                icon: CheckCircle2,
                activeCls: 'border-emerald-500 bg-emerald-50/70 text-emerald-900',
              },
              {
                value: 'waitlist' as const,
                title: 'Waitlist Only',
                desc: 'Accepts submissions tagged as Waitlist.',
                icon: Clock,
                activeCls: 'border-amber-500 bg-amber-50/70 text-amber-900',
              },
              {
                value: 'closed' as const,
                title: 'Admissions Closed',
                desc: 'The Admissions page stays, with “Admissions Are Currently Closed” in place of the form. Applies at once.',
                icon: Lock,
                activeCls: 'border-rose-500 bg-rose-50/70 text-rose-900',
              },
            ] as const
          ).map((opt) => {
            const Icon = opt.icon;
            const active = session.window.status === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => requestWindowStatus(opt.value)}
                className={`rounded-2xl border-2 p-4 text-left transition ${
                  active ? opt.activeCls : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">{opt.title}</span>
                  <Icon className="h-4 w-4 shrink-0" />
                </div>
                <p className="mt-1 text-[11px] opacity-80 leading-snug">{opt.desc}</p>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Window Start Date
            </label>
            <input
              type="date"
              value={session.window.startDate}
              onChange={(e) =>
                onChange({ ...session, window: { ...session.window, startDate: e.target.value } })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Closing Date (Auto-Close After Deadline)
            </label>
            <input
              type="date"
              value={session.window.closingDate}
              onChange={(e) =>
                onChange({ ...session, window: { ...session.window, closingDate: e.target.value } })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
            />
            {session.window.closingDate &&
              session.window.startDate &&
              session.window.closingDate < session.window.startDate && (
                <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-600">
                  <AlertTriangle className="h-3 w-3" /> Closing date must be after start date.
                </p>
              )}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Closed / Maintenance Banner Message
          </label>
          <textarea
            rows={2}
            value={session.window.closedBannerMessage}
            onChange={(e) =>
              onChange({
                ...session,
                window: { ...session.window, closedBannerMessage: e.target.value },
              })
            }
            placeholder="Message shown to parents when admissions are closed or deadline has passed…"
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs text-slate-800 focus:border-[#1E3A5F] focus:outline-none"
          />
        </div>
      </section>

      {/* 3. Form Header, Notices & Declaration Terms */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div>
          <h3 className="text-sm font-bold text-[#1E3A5F] flex items-center gap-2">
            <FileText className="h-4 w-4 text-[#D4AF37]" />
            Form Header, Instructions &amp; Declaration Terms
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Customize all parent-facing headings, age eligibility guidelines, and consent wording.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Form Title *</label>
            <input
              type="text"
              value={session.header.title}
              onChange={(e) =>
                onChange({ ...session, header: { ...session.header, title: e.target.value } })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Subtitle</label>
            <input
              type="text"
              value={session.header.subtitle}
              onChange={(e) =>
                onChange({ ...session, header: { ...session.header, subtitle: e.target.value } })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Medium / Accreditation Badge
            </label>
            <input
              type="text"
              value={session.header.mediumBadge}
              onChange={(e) =>
                onChange({ ...session, header: { ...session.header, mediumBadge: e.target.value } })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Age-Eligibility Notice
            </label>
            <textarea
              rows={2}
              value={session.header.ageEligibilityNotice}
              onChange={(e) =>
                onChange({
                  ...session,
                  header: { ...session.header, ageEligibilityNotice: e.target.value },
                })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Important Instructions Banner
            </label>
            <textarea
              rows={2}
              value={session.header.instructions}
              onChange={(e) =>
                onChange({
                  ...session,
                  header: { ...session.header, instructions: e.target.value },
                })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Submission Disclaimer / Declaration Checkbox Text
            </label>
            <textarea
              rows={3}
              value={session.header.declarationTerms}
              onChange={(e) =>
                onChange({
                  ...session,
                  header: { ...session.header, declarationTerms: e.target.value },
                })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>
        </div>
      </section>

      <ConfirmModal
        open={confirmCloseOpen}
        title="Close Admissions for This Session?"
        description={`Switching "${session.academicYear}" to Admissions Closed immediately shows “Admissions Are Currently Closed” on the public Admissions page in place of the form, and stops new applications.`}
        confirmLabel="Set to Closed"
        destructive
        onConfirm={() => {
          if (onWindowStatusLive) void onWindowStatusLive('closed');
          else onChange({ ...session, window: { ...session.window, status: 'closed' } });
          setConfirmCloseOpen(false);
        }}
        onCancel={() => setConfirmCloseOpen(false)}
      />
    </div>
  );
}
