import { useMemo, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  FileWarning,
  GraduationCap,
  Sparkles,
  X,
} from 'lucide-react';
import type { Admission, AdmissionGradeConfig } from '../../types';
import { getPaymentBucket } from '../ui/StatusBadge';

export type SmartQueueFilter =
  | 'NONE'
  | 'OVERDUE'
  | 'CALLBACKS_DUE'
  | 'UPCOMING_INTERVIEWS'
  | 'INCOMPLETE';

export function isOverdueEnquiry(a: Admission): boolean {
  const isUntouched = a.status === 'New Enquiry' || a.status === 'Pending';
  if (!isUntouched) return false;
  const ageHours = (Date.now() - new Date(a.submittedAt).getTime()) / (1000 * 60 * 60);
  return ageHours >= 48;
}

export function parseFollowUpDate(val?: string): string {
  if (!val) return '';
  return val.slice(0, 10);
}

export function isCallbackDue(a: Admission): boolean {
  if (!a.followUpAt) return false;
  if (a.status === 'Confirmed / Enrolled' || a.status === 'Approved' || a.status === 'Rejected') {
    return false;
  }
  const today = new Date().toISOString().slice(0, 10);
  return parseFollowUpDate(a.followUpAt) <= today;
}

export function isCallbackOverdue(a: Admission): boolean {
  if (!a.followUpAt) return false;
  if (a.status === 'Confirmed / Enrolled' || a.status === 'Approved' || a.status === 'Rejected') {
    return false;
  }
  const now = new Date();
  if (a.followUpAt.includes('T')) {
    const dt = new Date(a.followUpAt);
    return !isNaN(dt.getTime()) && dt.getTime() < now.getTime();
  }
  const today = now.toISOString().slice(0, 10);
  return a.followUpAt < today;
}

export function isUpcomingInterview(a: Admission): boolean {
  if (!a.interview?.date) return false;
  if (a.status === 'Rejected' || a.status === 'Confirmed / Enrolled' || a.status === 'Approved') {
    return false;
  }
  const today = new Date().toISOString().slice(0, 10);
  return a.interview.date >= today;
}

export function isIncompleteRecord(a: Admission): boolean {
  if (a.status === 'Rejected') return false;
  const hasPhoto =
    Boolean(a.student.photoUrl) ||
    (a.documents || []).some((d) => /photo/i.test(d.label || '') && Boolean(d.url));
  const hasBirthCert = (a.documents || []).some((d) => /birth/i.test(d.label || ''));
  const payBucket = getPaymentBucket(a.payment);
  return !hasPhoto || !hasBirthCert || payBucket === 'Pending';
}

interface SmartDeskPanelProps {
  officerName: string;
  isAdmissionAdmin: boolean;
  admissions: Admission[];
  gradesConfig: AdmissionGradeConfig[];
  activeQueue: SmartQueueFilter;
  activeGrade: string;
  onSelectQueue: (queue: SmartQueueFilter) => void;
  onSelectGrade: (grade: string) => void;
}

