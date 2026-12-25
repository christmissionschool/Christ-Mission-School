import React, { useState } from 'react';
import { Loader2, QrCode, ShieldCheck, X } from 'lucide-react';
import type { ConvenienceFeeBearer, PaymentGatewayDashboardData } from '../../types';
import { gatewayApi } from '../../services/api';
import { useToast } from '../../context/ToastContext';

interface CustomUpiModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (dashboard: PaymentGatewayDashboardData) => void;
}

export function CustomUpiModal({ open, onClose, onCreated }: CustomUpiModalProps) {
  const { notify } = useToast();
  const [displayName, setDisplayName] = useState('');
  const [upiId, setUpiId] = useState('');
  const [payeeName, setPayeeName] = useState('Christ Mission School, Purnea');
  const [qrImageUrl, setQrImageUrl] = useState('');
  const [requireUtr, setRequireUtr] = useState(true);
  const [instructions, setInstructions] = useState(
    'Scan the QR code with any UPI app (GPay, PhonePe, Paytm, BHIM) and enter your 12-digit UTR number.'
  );
  const [feeBearer, setFeeBearer] = useState<ConvenienceFeeBearer>('SCHOOL');
  const [setAsActive, setSetAsActive] = useState(false);
  const [setAsFallback, setSetAsFallback] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!displayName.trim()) {
      setError('Please enter a gateway name (e.g. CMS Campus UPI QR).');
      return;
    }
    if (!/^[\w.\-]{2,}@[A-Za-z0-9.\-]{2,}$/.test(upiId.trim())) {
      setError('Enter a valid UPI ID (e.g. schoolname@bank).');
      return;
    }

    setSaving(true);
    try {
      const res = await gatewayApi.createCustomUpi({
        displayName: displayName.trim(),
        upiId: upiId.trim(),
        payeeName: payeeName.trim() || 'Christ Mission School, Purnea',
        qrImageUrl: qrImageUrl.trim(),
        requireUtr,
        instructions: instructions.trim(),
        convenienceFeeBearer: feeBearer,
        setAsActive,
        setAsFallback: !setAsActive && setAsFallback,
      });
      onCreated(res.dashboard);
      notify(
        'Custom UPI Gateway Added',
        `"${res.gateway.displayName}" (${upiId.trim()}) is now ready in your integrations grid.`,
        'success'
      );
      setDisplayName('');
      setUpiId('');
      setQrImageUrl('');
      setSetAsActive(false);
      setSetAsFallback(false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add custom UPI gateway.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 bg-[#1E3A5F] text-white">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#F6DF8F]">
              <QrCode className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold">Add Custom / Manual UPI Gateway</h3>
              <p className="text-[11px] text-white/75">
                Zero-fee direct UPI QR &amp; VPA collection with UTR verification
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-white/80 hover:bg-white/10"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleCreate} className="p-5 space-y-4 text-xs max-h-[82vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Display Name *</label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. CMS SBI Direct UPI"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">School UPI ID (VPA) *</label>
              <input
                type="text"
                required
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="schoolname@bank"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono font-semibold focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Payee Name</label>
              <input
                type="text"
                value={payeeName}
                onChange={(e) => setPayeeName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">QR Code Image URL (optional)</label>
              <input
                type="url"
                value={qrImageUrl}
                onChange={(e) => setQrImageUrl(e.target.value)}
                placeholder="Leave blank for dynamic QR"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>
          </div>

          {/* Live QR Preview Strip */}
          <div className="flex items-center gap-3.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border-2 border-[#1E3A5F] bg-white p-1.5 overflow-hidden">
              {qrImageUrl.trim() ? (
                <img src={qrImageUrl} alt="Custom UPI QR" className="h-full w-full object-contain" />
              ) : (
                <QrCode className="h-10 w-10 text-[#1E3A5F]" />
              )}
            </div>
            <div className="min-w-0">
              <p className="font-bold text-[#1E3A5F] truncate">
                {payeeName || 'Christ Mission School, Purnea'}
              </p>
              <p className="font-mono text-[11px] text-slate-700 truncate">
                {upiId.trim() || 'your-school@upi'}
              </p>
              <p className="text-[10.5px] text-slate-500 mt-0.5">
                {requireUtr ? 'UTR / Transaction ID verification required' : 'UTR optional'}
              </p>
            </div>
          </div>

          <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={requireUtr}
              onChange={(e) => setRequireUtr(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-[#1E3A5F]"
            />
            <span>
              <strong className="block text-slate-900">Require UTR / Transaction Reference ID</strong>
              <span className="text-[11px] text-slate-500">
                Prompts parents for the 12-digit UTR after paying so admissions staff can verify receipts.
              </span>
            </span>
          </label>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Parent Checkout Instructions</label>
            <textarea
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={setAsActive}
                onChange={(e) => {
                  setSetAsActive(e.target.checked);
                  if (e.target.checked) setSetAsFallback(false);
                }}
                className="h-4 w-4 rounded accent-[#1E3A5F]"
              />
              Set as Primary Active Gateway
            </label>
            <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                disabled={setAsActive}
                checked={setAsFallback}
                onChange={(e) => setSetAsFallback(e.target.checked)}
                className="h-4 w-4 rounded accent-[#1E3A5F]"
              />
              Set as Fallback Gateway
            </label>
            <select
              value={feeBearer}
              onChange={(e) => setFeeBearer(e.target.value as ConvenienceFeeBearer)}
              className="ml-auto rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700"
              aria-label="Fee bearer"
            >
              <option value="SCHOOL">School Bears Fee (₹0)</option>
              <option value="USER">Pass Fee to Parent</option>
            </select>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> Instant live sync
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 py-2 font-bold text-white hover:bg-[#142845] disabled:opacity-50"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Add Custom UPI Gateway
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
