import React, { useRef, useState } from 'react';
import { Banknote, CheckCircle2, FileUp, Globe, Lock, Pencil, RefreshCw, X } from 'lucide-react';
import type { OnlinePaymentMode, OnlinePaymentStatus } from '../../types';

export interface EntryPaymentState {
  channel: 'Cash' | 'Online';
  discount: string;
  overrideEnabled: boolean;
  feeOverride: string;
  adjustmentReason: string;
  amountReceived: string;
  manualReceipt: boolean;
  receiptNumber: string;
  collectedAt: string;
  cashConfirmed: boolean;
  mode: OnlinePaymentMode;
  onlineStatus: OnlinePaymentStatus;
  transactionRef: string;
  paymentDate: string;
  proofDataUrl: string;
  proofFileName: string;
}

export const ONLINE_MODES: OnlinePaymentMode[] = [
  'UPI (GPay/PhonePe/Paytm)',
  'Bank Transfer (NEFT/IMPS)',
  'Card',
  'Payment Gateway Link',
];
export const ONLINE_STATUSES: OnlinePaymentStatus[] = ['Verified & Paid', 'Pending Verification', 'Generate Payment Link'];

export function localDateTime(d = new Date()) {
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
}

export function emptyPaymentState(): EntryPaymentState {
  return {
    channel: 'Cash',
    discount: '',
    overrideEnabled: false,
    feeOverride: '',
    adjustmentReason: '',
    amountReceived: '',
    manualReceipt: false,
    receiptNumber: '',
    collectedAt: localDateTime(),
    cashConfirmed: false,
    mode: 'UPI (GPay/PhonePe/Paytm)',
    onlineStatus: 'Verified & Paid',
    transactionRef: '',
    paymentDate: localDateTime().slice(0, 10),
    proofDataUrl: '',
    proofFileName: '',
  };
}

/** The money figures shown in the summary and checked before saving (the server recalculates them). */
export function computeTotals(feeBase: number, s: EntryPaymentState) {
  const discount = Math.max(0, Number(s.discount) || 0);
  const total = s.overrideEnabled && s.feeOverride !== '' ? Math.max(0, Number(s.feeOverride) || 0) : Math.max(0, feeBase - discount);
  let paid = 0;
  let status = 'Pending';
  if (s.channel === 'Cash') {
    paid = Math.max(0, Number(s.amountReceived) || 0);
  } else if (s.onlineStatus === 'Verified & Paid') {
    paid = s.amountReceived === '' ? total : Math.max(0, Number(s.amountReceived) || 0);
  }
  paid = Math.round(paid * 100) / 100;
  const balance = Math.max(0, Math.round((total - paid) * 100) / 100);
  if (total === 0) status = 'Free / Waived';
  else if (s.channel === 'Online' && s.onlineStatus === 'Pending Verification') status = 'Verification Pending';
  else if (s.channel === 'Online' && s.onlineStatus === 'Generate Payment Link') status = 'Payment Link';
  else if (paid >= total) status = 'Paid';
  else if (paid > 0) status = 'Partially Paid';
  return { discount, total, paid, balance, status, adjusted: total !== feeBase };
}

interface Props {
  feeBase: number;
  state: EntryPaymentState;
  onChange: (patch: Partial<EntryPaymentState>) => void;
  autoReceipt: string;
  onRefreshReceipt: () => void;
  receivedBy: string;
  errors: Record<string, string>;
}

const input =
  'w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm focus:border-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/15 disabled:bg-slate-50 disabled:text-slate-500';
const label = 'block text-[11px] font-semibold text-slate-700 mb-1';

function Err({ msg }: { msg?: string }) {
  return msg ? <p className="mt-1 text-[11px] font-medium text-rose-600">{msg}</p> : null;
}