export function SmartDeskPanel({
  officerName,
  isAdmissionAdmin,
  admissions,
  gradesConfig,
  activeQueue,
  activeGrade,
  onSelectQueue,
  onSelectGrade,
}: SmartDeskPanelProps) {
  const [showSeatBoard, setShowSeatBoard] = useState(isAdmissionAdmin);

  const queueCounts = useMemo(
    () => ({
      overdue: admissions.filter(isOverdueEnquiry).length,
      callbacks: admissions.filter(isCallbackDue).length,
      interviews: admissions.filter(isUpcomingInterview).length,
      incomplete: admissions.filter(isIncompleteRecord).length,
    }),
    [admissions]
  );

  const nextInterview = useMemo(() => {
    const upcoming = admissions
      .filter(isUpcomingInterview)
      .sort((a, b) => (a.interview!.date + a.interview!.time).localeCompare(b.interview!.date + b.interview!.time));
    return upcoming[0] || null;
  }, [admissions]);

  const seatStats = useMemo(() => {
    const enabled = gradesConfig.filter((g) => g.enabled);
    return enabled.map((g) => {
      const confirmed = admissions.filter(
        (a) =>
          a.student.classApplying === g.name &&
          (a.status === 'Confirmed / Enrolled' || a.status === 'Approved')
      ).length;
      const inPipeline = admissions.filter(
        (a) =>
          a.student.classApplying === g.name &&
          a.status !== 'Rejected' &&
          a.status !== 'Confirmed / Enrolled' &&
          a.status !== 'Approved'
      ).length;
      const limit = g.seatLimit || 40;
      const fillPct = Math.min(100, Math.round((confirmed / limit) * 100));
      return {
        name: g.name,
        confirmed,
        inPipeline,
        limit,
        remaining: Math.max(0, limit - confirmed),
        fillPct,
      };
    });
  }, [admissions, gradesConfig]);

  const queueChips: Array<{
    id: SmartQueueFilter;
    label: string;
    count: number;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
    activeCls: string;
    badgeCls: string;
  }> = [
    {
      id: 'OVERDUE',
      label: 'SLA Overdue (>48h)',
      count: queueCounts.overdue,
      desc: 'Unattended enquiries needing immediate call',
      icon: AlertCircle,
      activeCls: 'border-rose-500 bg-rose-50 ring-2 ring-rose-500/20',
      badgeCls: 'bg-rose-600 text-white',
    },
    {
      id: 'CALLBACKS_DUE',
      label: "Today's Follow-Ups / Overdue",
      count: queueCounts.callbacks,
      desc: 'Parents scheduled for callback today or overdue',
      icon: BellRing,
      activeCls: 'border-amber-500 bg-amber-50 ring-2 ring-amber-500/20',
      badgeCls: 'bg-amber-600 text-white',
    },
    {
      id: 'UPCOMING_INTERVIEWS',
      label: 'Upcoming Interviews',
      count: queueCounts.interviews,
      desc: nextInterview
        ? `Next: ${nextInterview.student.fullName} (${nextInterview.interview?.date})`
        : 'No interviews scheduled yet',
      icon: CalendarClock,
      activeCls: 'border-indigo-500 bg-indigo-50 ring-2 ring-indigo-500/20',
      badgeCls: 'bg-indigo-600 text-white',
    },
    {
      id: 'INCOMPLETE',
      label: 'Missing Photo / Docs / Fee',
      count: queueCounts.incomplete,
      desc: 'Applicants needing reminder follow-up',
      icon: FileWarning,
      activeCls: 'border-sky-500 bg-sky-50 ring-2 ring-sky-500/20',
      badgeCls: 'bg-sky-600 text-white',
    },
  ];

  return (
    <section className="rounded-2xl border border-[#1E3A5F]/15 bg-white shadow-xs overflow-hidden">
      {/* Smart Officer Greeting Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#1E3A5F] via-[#244775] to-[#173052] px-5 py-3.5 text-white">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#F6DF8F] shrink-0">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs font-bold tracking-wide flex items-center gap-2">
              <span>Admissions Smart Desk — {officerName}</span>
              <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-semibold text-[#F6DF8F]">
                Priority Queue
              </span>
            </p>
            <p className="text-[11px] text-white/75">
              Click any smart alert below to focus the table on urgent parent follow-ups, interviews, or missing documents.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {activeQueue !== 'NONE' && (
            <button
              type="button"
              onClick={() => onSelectQueue('NONE')}
              className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-white/25 transition"
            >
              <X className="h-3.5 w-3.5" /> Clear Smart Filter
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowSeatBoard((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-white/20 transition"
          >
            <GraduationCap className="h-3.5 w-3.5 text-[#D4AF37]" />
            Seat Availability ({seatStats.length} Grades)
            {showSeatBoard ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* 4 Smart Morning Action Queue Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 bg-slate-50/70">
        {queueChips.map((chip) => {
          const Icon = chip.icon;
          const isActive = activeQueue === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => onSelectQueue(isActive ? 'NONE' : chip.id)}
              className={`rounded-xl border p-3.5 text-left transition ${
                isActive
                  ? chip.activeCls
                  : 'border-slate-200 bg-white hover:border-[#1E3A5F]/40 hover:shadow-2xs'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <Icon className="h-4 w-4 text-[#1E3A5F] shrink-0" />
                  {chip.label}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    chip.count > 0 ? chip.badgeCls : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {chip.count}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500 line-clamp-1">{chip.desc}</p>
            </button>
          );
        })}
      </div>

      {/* Collapsible Live Grade Seat Capacity Board */}
      {showSeatBoard && seatStats.length > 0 && (
        <div className="border-t border-slate-200 bg-white px-4 py-3.5 space-y-2.5">
          <div className="flex items-center justify-between text-[11px]">
            <p className="font-bold uppercase tracking-wider text-slate-500">
              Live Class Seat Capacity (Click a class to filter)
            </p>
            {activeGrade !== 'ALL' && (
              <button
                type="button"
                onClick={() => onSelectGrade('ALL')}
                className="font-semibold text-[#1E3A5F] hover:underline"
              >
                Show all grades
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {seatStats.map((st) => {
              const selected = activeGrade === st.name;
              const barColor =
                st.fillPct >= 95
                  ? 'bg-rose-500'
                  : st.fillPct >= 75
                    ? 'bg-amber-500'
                    : 'bg-emerald-500';
              return (
                <button
                  key={st.name}
                  type="button"
                  onClick={() => onSelectGrade(selected ? 'ALL' : st.name)}
                  className={`rounded-xl border p-2.5 text-left transition ${
                    selected
                      ? 'border-[#1E3A5F] bg-[#1E3A5F]/5 ring-2 ring-[#1E3A5F]/20'
                      : 'border-slate-200 bg-slate-50/70 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-xs">
                    <span className="font-bold text-slate-900">{st.name}</span>
                    <span className="font-mono text-[10.5px] font-semibold text-slate-600">
                      {st.confirmed}/{st.limit}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div className={`h-full rounded-full ${barColor}`} style={{ width: `${st.fillPct}%` }} />
                  </div>
                  <p className="mt-1 text-[10px] text-slate-500">
                    {st.remaining} open · {st.inPipeline} in review
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
