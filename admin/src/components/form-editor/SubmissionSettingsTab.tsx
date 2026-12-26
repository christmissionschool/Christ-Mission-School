import {
  Building2,
  CheckCircle2,
  CreditCard,
  History,
  QrCode,
  Rocket,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Wallet,
} from 'lucide-react';
import type { AdmissionFormSession, AdmissionFormSnapshot } from '../../types';

interface SubmissionSettingsTabProps {
  session: AdmissionFormSession;
  versionHistory: AdmissionFormSnapshot[];
  savingPayment?: boolean;
  onChange: (next: AdmissionFormSession) => void;
  onApplyPaymentLive?: (submission: AdmissionFormSession['submission']) => Promise<void>;
  onRestoreSnapshot: (snapshot: AdmissionFormSnapshot) => void;
}

// Must match the server default: online checkout stays off until switched on here
const DEFAULT_METHODS = {
  razorpay: false,
  upi: true,
  qr: true,
  manualOffline: true,
};

export function SubmissionSettingsTab({
  session,
  versionHistory,
  savingPayment = false,
  onChange,
  onApplyPaymentLive,
  onRestoreSnapshot,
}: SubmissionSettingsTabProps) {
  const sessionSnapshots = versionHistory.filter((v) => v.sessionId === session.id);
  const methods = {
    ...DEFAULT_METHODS,
    ...(session.submission.paymentMethods || {}),
  };

  function updateSubmission(patch: Partial<AdmissionFormSession['submission']>) {
    onChange({
      ...session,
      submission: {
        ...session.submission,
        ...patch,
      },
    });
  }

  function toggleMethod(key: keyof typeof DEFAULT_METHODS) {
    const nextMethods = { ...methods, [key]: !methods[key] };
    // Ensure at least one method remains active while payment is enabled
    if (!Object.values(nextMethods).some(Boolean)) return;
    updateSubmission({ paymentMethods: nextMethods });
  }

  return (
    <div className="space-y-6">
      {/* 1. Super Admin Application Fee & Payment Settings Card */}
      <section className="rounded-2xl border-2 border-[#1E3A5F]/20 bg-white p-5 shadow-xs space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-[#1E3A5F] flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-[#D4AF37]" />
                Application Fee &amp; Payment Settings
              </h3>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#1E3A5F]/10 px-2 py-0.5 text-[10px] font-bold text-[#1E3A5F]">
                <ShieldCheck className="h-3 w-3" /> Super Admin Only
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Dynamically control whether the public Admission Form requires an online application fee or submits directly for free.
              Admins can view payment badges on applications but cannot modify this setting.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              className={`text-xs font-bold ${
                session.submission.paymentEnabled ? 'text-emerald-700' : 'text-slate-500'
              }`}
            >
              {session.submission.paymentEnabled ? 'ON (Fee Required)' : 'OFF (Free Submit)'}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={session.submission.paymentEnabled}
              aria-label="Enable Admission Fee or Online Payment"
              onClick={() =>
                updateSubmission({ paymentEnabled: !session.submission.paymentEnabled })
              }
              className={`relative inline-flex h-7 w-13 items-center rounded-full transition ${
                session.submission.paymentEnabled ? 'bg-emerald-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                  session.submission.paymentEnabled ? 'translate-x-7' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Live Behavior Comparison Preview */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div
            className={`rounded-xl border p-3.5 transition ${
              !session.submission.paymentEnabled
                ? 'border-sky-300 bg-sky-50/70 ring-1 ring-sky-200'
                : 'border-slate-200 bg-slate-50/50 opacity-65'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="font-bold text-slate-900">When Payment Toggle is OFF</p>
              {!session.submission.paymentEnabled && (
                <span className="rounded-full bg-sky-600 px-2 py-0.5 text-[10px] font-bold text-white">
                  ACTIVE NOW
                </span>
              )}
            </div>
            <ul className="mt-2 space-y-1 text-[11px] text-slate-600 list-disc pl-4">
              <li>Completely hides fee amounts, breakdown cards &amp; gateway notices on public form</li>
              <li>CTA button becomes <strong>Submit Admission Application</strong></li>
              <li>Saves directly as <strong>Submitted (No Fee Required)</strong> &amp; opens Tracking Receipt</li>
            </ul>
          </div>

          <div
            className={`rounded-xl border p-3.5 transition ${
              session.submission.paymentEnabled
                ? 'border-emerald-300 bg-emerald-50/70 ring-1 ring-emerald-200'
                : 'border-slate-200 bg-slate-50/50 opacity-65'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="font-bold text-slate-900">When Payment Toggle is ON</p>
              {session.submission.paymentEnabled && (
                <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                  ACTIVE NOW
                </span>
              )}
            </div>
            <ul className="mt-2 space-y-1 text-[11px] text-slate-600 list-disc pl-4">
              <li>Displays configured global / per-grade fee breakdown in the final step</li>
              <li>CTA button becomes <strong>Proceed to Payment</strong></li>
              <li>Saves draft as <strong>Payment Pending</strong> &amp; redirects to Checkout → Receipt</li>
            </ul>
          </div>
        </div>

        {/* Fee Amount, UPI ID & Instructions */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Default Application Fee (₹ INR)
            </label>
            <input
              type="number"
              min={0}
              disabled={!session.submission.paymentEnabled}
              value={session.submission.defaultFeeAmount}
              onChange={(e) =>
                updateSubmission({
                  defaultFeeAmount: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold text-[#1E3A5F] disabled:bg-slate-100 focus:border-[#1E3A5F] focus:outline-none"
            />
            <p className="mt-1 text-[10.5px] text-slate-500">
              Per-grade overrides can be adjusted under Classes &amp; Grades.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              School UPI ID (for UPI / QR)
            </label>
            <input
              type="text"
              disabled={!session.submission.paymentEnabled}
              value={session.submission.upiId || ''}
              onChange={(e) => updateSubmission({ upiId: e.target.value })}
              placeholder="schoolname@bank"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono font-semibold text-slate-800 disabled:bg-slate-100 focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Primary Gateway Mode
            </label>
            <select
              disabled={!session.submission.paymentEnabled}
              value={session.submission.paymentGateway || 'all'}
              onChange={(e) =>
                updateSubmission({
                  paymentGateway: e.target.value as AdmissionFormSession['submission']['paymentGateway'],
                })
              }
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 disabled:bg-slate-100 focus:border-[#1E3A5F] focus:outline-none"
            >
              <option value="all">Multi-Mode Checkout (All Enabled)</option>
              <option value="razorpay">Razorpay / Card &amp; Net Banking</option>
              <option value="upi_qr">UPI &amp; QR Direct Only</option>
              <option value="manual_offline">Manual Offline / Office Receipt</option>
            </select>
          </div>
        </div>

        {/* Payment Gateway / Method Toggles */}
        <div className={!session.submission.paymentEnabled ? 'opacity-50 pointer-events-none' : ''}>
          <p className="text-xs font-semibold text-slate-700 mb-2">
            Accepted Payment Gateways &amp; Methods on Checkout Screen
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {(
              [
                {
                  key: 'upi',
                  label: 'UPI Collect',
                  sub: 'GPay, PhonePe, Paytm, BHIM',
                  icon: Smartphone,
                },
                {
                  key: 'qr',
                  label: 'UPI QR Code',
                  sub: 'Instant scan & pay QR',
                  icon: QrCode,
                },
                {
                  key: 'razorpay',
                  label: 'Razorpay / Cards',
                  sub: 'Cards, Net Banking & Wallets',
                  icon: Wallet,
                },
                {
                  key: 'manualOffline',
                  label: 'Manual Offline',
                  sub: 'Pay at School Cash Counter',
                  icon: Building2,
                },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const enabled = methods[opt.key];
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => toggleMethod(opt.key)}
                  className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                    enabled
                      ? 'border-[#1E3A5F] bg-[#1E3A5F]/5'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      enabled ? 'bg-[#1E3A5F] text-[#F6DF8F]' : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 flex items-center justify-between gap-1">
                      <span>{opt.label}</span>
                      <span
                        className={`text-[10px] font-bold ${
                          enabled ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        {enabled ? 'ON' : 'OFF'}
                      </span>
                    </p>
                    <p className="text-[10.5px] text-slate-500 mt-0.5">{opt.sub}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Payment Instructions & Instant Apply */}
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Fee &amp; Payment Instructions (shown to parents when Payment is ON)
            </label>
            <textarea
              rows={2}
              disabled={!session.submission.paymentEnabled}
              value={session.submission.paymentInstructions}
              onChange={(e) => updateSubmission({ paymentInstructions: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs disabled:bg-slate-100 focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>

          {onApplyPaymentLive && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <p className="text-[11px] text-slate-500">
                Apply payment settings immediately to the live public Admission Form without waiting for full draft edits.
              </p>
              <button
                type="button"
                disabled={savingPayment}
                onClick={() => onApplyPaymentLive(session.submission)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#142845] shadow-xs disabled:opacity-50"
              >
                <Rocket className="h-3.5 w-3.5 text-[#D4AF37]" />
                {savingPayment ? 'Applying Live…' : 'Apply Payment Settings Live'}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 2. Auto-Confirmation Message */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div>
          <h3 className="text-sm font-bold text-[#1E3A5F] flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#D4AF37]" />
            Auto-Confirmation Message
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Displayed to parents immediately after submitting their admission application and on the tracking receipt.
          </p>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Confirmation Headline
            </label>
            <input
              type="text"
              value={session.submission.confirmationTitle}
              onChange={(e) => updateSubmission({ confirmationTitle: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-900 focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Thank-You Message Body
            </label>
            <textarea
              rows={3}
              value={session.submission.confirmationMessage}
              onChange={(e) => updateSubmission({ confirmationMessage: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>
        </div>

        {/* Mini Thank-You Card Preview */}
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 flex items-start gap-3">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-bold text-emerald-900">
              {session.submission.confirmationTitle || 'Application Received!'}
            </p>
            <p className="mt-1 text-xs text-emerald-800/90 leading-relaxed">
              {session.submission.confirmationMessage}
            </p>
          </div>
        </div>
      </section>

      {/* 3. Versioned Schema Snapshots */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#1E3A5F] flex items-center gap-2">
              <History className="h-4 w-4 text-[#D4AF37]" />
              Schema Version History ({session.academicYear})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Every published update creates an immutable JSON snapshot so historical applications always stay intact.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#1E3A5F]/10 px-2.5 py-1 text-[11px] font-semibold text-[#1E3A5F]">
            <ShieldCheck className="h-3.5 w-3.5" /> v{session.version}
          </span>
        </div>

        {sessionSnapshots.length === 0 ? (
          <p className="text-xs text-slate-500 py-3">
            No published versions for {session.academicYear} yet. Click <strong>Publish Form Changes</strong> to create v1.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
            {sessionSnapshots.map((snap) => (
              <div
                key={snap.snapshotId}
                className="flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-slate-900">
                    Version {snap.version} · {snap.academicYear}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Published{' '}
                    {new Date(snap.publishedAt).toLocaleString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}{' '}
                    · {snap.session.sections.reduce((acc, s) => acc + s.fields.length, 0)} fields ·{' '}
                    {snap.session.grades.filter((g) => g.enabled).length} grades ·{' '}
                    {snap.session.submission.paymentEnabled ? 'Fee ON' : 'Fee OFF'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onRestoreSnapshot(snap)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-[11px] font-semibold text-[#1E3A5F] hover:bg-slate-50"
                >
                  <RotateCcw className="h-3 w-3" /> Load as Draft
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