export function EntryPaymentPanel({ feeBase, state, onChange, autoReceipt, onRefreshReceipt, receivedBy, errors }: Props) {
  const t = computeTotals(feeBase, state);
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [proofError, setProofError] = useState('');

  function takeProof(file?: File | null) {
    setProofError('');
    if (!file) return;
    if (!/^(image\/(png|jpe?g|webp)|application\/pdf)$/.test(file.type)) {
      setProofError('Only JPG, PNG, WEBP or PDF files.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setProofError('File must be under 5 MB.');
      return;
    }
    const fr = new FileReader();
    fr.onload = () => onChange({ proofDataUrl: String(fr.result), proofFileName: file.name });
    fr.onerror = () => setProofError('That file could not be read.');
    fr.readAsDataURL(file);
  }

  const needsRef = state.channel === 'Online' && state.onlineStatus !== 'Generate Payment Link';

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden" data-testid="entry-payment-panel">
      <div className="border-b border-slate-100 px-4 py-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#1E3A5F]">Payment & Confirmation</h3>
        <p className="text-[11px] text-slate-500">Admin only · recorded with your name</p>
      </div>
      <div className="p-4 space-y-4">
        {/* Segmented toggle */}
        <div role="tablist" aria-label="Payment type" className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
          {(['Cash', 'Online'] as const).map((c) => (
            <button
              key={c}
              type="button"
              role="tab"
              aria-selected={state.channel === c}
              onClick={() => onChange({ channel: c })}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-bold transition ${
                state.channel === c ? 'bg-[#1E3A5F] text-white shadow' : 'text-slate-600 hover:text-[#1E3A5F]'
              }`}
            >
              {c === 'Cash' ? <Banknote className="h-4 w-4" /> : <Globe className="h-4 w-4" />}
              {c} Payment
            </button>
          ))}
        </div>

        {/* Fee breakdown */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Admission / Registration Fee</span>
            <span className="font-semibold text-slate-900">₹{feeBase.toLocaleString('en-IN')}</span>
          </div>
          {!state.overrideEnabled && (
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="pe-discount" className="text-slate-600">Discount (₹)</label>
              <input
                id="pe-discount"
                type="number"
                min={0}
                max={feeBase}
                inputMode="decimal"
                value={state.discount}
                onChange={(e) => onChange({ discount: e.target.value })}
                placeholder="0"
                className="w-28 rounded-lg border border-slate-200 bg-white px-2 py-1 text-right text-sm"
              />
            </div>
          )}
          <label className="flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={state.overrideEnabled}
              onChange={(e) => onChange({ overrideEnabled: e.target.checked, feeOverride: e.target.checked ? String(feeBase) : '' })}
              className="accent-[#1E3A5F]"
            />
            <Pencil className="h-3 w-3" /> Override total fee
          </label>
          {state.overrideEnabled && (
            <input
              aria-label="Total fee override"
              type="number"
              min={0}
              inputMode="decimal"
              value={state.feeOverride}
              onChange={(e) => onChange({ feeOverride: e.target.value })}
              className={input}
            />
          )}
          <Err msg={errors.discount} />
          {t.adjusted && (
            <div>
              <input
                aria-label="Reason for fee change"
                value={state.adjustmentReason}
                onChange={(e) => onChange({ adjustmentReason: e.target.value })}
                placeholder="Reason for discount / change (required)"
                maxLength={200}
                className={input}
              />
              <Err msg={errors.adjustmentReason} />
            </div>
          )}
          <div className="flex items-center justify-between border-t border-slate-200 pt-2 font-bold text-[#1E3A5F]">
            <span>Total Fee</span>
            <span>₹{t.total.toLocaleString('en-IN')}</span>
          </div>
        </div>

        {state.channel === 'Cash' ? (
          <div className="space-y-3">
            <div>
              <label htmlFor="pe-amount" className={label}>Amount Received (₹)</label>
              <input
                id="pe-amount"
                type="number"
                min={0}
                max={t.total}
                inputMode="decimal"
                value={state.amountReceived}
                onChange={(e) => onChange({ amountReceived: e.target.value })}
                placeholder={`Full fee is ₹${t.total}`}
                className={input}
              />
              <Err msg={errors.amountReceived} />
              {t.paid > 0 && t.balance > 0 && (
                <p className="mt-1 text-[11px] font-semibold text-violet-700">Partial payment · Balance due ₹{t.balance.toLocaleString('en-IN')}</p>
              )}
            </div>
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="pe-receipt" className={label}>Receipt Number</label>
                <label className="mb-1 inline-flex items-center gap-1 text-[10px] text-slate-500 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={state.manualReceipt}
                    onChange={(e) => onChange({ manualReceipt: e.target.checked, receiptNumber: e.target.checked ? autoReceipt : '' })}
                    className="accent-[#1E3A5F]"
                  />
                  Use receipt book number
                </label>
              </div>
              <div className="flex gap-2">
                <input
                  id="pe-receipt"
                  value={state.manualReceipt ? state.receiptNumber : autoReceipt || 'Loading…'}
                  onChange={(e) => onChange({ receiptNumber: e.target.value.toUpperCase() })}
                  disabled={!state.manualReceipt}
                  maxLength={30}
                  className={`${input} font-mono`}
                />
                {!state.manualReceipt && (
                  <button type="button" onClick={onRefreshReceipt} title="Refresh next receipt number" className="rounded-lg border border-slate-200 px-2 text-slate-500 hover:text-[#1E3A5F]">
                    <RefreshCw className="h-4 w-4" />
                  </button>
                )}
              </div>
              <Err msg={errors.receiptNumber} />
              {!state.manualReceipt && <p className="mt-1 text-[10px] text-slate-400">Final number is confirmed when you save.</p>}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <div>
                <label className={label}>Received By</label>
                <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-sm text-slate-600">
                  <Lock className="h-3.5 w-3.5 text-slate-400" /> <span className="truncate">{receivedBy}</span>
                </div>
              </div>
              <div>
                <label htmlFor="pe-when" className={label}>Collection Date & Time</label>
                <input id="pe-when" type="datetime-local" value={state.collectedAt} max={localDateTime()} onChange={(e) => onChange({ collectedAt: e.target.value })} className={input} />
                <Err msg={errors.collectedAt} />
              </div>
            </div>
            <label className={`flex items-start gap-2 rounded-xl border p-3 text-[11.5px] cursor-pointer ${state.cashConfirmed ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-amber-300 bg-amber-50 text-amber-900'}`}>
              <input
                type="checkbox"
                checked={state.cashConfirmed}
                onChange={(e) => onChange({ cashConfirmed: e.target.checked })}
                className="mt-0.5 accent-[#1E3A5F]"
                data-testid="cash-confirm"
              />
              <span>I confirm that the above cash amount has been physically received and verified.</span>
            </label>
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <label htmlFor="pe-mode" className={label}>Payment Mode</label>
              <select id="pe-mode" value={state.mode} onChange={(e) => onChange({ mode: e.target.value as OnlinePaymentMode })} className={input}>
                {ONLINE_MODES.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </div>
            <div>
              <span className={label}>Payment Status</span>
              <div className="grid grid-cols-1 gap-1.5">
                {ONLINE_STATUSES.map((s) => (
                  <label
                    key={s}
                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                      state.onlineStatus === s ? 'border-[#1E3A5F] bg-[#1E3A5F]/5 text-[#1E3A5F]' : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <input type="radio" name="pe-online-status" checked={state.onlineStatus === s} onChange={() => onChange({ onlineStatus: s })} className="accent-[#1E3A5F]" />
                    {s}
                  </label>
                ))}
              </div>
            </div>
            {needsRef && (
              <div>
                <label htmlFor="pe-ref" className={label}>Transaction / UTR Reference ID *</label>
                <input
                  id="pe-ref"
                  value={state.transactionRef}
                  onChange={(e) => onChange({ transactionRef: e.target.value.replace(/\s+/g, '') })}
                  placeholder="e.g. 412345678901"
                  maxLength={40}
                  className={`${input} font-mono`}
                />
                <Err msg={errors.transactionRef} />
              </div>
            )}
            {state.onlineStatus === 'Verified & Paid' && (
              <div>
                <label htmlFor="pe-online-amt" className={label}>Amount Paid (₹)</label>
                <input id="pe-online-amt" type="number" min={1} max={t.total} value={state.amountReceived} placeholder={String(t.total)} onChange={(e) => onChange({ amountReceived: e.target.value })} className={input} />
                <Err msg={errors.amountReceived} />
              </div>
            )}
            {state.onlineStatus === 'Generate Payment Link' ? (
              <p className="rounded-lg bg-sky-50 border border-sky-200 px-3 py-2 text-[11px] text-sky-900">
                A secure payment page link for this application is created when you save. You can send it to the parent by WhatsApp or email.
              </p>
            ) : (
              <>
                <div>
                  <label htmlFor="pe-date" className={label}>Payment Date</label>
                  <input id="pe-date" type="date" value={state.paymentDate} max={localDateTime().slice(0, 10)} onChange={(e) => onChange({ paymentDate: e.target.value })} className={input} />
                  <Err msg={errors.paymentDate} />
                </div>
                <div>
                  <span className={label}>Payment Proof / Screenshot</span>
                  {state.proofDataUrl ? (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                      <span className="inline-flex min-w-0 items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4 shrink-0" /> <span className="truncate">{state.proofFileName}</span>
                      </span>
                      <button type="button" aria-label="Remove proof" onClick={() => onChange({ proofDataUrl: '', proofFileName: '' })} className="text-emerald-700 hover:text-rose-600">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => fileRef.current?.click()}
                      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && fileRef.current?.click()}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOver(true);
                      }}
                      onDragLeave={() => setDragOver(false)}
                      onDrop={(e: React.DragEvent) => {
                        e.preventDefault();
                        setDragOver(false);
                        takeProof(e.dataTransfer.files?.[0]);
                      }}
                      className={`flex flex-col items-center gap-1 rounded-xl border-2 border-dashed px-3 py-4 text-center text-[11px] cursor-pointer transition ${
                        dragOver ? 'border-[#1E3A5F] bg-[#1E3A5F]/5' : 'border-slate-300 bg-slate-50 text-slate-500 hover:border-[#1E3A5F]/50'
                      }`}
                    >
                      <FileUp className="h-5 w-5 text-[#1E3A5F]" />
                      Drag & drop or click · JPG, PNG, WEBP, PDF · max 5 MB
                    </div>
                  )}
                  <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,application/pdf" className="hidden" onChange={(e) => { takeProof(e.target.files?.[0]); e.target.value = ''; }} />
                  <Err msg={proofError} />
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
