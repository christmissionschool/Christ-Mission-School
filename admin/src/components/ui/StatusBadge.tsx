import type { Admission } from '../../types';

const STATUS_STYLES: Record<string, string> = {
  'New Enquiry': 'bg-blue-50 text-blue-800 border-blue-200',
  Contacted: 'bg-purple-50 text-purple-800 border-purple-200',
  Pending: 'bg-amber-50 text-amber-800 border-amber-200',
  'Under Review': 'bg-sky-50 text-sky-800 border-sky-200',
  'Interview Scheduled': 'bg-indigo-50 text-indigo-800 border-indigo-200',
  'Confirmed / Enrolled': 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Approved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Rejected: 'bg-rose-50 text-rose-800 border-rose-200',
  Published: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Draft: 'bg-slate-100 text-slate-700 border-slate-200',
  Scheduled: 'bg-violet-50 text-violet-800 border-violet-200',
  Paid: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Free: 'bg-sky-50 text-sky-800 border-sky-200',
  'Fee Disabled / Free': 'bg-sky-50 text-sky-800 border-sky-200',
  'Payment Pending': 'bg-amber-50 text-amber-800 border-amber-200',
  Failed: 'bg-rose-50 text-rose-800 border-rose-200',
};

const DOT_STYLES: Record<string, string> = {
  'New Enquiry': 'bg-blue-500',
  Contacted: 'bg-purple-500',
  Pending: 'bg-amber-500',
  'Under Review': 'bg-sky-500',
  'Interview Scheduled': 'bg-indigo-500',
  'Confirmed / Enrolled': 'bg-emerald-500',
  Approved: 'bg-emerald-500',
  Rejected: 'bg-rose-500',
  Published: 'bg-emerald-500',
  Draft: 'bg-slate-400',
  Scheduled: 'bg-violet-500',
  Paid: 'bg-emerald-500',
  Free: 'bg-sky-500',
  'Fee Disabled / Free': 'bg-sky-500',
  'Payment Pending': 'bg-amber-500',
  Failed: 'bg-rose-500',
};

export type PaymentBucket = 'Paid' | 'Pending' | 'Free';

export function getPaymentBucket(payment?: Admission['payment'] | null): PaymentBucket {
  if (!payment) return 'Pending';
  if (
    payment.status === 'Free' ||
    payment.status === 'Free / Waived' ||
    payment.method === 'Waived' ||
    payment.method === 'No Fee Required' ||
    (payment.amount === 0 && payment.status !== 'Pending')
  ) {
    return 'Free';
  }
  if (payment.status === 'Paid') return 'Paid';
  return 'Pending';
}

export function PaymentBadge({
  payment,
  compact = false,
}: {
  payment?: Admission['payment'] | null;
  compact?: boolean;
}) {
  const bucket = getPaymentBucket(payment);
  const amount = payment?.amount || 0;

  if (bucket === 'Free') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10.5px] font-semibold text-sky-800 whitespace-nowrap">
        <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
        {compact ? 'Fee Free' : 'Fee Disabled / Free'}
      </span>
    );
  }
  if (bucket === 'Pending' && payment?.status === 'Verification Pending') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-2 py-0.5 text-[10.5px] font-semibold text-orange-800 whitespace-nowrap">
        <span className="h-1.5 w-1.5 rounded-full bg-orange-500" />
        {compact ? 'Fee to verify' : 'Payment reported — verify'}{amount > 0 ? ` · ₹${amount}` : ''}
      </span>
    );
  }
  if (payment?.status === 'Partially Paid') {
    const paid = payment.amountPaid ?? 0;
    const due = payment.balanceDue ?? Math.max(0, amount - paid);
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[10.5px] font-semibold text-violet-800 whitespace-nowrap">
        <span className="h-1.5 w-1.5 rounded-full bg-violet-500" />
        {compact ? `Part paid · ₹${due} due` : `Partly paid ₹${paid} · ₹${due} due`}
      </span>
    );
  }
  if (bucket === 'Paid') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-800 whitespace-nowrap">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        Paid{amount > 0 ? ` · ₹${amount}` : ''}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800 whitespace-nowrap">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
      Payment Pending{amount > 0 ? ` · ₹${amount}` : ''}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const cls = STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  const dot = DOT_STYLES[status] || 'bg-slate-400';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${cls}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {status}
    </span>
  );
}
