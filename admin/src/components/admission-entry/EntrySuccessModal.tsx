import { CheckCircle2, Download, Mail, MessageCircle, Plus, Printer, X } from 'lucide-react';
import type { Admission } from '../../types';
import { PaymentBadge } from '../ui/StatusBadge';
import { downloadAdmissionSlip, printAdmissionReceipt } from '../../lib/admissionReceipt';
import { useEscapeKey } from '../../lib/useEscapeKey';
import { useToast } from '../../context/ToastContext';
import { normalizeWhatsAppDigits, safeUrl } from '../../lib/sanitize';

interface Props {
  admission: Admission;
  onNewEntry: () => void;
  onClose: () => void;
}

/** Confirmation text for the family, shared by the WhatsApp and email buttons. */
export function confirmationMessage(a: Admission, origin: string) {
  const p = a.payment || ({} as Admission['payment']);
  const total = p.amountTotal ?? p.amount ?? 0;
  const lines = [
    'Christ Mission School, Purnea',
    `Dear Parent, the admission entry for ${a.student.fullName} (${a.student.classApplying}, Session ${a.sessionYear}) has been recorded.`,
    `Application ID: ${a.id}`,
    p.receiptNumber ? `Receipt No: ${p.receiptNumber}` : '',
    `Fee: ₹${total} · Paid: ₹${p.amountPaid ?? 0}${p.balanceDue ? ` · Balance due: ₹${p.balanceDue}` : ''}`,
    `Payment status: ${p.status}`,
    p.paymentLink ? `Pay online: ${p.paymentLink}` : '',
    `Track status: ${origin}/admission-status?id=${encodeURIComponent(a.id)}`,
    'Thank you.',
  ];
  return lines.filter(Boolean).join('\n');
}

export function EntrySuccessModal({ admission: a, onNewEntry, onClose }: Props) {
  const { notify } = useToast();
  useEscapeKey(true, onClose);
  const origin = window.location.origin;
  const p = a.payment;
  const message = confirmationMessage(a, origin);
  const waDigits = normalizeWhatsAppDigits(a.parent.phone);
  const whatsapp = waDigits ? `https://wa.me/${waDigits}?text=${encodeURIComponent(message)}` : '';
  const safePayLink = safeUrl(p.paymentLink, { allowHttp: true });
  const email = a.parent.email
    ? `mailto:${encodeURIComponent(a.parent.email)}?subject=${encodeURIComponent(`Admission ${a.id} — Christ Mission School`)}&body=${encodeURIComponent(message)}`
    : '';

  const popupBlocked = () => notify('Pop-up blocked', 'Allow pop-ups for this site to print or save the document.', 'warning');

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/50 p-3" role="dialog" aria-modal="true" aria-labelledby="entry-success-title">
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl overflow-hidden" data-testid="entry-success">
        <div className="relative bg-gradient-to-r from-[#1E3A5F] to-[#132744] px-5 py-5 text-white text-center">
          <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 rounded-lg p-1 text-white/70 hover:text-white">
            <X className="h-5 w-5" />
          </button>
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-300" />
          <h2 id="entry-success-title" className="mt-2 font-display text-xl font-bold">Admission Saved</h2>
          <p className="text-xs text-white/75">Recorded in Admission Monitoring{p.receiptNumber ? ' and the Payments ledger' : ''}.</p>
        </div>
        <div className="p-5 space-y-4">
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-slate-50 p-3">
              <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Admission ID</dt>
              <dd className="font-mono font-bold text-[#1E3A5F]">{a.id}</dd>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Receipt No.</dt>
              <dd className="font-mono font-bold text-[#1E3A5F]">{p.receiptNumber || '—'}</dd>
            </div>
            <div className="col-span-2 rounded-xl bg-slate-50 p-3">
              <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Student</dt>
              <dd className="font-semibold text-slate-900">
                {a.student.fullName} <span className="text-slate-500 font-normal">· {a.student.classApplying}</span>
              </dd>
            </div>
            <div className="col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3">
              <PaymentBadge payment={p} />
              <span className="text-xs text-slate-600">
                Paid ₹{p.amountPaid ?? 0} of ₹{p.amountTotal ?? p.amount}
                {p.balanceDue ? <b className="text-violet-700"> · ₹{p.balanceDue} due</b> : null}
              </span>
            </div>
          </dl>
          {safePayLink && (
            <p className="break-all rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] text-sky-900">
              Payment link: <a href={safePayLink} target="_blank" rel="noopener noreferrer" className="font-semibold underline">{safePayLink}</a>
            </p>
          )}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button type="button" onClick={() => printAdmissionReceipt(a) || popupBlocked()} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E3A5F] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#142845]">
              <Printer className="h-4 w-4 text-[#D4AF37]" /> Print Official Receipt
            </button>
            <button
              type="button"
              onClick={() => downloadAdmissionSlip(a, `${origin}/admission-status?id=${encodeURIComponent(a.id)}`) || popupBlocked()}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#1E3A5F] px-4 py-2.5 text-xs font-bold text-[#1E3A5F] hover:bg-slate-50"
            >
              <Download className="h-4 w-4" /> Download Admission Slip / PDF
            </button>
            {whatsapp ? (
              <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700">
                <MessageCircle className="h-4 w-4" /> Send via WhatsApp
              </a>
            ) : (
              <span className="inline-flex items-center justify-center rounded-xl border border-slate-200 px-4 py-2.5 text-[11px] text-slate-400">No valid mobile for WhatsApp</span>
            )}
            {email ? (
              <a href={email} className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50">
                <Mail className="h-4 w-4" /> Send via Email
              </a>
            ) : (
              <span className="inline-flex items-center justify-center rounded-xl border border-slate-200 px-4 py-2.5 text-[11px] text-slate-400">No email on record</span>
            )}
          </div>
          <button type="button" onClick={onNewEntry} className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-3 text-sm font-bold text-[#1E3A5F] hover:brightness-95" data-testid="new-entry">
            <Plus className="h-4 w-4" /> New Admission Entry
          </button>
        </div>
      </div>
    </div>
  );
}
