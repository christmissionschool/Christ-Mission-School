import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  IndianRupee,
  KeyRound,
  Loader2,
  Lock,
  PlugZap,
  QrCode,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Webhook,
  XCircle,
} from 'lucide-react';
import type {
  ConvenienceFeeBearer,
  ConvenienceFeeType,
  GatewayTestResult,
  PaymentGatewayConfigView,
  PaymentGatewayUpdatePayload,
} from '../types';
import { gatewayApi } from '../services/api';
import { useToast } from '../context/ToastContext';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { TableSkeleton } from '../components/ui/Skeletons';
import { GatewayLogo } from '../components/payment-gateway/GatewayLogo';

function formatTimestamp(iso: string | null) {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function PaymentGatewayConfigPage() {
  const { gatewayId } = useParams<{ gatewayId: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();

  const [loading, setLoading] = useState(true);
  const [gateway, setGateway] = useState<PaymentGatewayConfigView | null>(null);
  const [encryptionAlgo, setEncryptionAlgo] = useState('AES-256-GCM');
  const [encryptionSource, setEncryptionSource] = useState<'env' | 'local-keystore'>('local-keystore');

  // Form state
  const [displayName, setDisplayName] = useState('');
  const [isTestMode, setIsTestMode] = useState(true);
  const [credValues, setCredValues] = useState<Record<string, string>>({});
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [webhookSecret, setWebhookSecret] = useState('');
  const [showWebhookSecret, setShowWebhookSecret] = useState(false);

  // Fee & convenience charge state
  const [feeBearer, setFeeBearer] = useState<ConvenienceFeeBearer>('SCHOOL');
  const [feeType, setFeeType] = useState<ConvenienceFeeType>('PERCENT');
  const [feePercent, setFeePercent] = useState<number>(2);
  const [feeFlat, setFeeFlat] = useState<number>(0);
  const [sampleBase, setSampleBase] = useState<number>(500);

  // Custom / Manual UPI state
  const [upiId, setUpiId] = useState('');
  const [payeeName, setPayeeName] = useState('');
  const [qrImageUrl, setQrImageUrl] = useState('');
  const [requireUtr, setRequireUtr] = useState(true);
  const [instructions, setInstructions] = useState('');

  // Status & action states
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [switchingRole, setSwitchingRole] = useState(false);
  const [testResult, setTestResult] = useState<GatewayTestResult | null>(null);
  const [confirmLiveModal, setConfirmLiveModal] = useState(false);
  const [confirmDeleteModal, setConfirmDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [formError, setFormError] = useState('');

  const hydrateFromGateway = useCallback((gw: PaymentGatewayConfigView) => {
    setGateway(gw);
    setDisplayName(gw.displayName);
    setIsTestMode(gw.isTestMode);
    const initCreds: Record<string, string> = {};
    gw.credentialFields.forEach((f) => {
      initCreds[f.key] = f.secret ? '' : f.value || '';
    });
    setCredValues(initCreds);
    setRevealed({});
    setWebhookSecret('');
    setShowWebhookSecret(false);

    setFeeBearer(gw.convenienceFeeBearer);
    setFeeType(gw.convenienceFeeType);
    setFeePercent(gw.convenienceFeePercent);
    setFeeFlat(gw.convenienceFeeFlat);

    setUpiId(gw.customMeta?.upiId || '');
    setPayeeName(gw.customMeta?.payeeName || 'Christ Mission School, Purnea');
    setQrImageUrl(gw.customMeta?.qrImageUrl || '');
    setRequireUtr(gw.customMeta?.requireUtr !== false);
    setInstructions(gw.customMeta?.instructions || '');
    setFormError('');
  }, []);

  const loadGateway = useCallback(async () => {
    setLoading(true);
    try {
      const dash = await gatewayApi.list();
      setEncryptionAlgo(dash.encryptionAlgorithm);
      setEncryptionSource(dash.encryptionKeySource);
      const target =
        dash.gateways.find((g) => g.id === gatewayId || g.providerName === gatewayId) || null;
      if (target) {
        hydrateFromGateway(target);
      } else {
        setGateway(null);
      }
    } catch (err) {
      notify(
        'Failed to load gateway',
        err instanceof Error ? err.message : 'Please return to integrations and retry.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [gatewayId, hydrateFromGateway, notify]);

  useEffect(() => {
    void loadGateway();
  }, [loadGateway]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto space-y-6">
        <TableSkeleton rows={6} />
      </div>
    );
  }

  if (!gateway) {
    return (
      <div className="max-w-3xl mx-auto rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h2 className="font-display text-2xl font-bold text-[#1E3A5F]">Payment Gateway Not Found</h2>
        <p className="text-sm text-slate-500">
          The gateway configuration you requested does not exist or may have been deleted.
        </p>
        <Link
          to="/payment-gateway"
          className="inline-flex items-center gap-2 rounded-xl bg-[#1E3A5F] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#142845] transition"
        >
          <ArrowLeft className="h-4 w-4 text-[#D4AF37]" />
          Back to Integrations
        </Link>
      </div>
    );
  }

  const isManualUpi = gateway.providerName === 'manual_upi' || gateway.isCustom;
  const switchingToLive = gateway.isTestMode && !isTestMode && !isManualUpi;

  function buildPayload(): PaymentGatewayUpdatePayload {
    const payload: PaymentGatewayUpdatePayload = {
      isTestMode: isManualUpi ? false : isTestMode,
      convenienceFeeBearer: feeBearer,
      convenienceFeeType: feeType,
      convenienceFeePercent: feePercent,
      convenienceFeeFlat: feeFlat,
    };
    if (isManualUpi) {
      payload.displayName = displayName.trim() || gateway!.displayName;
      payload.customMeta = {
        upiId: upiId.trim(),
        payeeName: payeeName.trim() || 'Christ Mission School, Purnea',
        qrImageUrl: qrImageUrl.trim(),
        requireUtr,
        instructions: instructions.trim(),
      };
    } else {
      payload.credentials = { ...credValues };
      if (webhookSecret.trim()) {
        payload.webhookSecret = webhookSecret.trim();
      }
    }
    return payload;
  }

  function validateForm(): string | null {
    if (isManualUpi) {
      if (!displayName.trim()) return 'Gateway display name is required.';
      if (!/^[\w.\-]{2,}@[A-Za-z0-9.\-]{2,}$/.test(upiId.trim())) {
        return 'Enter a valid UPI ID (e.g. cmsmirganj@sbi).';
      }
      return null;
    }
    for (const f of gateway!.credentialFields) {
      if (!f.required) continue;
      const typed = (credValues[f.key] || '').trim();
      if (!typed && !f.isSet) {
        return `${f.label} is required.`;
      }
    }
    if (feeBearer === 'USER' && feeType === 'PERCENT' && (feePercent < 0 || feePercent > 25)) {
      return 'Convenience fee percentage must be between 0% and 25%.';
    }
    return null;
  }

  async function executeSave() {
    if (!gateway) return;
    setSaving(true);
    setFormError('');
    try {
      const res = await gatewayApi.update(gateway.id, buildPayload());
      hydrateFromGateway(res.gateway);
      notify(
        `${res.gateway.displayName} Saved`,
        res.changes.length > 0
          ? `Encrypted & logged to Audit Trail (${res.changes.join(', ')}).`
          : 'Configuration is up to date.',
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save gateway settings.';
      setFormError(msg);
      notify('Save Failed', msg, 'error');
    } finally {
      setSaving(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const err = validateForm();
    if (err) {
      setFormError(err);
      return;
    }
    if (switchingToLive) {
      setConfirmLiveModal(true);
      return;
    }
    void executeSave();
  }

  async function handleTestConnection() {
    if (!gateway) return;
    setTesting(true);
    setTestResult(null);
    setFormError('');
    try {
      const result = await gatewayApi.testConnection(gateway.id, buildPayload());
      setTestResult(result);
      notify(
        result.ok ? 'Connection Verified!' : 'Connection Check Failed',
        result.summary ||
          (result.ok
            ? `${gateway.displayName} credentials verified successfully.`
            : 'Please review the diagnostic checks.'),
        result.ok ? 'success' : 'error'
      );
      // Update lastTest metadata without overwriting unsaved typed form fields
      setGateway((prev) =>
        prev
          ? {
              ...prev,
              lastTestAt: result.testedAt || new Date().toISOString(),
              lastTestOk: result.ok,
              lastTestMessage: result.summary || '',
            }
          : prev
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not run connection test.';
      notify('Test Connection Error', msg, 'error');
    } finally {
      setTesting(false);
    }
  }

  async function handleTogglePrimary() {
    if (!gateway) return;
    const nextActive = !gateway.isActive;
    if (nextActive && !gateway.configured) {
      setFormError(`Save valid credentials for ${gateway.displayName} first before activating it.`);
      notify('Save Credentials First', 'Save your configuration before setting this gateway as active.', 'warning');
      return;
    }
    setSwitchingRole(true);
    try {
      const res = await gatewayApi.setActive(gateway.id, nextActive);
      setGateway(res.gateway);
      notify(
        nextActive ? `${res.gateway.displayName} Activated` : `${res.gateway.displayName} Deactivated`,
        nextActive
          ? 'This gateway is now the primary active checkout gateway.'
          : 'This gateway is no longer active.',
        nextActive ? 'success' : 'info'
      );
    } catch (err) {
      notify('Action Failed', err instanceof Error ? err.message : 'Try again.', 'error');
    } finally {
      setSwitchingRole(false);
    }
  }

  async function handleToggleFallback() {
    if (!gateway) return;
    const nextFallback = !gateway.isFallback;
    setSwitchingRole(true);
    try {
      const res = await gatewayApi.setFallback(gateway.id, nextFallback);
      setGateway(res.gateway);
      notify(
        nextFallback ? 'Set as Secondary Fallback' : 'Fallback Cleared',
        nextFallback
          ? `${res.gateway.displayName} will handle automatic failover if the primary gateway fails.`
          : `${res.gateway.displayName} is no longer set as fallback.`,
        nextFallback ? 'success' : 'info'
      );
    } catch (err) {
      notify('Action Failed', err instanceof Error ? err.message : 'Try again.', 'error');
    } finally {
      setSwitchingRole(false);
    }
  }

  async function handleDeleteCustom() {
    if (!gateway) return;
    setDeleting(true);
    try {
      await gatewayApi.removeCustom(gateway.id);
      notify('Custom Gateway Deleted', `Removed ${gateway.displayName}.`, 'info');
      navigate('/payment-gateway', { replace: true });
    } catch (err) {
      notify('Delete Blocked', err instanceof Error ? err.message : 'Unable to delete gateway.', 'error');
    } finally {
      setDeleting(false);
    }
  }

  function copyWebhookUrl() {
    if (!gateway) return;
    navigator.clipboard.writeText(gateway.webhookUrl);
    setCopiedWebhook(true);
    notify('Webhook URL Copied', 'Paste this endpoint into your payment gateway dashboard.', 'info');
    setTimeout(() => setCopiedWebhook(false), 2000);
  }

  // Live Convenience Fee Calculator Preview
  const sampleFee =
    feeBearer === 'USER'
      ? feeType === 'FLAT'
        ? Math.max(0, feeFlat)
        : Math.round(((sampleBase * Math.max(0, feePercent)) / 100) * 100) / 100
      : 0;
  const sampleTotal = sampleBase + sampleFee;

  return (
    <form onSubmit={handleSubmit} className="max-w-7xl mx-auto space-y-6 pb-8">
      {/* 1. Full-Page Top Breadcrumbs, Back Button & Gateway Identity Header */}
      <section className="rounded-2xl border border-[#1E3A5F]/15 bg-white shadow-xs overflow-hidden">
        {/* Top Breadcrumb & Back Navigation Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/80 px-5 py-3">
          <nav aria-label="Gateway breadcrumb" className="flex items-center gap-1.5 text-xs">
            <Link
              to="/payment-gateway"
              className="font-semibold text-[#1E3A5F] hover:underline"
            >
              Payment Gateways
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
            <span className="font-semibold text-slate-600">Configure {gateway.displayName}</span>
          </nav>

          <Link
            to="/payment-gateway"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-[#1E3A5F] hover:border-[#1E3A5F] hover:bg-[#1E3A5F] hover:text-white transition shadow-2xs"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Integrations
          </Link>
        </div>

        {/* Gateway Title Banner */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 px-6 py-5 bg-gradient-to-r from-[#1E3A5F] via-[#22446F] to-[#162E4E] text-white">
          <div className="flex items-center gap-4 min-w-0">
            <GatewayLogo providerName={gateway.providerName} size="lg" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-white truncate">
                  Configure {gateway.displayName}
                </h2>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold border ${
                    gateway.status === 'Active'
                      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                      : gateway.status === 'Configured'
                        ? 'bg-sky-400/20 text-sky-100 border-sky-300/35'
                        : 'bg-white/15 text-white/80 border-white/20'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      gateway.status === 'Active'
                        ? 'bg-emerald-400'
                        : gateway.status === 'Configured'
                          ? 'bg-sky-300'
                          : 'bg-white/60'
                    }`}
                  />
                  {gateway.status}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold border ${
                    isManualUpi
                      ? 'bg-[#D4AF37]/20 text-[#F6DF8F] border-[#D4AF37]/40'
                      : isTestMode
                        ? 'bg-amber-400/20 text-amber-200 border-amber-300/40'
                        : 'bg-rose-500/25 text-rose-100 border-rose-300/45'
                  }`}
                >
                  {isManualUpi
                    ? 'Direct UPI / QR'
                    : isTestMode
                      ? 'Sandbox / Test Mode'
                      : 'Live / Production Mode'}
                </span>
                {gateway.isFallback && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#D4AF37] px-2.5 py-0.5 text-[10px] font-extrabold text-[#142845]">
                    <Sparkles className="h-3 w-3" /> Secondary Fallback
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs sm:text-sm text-white/80">{gateway.tagline}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 text-[11px]">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 border border-white/15 px-3 py-1.5 text-white/90 font-semibold">
              <Lock className="h-3.5 w-3.5 text-emerald-300" />
              {encryptionAlgo} Encrypted
            </span>
          </div>
        </div>
      </section>

      {formError && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 flex items-center gap-2"
        >
          <XCircle className="h-4 w-4 shrink-0" />
          {formError}
        </div>
      )}

      {/* 2. Structured 2-Column Workspace Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (7 cols): Environment, API Credentials / UPI, Webhook URL */}
        <div className="xl:col-span-7 space-y-6">
          {/* Environment Mode Card (for API Gateways) */}
          {!isManualUpi && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#1E3A5F]">1. Environment Mode</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Test safely in Sandbox Mode before switching to Live Production payments.
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-[11px] font-bold border ${
                    isTestMode
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}
                >
                  {isTestMode ? 'Sandbox / Test' : 'Live / Production'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setIsTestMode(true)}
                  className={`rounded-xl border p-4 text-left transition ${
                    isTestMode
                      ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white shadow-sm'
                      : 'border-slate-200 bg-slate-50/50 text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <p className="text-xs font-bold">Test / Sandbox Mode</p>
                  <p className={`text-[11px] mt-1 ${isTestMode ? 'text-white/75' : 'text-slate-500'}`}>
                    Simulate transactions with test cards and UPI IDs without real charges.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setIsTestMode(false)}
                  className={`rounded-xl border p-4 text-left transition ${
                    !isTestMode
                      ? 'border-rose-600 bg-rose-600 text-white shadow-sm'
                      : 'border-slate-200 bg-slate-50/50 text-slate-700 hover:border-rose-300'
                  }`}
                >
                  <p className="text-xs font-bold">Live / Production Mode</p>
                  <p className={`text-[11px] mt-1 ${!isTestMode ? 'text-rose-100' : 'text-slate-500'}`}>
                    Collects real tuition and admission fees from parents &amp; students.
                  </p>
                </button>
              </div>

              {!isTestMode && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                  <span>
                    Make sure you paste your <strong>Live Production</strong> keys below before saving in Live Mode.
                  </span>
                </div>
              )}
            </section>
          )}

          {/* API Credentials OR Manual UPI Form Card */}
          {isManualUpi ? (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 text-xs">
              <div className="flex items-center gap-2">
                <QrCode className="h-4 w-4 text-[#D4AF37]" />
                <h3 className="text-sm font-bold text-[#1E3A5F]">
                  1. Manual UPI &amp; School QR Configuration
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    Gateway Display Name *
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Christ Mission School UPI QR"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs font-semibold text-slate-900 focus:border-[#1E3A5F] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    Official School UPI ID (VPA) *
                  </label>
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="cmsmirganj@sbi"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 font-mono text-xs font-bold text-[#1E3A5F] focus:border-[#1E3A5F] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    Payee / Account Holder Name
                  </label>
                  <input
                    type="text"
                    value={payeeName}
                    onChange={(e) => setPayeeName(e.target.value)}
                    placeholder="Christ Mission School, Purnea"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs text-slate-900 focus:border-[#1E3A5F] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    Custom QR Code Image URL (optional)
                  </label>
                  <input
                    type="url"
                    value={qrImageUrl}
                    onChange={(e) => setQrImageUrl(e.target.value)}
                    placeholder="Leave blank to auto-generate UPI QR"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs text-slate-900 focus:border-[#1E3A5F] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={requireUtr}
                  onChange={(e) => setRequireUtr(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded accent-[#1E3A5F]"
                />
                <span>
                  <strong className="block text-slate-900">
                    Require 12-Digit UTR / Transaction Reference Verification
                  </strong>
                  <span className="text-[11px] text-slate-500">
                    Parents enter their bank UTR number after scanning the school QR so accounts staff can verify receipts cleanly.
                  </span>
                </span>
              </label>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Instructions Displayed on Checkout Screen
                </label>
                <textarea
                  rows={3}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Scan the QR with GPay, PhonePe, Paytm, or BHIM and submit your 12-digit UTR number."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs text-slate-900 focus:border-[#1E3A5F] focus:bg-white focus:outline-none"
                />
              </div>
            </section>
          ) : (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-[#D4AF37]" />
                  <h3 className="text-sm font-bold text-[#1E3A5F]">
                    2. API Credentials ({isTestMode ? 'Sandbox / Test' : 'Live / Production'})
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                  <Lock className="h-3.5 w-3.5" /> Secrets encrypted at rest
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {gateway.credentialFields.map((field) => {
                  const isShown = Boolean(revealed[field.key]);
                  const inputType = field.secret && !isShown ? 'password' : 'text';
                  return (
                    <div
                      key={field.key}
                      className={gateway.credentialFields.length === 3 && field.key === 'saltIndex' ? 'sm:col-span-2' : ''}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1.5">
                        <label
                          htmlFor={`cfg-${field.key}`}
                          className="font-semibold text-slate-700"
                        >
                          {field.label} {field.required && <span className="text-rose-500">*</span>}
                        </label>
                        {field.secret && field.isSet && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.2 text-[10px] font-semibold text-emerald-700">
                            <ShieldCheck className="h-3 w-3" /> {field.maskedValue || '••••••••'}
                          </span>
                        )}
                      </div>
                      <div className="relative">
                        <input
                          id={`cfg-${field.key}`}
                          type={inputType}
                          autoComplete="off"
                          value={credValues[field.key] ?? ''}
                          onChange={(e) =>
                            setCredValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                          }
                          placeholder={
                            field.secret && field.isSet
                              ? `${field.maskedValue || '••••••••'} — leave blank to keep`
                              : field.placeholder
                          }
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-3.5 pr-10 font-mono text-xs text-slate-900 focus:border-[#1E3A5F] focus:bg-white focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setRevealed((prev) => ({ ...prev, [field.key]: !prev[field.key] }))
                          }
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-700"
                          aria-label={isShown ? `Hide ${field.label}` : `Show ${field.label}`}
                          title={isShown ? 'Hide value' : 'Show value'}
                        >
                          {isShown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                      {field.hint && (
                        <p className="mt-1 text-[10.5px] text-slate-500">{field.hint}</p>
                      )}
                    </div>
                  );
                })}

                {/* Webhook Secret (Full width inside credentials grid) */}
                <div className="sm:col-span-2 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label htmlFor="cfg-webhook-secret" className="font-semibold text-slate-700">
                      Webhook Signing Secret
                    </label>
                    {gateway.hasWebhookSecret && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.2 text-[10px] font-semibold text-emerald-700">
                        <ShieldCheck className="h-3 w-3" /> Saved ({gateway.maskedWebhookSecret || '••••••••'})
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      id="cfg-webhook-secret"
                      type={showWebhookSecret ? 'text' : 'password'}
                      autoComplete="off"
                      value={webhookSecret}
                      onChange={(e) => setWebhookSecret(e.target.value)}
                      placeholder={
                        gateway.hasWebhookSecret
                          ? `${gateway.maskedWebhookSecret || '••••••••'} — leave blank to keep current`
                          : 'Enter Webhook Secret for HMAC-SHA256 signature verification'
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-3.5 pr-10 font-mono text-xs text-slate-900 focus:border-[#1E3A5F] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowWebhookSecret((s) => !s)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-700"
                      aria-label={showWebhookSecret ? 'Hide webhook secret' : 'Show webhook secret'}
                    >
                      {showWebhookSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <p className="mt-1 text-[10.5px] text-slate-500">
                    Raw saved secrets are never sent back to the browser. Type a new secret only when rotating keys.
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* Auto-Generated ERP Webhook URL Card */}
          {!isManualUpi && (
            <section className="rounded-2xl border border-[#1E3A5F]/20 bg-[#1E3A5F]/[0.03] p-5 space-y-3 text-xs">
              <div className="flex items-center gap-2">
                <Webhook className="h-4 w-4 text-[#D4AF37]" />
                <h3 className="text-sm font-bold text-[#1E3A5F]">
                  3. Auto-Generated ERP Webhook Endpoint
                </h3>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={gateway.webhookUrl}
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-xs font-semibold text-[#1E3A5F] select-all focus:outline-none"
                />
                <button
                  type="button"
                  onClick={copyWebhookUrl}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#142845] transition shrink-0"
                >
                  {copiedWebhook ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#D4AF37]" /> Copied URL
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-[#D4AF37]" /> Copy Webhook URL
                    </>
                  )}
                </button>
              </div>

              <div className="rounded-xl bg-white/80 border border-slate-200/80 p-3 text-[11.5px] text-slate-600 leading-relaxed">
                <strong className="text-[#1E3A5F]">Where to paste this URL:</strong>{' '}
                {gateway.webhookInstructions}
              </div>
            </section>
          )}
        </div>

        {/* RIGHT COLUMN (5 cols): Convenience Fee Policy, Routing Controls, Live Diagnostics */}
        <div className="xl:col-span-5 space-y-6">
          {/* Convenience Fee & Charges Policy Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 text-xs">
            <div className="flex items-center gap-2">
              <IndianRupee className="h-4 w-4 text-[#D4AF37]" />
              <h3 className="text-sm font-bold text-[#1E3A5F]">
                {isManualUpi ? '2.' : '4.'} Convenience Fee &amp; Charges
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setFeeBearer('SCHOOL')}
                className={`rounded-xl border p-3.5 text-left transition ${
                  feeBearer === 'SCHOOL'
                    ? 'border-[#1E3A5F] bg-[#1E3A5F]/5 ring-1 ring-[#1E3A5F]/20'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <p className="font-bold text-slate-900">School Bears Fee</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  ₹0 extra fee shown to parents.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setFeeBearer('USER')}
                className={`rounded-xl border p-3.5 text-left transition ${
                  feeBearer === 'USER'
                    ? 'border-[#1E3A5F] bg-[#1E3A5F]/5 ring-1 ring-[#1E3A5F]/20'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <p className="font-bold text-slate-900">Pass to Parent / Student</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Added automatically at checkout.
                </p>
              </button>
            </div>

            {feeBearer === 'USER' && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Fee Structure</label>
                  <select
                    value={feeType}
                    onChange={(e) => setFeeType(e.target.value as ConvenienceFeeType)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-[#1E3A5F] focus:outline-none"
                  >
                    <option value="PERCENT">Percentage (%)</option>
                    <option value="FLAT">Flat Fee (₹ INR)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {feeType === 'PERCENT' ? 'Percentage (%)' : 'Flat Amount (₹)'}
                  </label>
                  {feeType === 'PERCENT' ? (
                    <input
                      type="number"
                      step="0.05"
                      min={0}
                      max={25}
                      value={feePercent}
                      onChange={(e) => setFeePercent(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-[#1E3A5F] focus:border-[#1E3A5F] focus:outline-none"
                    />
                  ) : (
                    <input
                      type="number"
                      step="1"
                      min={0}
                      max={5000}
                      value={feeFlat}
                      onChange={(e) => setFeeFlat(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-[#1E3A5F] focus:border-[#1E3A5F] focus:outline-none"
                    />
                  )}
                </div>
              </div>
            )}

            {/* Live Fee Breakdown Calculator */}
            <div className="rounded-xl border border-[#D4AF37]/45 bg-[#FDF8E7]/75 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#1E3A5F]">Checkout Calculator Preview</span>
                <div className="flex items-center gap-1">
                  {[150, 500, 2500].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setSampleBase(amt)}
                      className={`rounded-md px-2 py-0.5 text-[10.5px] font-bold transition ${
                        sampleBase === amt
                          ? 'bg-[#1E3A5F] text-white'
                          : 'bg-white border border-slate-200 text-slate-600 hover:border-[#1E3A5F]/40'
                      }`}
                    >
                      ₹{amt}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>School Fee Amount</span>
                <span>₹{sampleBase.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Convenience Charge ({feeBearer === 'USER' ? 'Parent' : 'School'})</span>
                <span>₹{sampleFee.toFixed(2)}</span>
              </div>
              <div className="flex justify-between border-t border-[#D4AF37]/35 pt-1.5 font-bold text-[#1E3A5F]">
                <span>Total Charged to Parent</span>
                <span>₹{sampleTotal.toFixed(2)}</span>
              </div>
            </div>
          </section>

          {/* Gateway Routing & Activation Controls */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3.5 text-xs">
            <div className="flex items-center gap-2">
              <ArrowRightLeft className="h-4 w-4 text-[#D4AF37]" />
              <h3 className="text-sm font-bold text-[#1E3A5F]">Routing &amp; Status</h3>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <div>
                <p className="font-bold text-slate-900">Primary Active Gateway</p>
                <p className="text-[11px] text-slate-500">
                  Route live parent checkouts to {gateway.displayName}.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={gateway.isActive}
                disabled={switchingRole}
                onClick={handleTogglePrimary}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-50 ${
                  gateway.isActive ? 'bg-emerald-600' : 'bg-slate-300 hover:bg-slate-400'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                    gateway.isActive ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {!gateway.isActive && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div>
                  <p className="font-bold text-slate-900">Secondary Fallback Gateway</p>
                  <p className="text-[11px] text-slate-500">
                    Automatically take over if the primary gateway fails.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={gateway.isFallback}
                  disabled={switchingRole}
                  onClick={handleToggleFallback}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-50 ${
                    gateway.isFallback ? 'bg-[#1E3A5F]' : 'bg-slate-300 hover:bg-slate-400'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                      gateway.isFallback ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            )}

            <dl className="divide-y divide-slate-100 text-[11px] pt-1">
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Last Updated</dt>
                <dd className="font-semibold text-slate-800">
                  {formatTimestamp(gateway.updatedAt)}
                  {gateway.updatedBy ? ` · ${gateway.updatedBy}` : ''}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Last Connection Test</dt>
                <dd
                  className={`font-semibold ${
                    gateway.lastTestOk === true
                      ? 'text-emerald-700'
                      : gateway.lastTestOk === false
                        ? 'text-rose-600'
                        : 'text-slate-400'
                  }`}
                >
                  {gateway.lastTestOk === true
                    ? `Passed (${formatTimestamp(gateway.lastTestAt)})`
                    : gateway.lastTestOk === false
                      ? `Failed (${formatTimestamp(gateway.lastTestAt)})`
                      : 'Not tested yet'}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Keystore</dt>
                <dd className="font-medium text-slate-700">
                  {encryptionSource === 'env' ? 'PAYMENT_CONFIG_KEY (.env)' : 'Local AES-256 Keystore'}
                </dd>
              </div>
            </dl>

            {gateway.isCustom && gateway.id !== 'gw-manual-upi' && !gateway.isActive && (
              <div className="pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteModal(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:underline"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete Custom UPI Gateway
                </button>
              </div>
            )}
          </section>

          {/* Live Test Connection Diagnostics Panel */}
          {testResult && (
            <section
              className={`rounded-2xl border p-5 shadow-xs space-y-3 text-xs ${
                testResult.ok
                  ? 'border-emerald-200 bg-emerald-50/75'
                  : 'border-rose-200 bg-rose-50/75'
              }`}
            >
              <p
                className={`font-bold flex items-center gap-2 ${
                  testResult.ok ? 'text-emerald-900' : 'text-rose-900'
                }`}
              >
                {testResult.ok ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                ) : (
                  <XCircle className="h-4 w-4 text-rose-600 shrink-0" />
                )}
                {testResult.summary}
              </p>
              <ul className="space-y-2">
                {testResult.checks.map((c) => (
                  <li key={c.label} className="flex items-start gap-2 text-[11.5px] text-slate-700">
                    {c.ok ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 text-rose-600 shrink-0 mt-0.5" />
                    )}
                    <span>
                      <strong className="text-slate-900">{c.label}:</strong> {c.detail}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      {/* 3. Sticky Bottom Action Bar */}
      <div className="sticky bottom-0 z-10 rounded-2xl border border-slate-200 bg-white/95 px-5 py-3.5 shadow-lg backdrop-blur flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>
            Changes are AES-256 encrypted, logged to Audit Trail, and invalidate the checkout cache immediately.
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 ml-auto">
          <button
            type="button"
            disabled={testing || saving}
            onClick={handleTestConnection}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E3A5F]/25 bg-white px-4 py-2.5 text-xs font-bold text-[#1E3A5F] hover:bg-[#1E3A5F]/5 transition disabled:opacity-50"
          >
            {testing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <PlugZap className="h-3.5 w-3.5 text-[#D4AF37]" />
            )}
            {testing ? 'Testing Connection…' : 'Test Connection'}
          </button>

          <Link
            to="/payment-gateway"
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition"
          >
            Cancel
          </Link>

          <button
            type="submit"
            disabled={saving || testing}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#142845] shadow-sm transition disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5 text-[#D4AF37]" />
            )}
            {saving ? 'Encrypting & Saving…' : 'Save Changes'}
          </button>
        </div>
      </div>

      {/* Confirm Live Production Switch */}
      <ConfirmModal
        open={confirmLiveModal}
        title={`Switch ${gateway.displayName} to Live / Production Mode?`}
        description="Live Mode processes real monetary payments from parents and students. Verify that your production credentials and webhook endpoint are configured."
        confirmLabel="Yes, Switch to Live Mode"
        destructive
        busy={saving}
        onCancel={() => setConfirmLiveModal(false)}
        onConfirm={async () => {
          setConfirmLiveModal(false);
          await executeSave();
        }}
      />

      {/* Confirm Delete Custom Gateway */}
      <ConfirmModal
        open={confirmDeleteModal}
        title={`Delete "${gateway.displayName}"?`}
        description="This permanently removes this custom manual UPI gateway. Past fee receipts remain unaffected."
        confirmLabel="Delete Gateway"
        destructive
        busy={deleting}
        onCancel={() => setConfirmDeleteModal(false)}
        onConfirm={handleDeleteCustom}
      />
    </form>
  );
}
