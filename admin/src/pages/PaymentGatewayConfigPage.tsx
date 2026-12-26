import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  Globe,
  IndianRupee,
  KeyRound,
  Loader2,
  Lock,
  PlugZap,
  QrCode,
  Receipt,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Webhook,
  XCircle,
} from 'lucide-react';
import type {
  ConvenienceFeeBearer,
  ConvenienceFeeType,
  GatewayCurrency,
  GatewayErrorLogEntry,
  GatewayTestResult,
  PaymentGatewayConfigView,
  PaymentGatewayUpdatePayload,
  WebhookTestResult,
} from '../types';
import { gatewayApi } from '../services/api';
import { useToast } from '../context/ToastContext';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { TableSkeleton } from '../components/ui/Skeletons';
import { GatewayLogo } from '../components/payment-gateway/GatewayLogo';
import { copyText } from '../lib/clipboard';

const CURRENCY_OPTIONS: Array<{ code: GatewayCurrency; symbol: string; label: string }> = [
  { code: 'INR', symbol: '₹', label: 'INR (₹) — Indian Rupee' },
  { code: 'USD', symbol: '$', label: 'USD ($) — US Dollar' },
  { code: 'EUR', symbol: '€', label: 'EUR (€) — Euro' },
  { code: 'GBP', symbol: '£', label: 'GBP (£) — British Pound' },
];

function formatTimestamp(iso: string | null | undefined) {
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

function currencySymbol(code: GatewayCurrency): string {
  return CURRENCY_OPTIONS.find((c) => c.code === code)?.symbol || `${code} `;
}

export function PaymentGatewayConfigPage() {
  const { gatewayId } = useParams<{ gatewayId: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();

  const [loading, setLoading] = useState(true);
  const [gateway, setGateway] = useState<PaymentGatewayConfigView | null>(null);
  const [gatewayErrors, setGatewayErrors] = useState<GatewayErrorLogEntry[]>([]);
  const [encryptionAlgo, setEncryptionAlgo] = useState('AES-256-GCM');
  const [encryptionSource, setEncryptionSource] = useState<'env' | 'local-keystore'>('local-keystore');

  // Active environment mode & separate per-mode drafts (Test vs Live never clobber each other!)
  const [displayName, setDisplayName] = useState('');
  const [isTestMode, setIsTestMode] = useState(true);
  const [envCredDrafts, setEnvCredDrafts] = useState<{
    test: Record<string, string>;
    live: Record<string, string>;
  }>({ test: {}, live: {} });
  const [envWebhookDrafts, setEnvWebhookDrafts] = useState<{ test: string; live: string }>({
    test: '',
    live: '',
  });
  // Secure Replace Secret UX: tracks which saved secret fields the admin explicitly chose to replace
  const [replacingSecret, setReplacingSecret] = useState<Record<string, boolean>>({});
  const [revealedTyped, setRevealedTyped] = useState<Record<string, boolean>>({});

  // Fee, Currency & Auto-Receipt state
  const [currency, setCurrency] = useState<GatewayCurrency>('INR');
  const [autoGenerateReceipt, setAutoGenerateReceipt] = useState(true);
  const [feeBearer, setFeeBearer] = useState<ConvenienceFeeBearer>('SCHOOL');
  const [feeType, setFeeType] = useState<ConvenienceFeeType>('PERCENT');
  const [feePercentInput, setFeePercentInput] = useState<string>('2');
  const [feeFlatInput, setFeeFlatInput] = useState<string>('0');
  const [sampleBase, setSampleBase] = useState<number>(500);

  // Custom / Manual UPI state
  const [upiId, setUpiId] = useState('');
  const [payeeName, setPayeeName] = useState('');
  const [qrImageUrl, setQrImageUrl] = useState('');
  const [requireUtr, setRequireUtr] = useState(true);
  const [instructions, setInstructions] = useState('');

  // Webhook Tester & Custom Signature Verifier state
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [webhookResult, setWebhookResult] = useState<WebhookTestResult | null>(null);
  const [verifyUtilityOpen, setVerifyUtilityOpen] = useState(false);
  const [verifyPayload, setVerifyPayload] = useState('');
  const [verifySigHeader, setVerifySigHeader] = useState('');
  const [verifyTimestampHeader, setVerifyTimestampHeader] = useState('');

  // Per-gateway error log panel
  const [errorsExpanded, setErrorsExpanded] = useState(false);
  const [retryingErrorId, setRetryingErrorId] = useState<string | null>(null);

  // Action & modal states
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [switchingRole, setSwitchingRole] = useState(false);
  const [testResult, setTestResult] = useState<GatewayTestResult | null>(null);
  const [confirmLiveModal, setConfirmLiveModal] = useState(false);
  const [confirmDeleteModal, setConfirmDeleteModal] = useState(false);
  const [confirmLeaveModal, setConfirmLeaveModal] = useState(false);
  const [confirmDeactivateModal, setConfirmDeactivateModal] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [formError, setFormError] = useState('');

  const hydrateFromGateway = useCallback((gw: PaymentGatewayConfigView) => {
    setGateway(gw);
    setDisplayName(gw.displayName);
    setIsTestMode(gw.isTestMode);

    const buildInit = (mode: 'test' | 'live') => {
      const fields = gw.environments?.[mode]?.credentialFields || gw.credentialFields || [];
      const map: Record<string, string> = {};
      fields.forEach((f) => {
        map[f.key] = f.secret ? '' : f.value || '';
      });
      return map;
    };

    setEnvCredDrafts({
      test: buildInit('test'),
      live: buildInit('live'),
    });
    setEnvWebhookDrafts({ test: '', live: '' });
    setReplacingSecret({});
    setRevealedTyped({});

    setCurrency(gw.currency || 'INR');
    setAutoGenerateReceipt(gw.autoGenerateReceipt !== false);
    setFeeBearer(gw.convenienceFeeBearer);
    setFeeType(gw.convenienceFeeType);
    setFeePercentInput(String(gw.convenienceFeePercent ?? 0));
    setFeeFlatInput(String(gw.convenienceFeeFlat ?? 0));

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
        setGatewayErrors(
          (dash.recentErrors || []).filter((e) => e.providerName === target.providerName)
        );
      } else {
        setGateway(null);
      }
      setLoadError('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Please return to integrations and retry.';
      // A failed request is not the same as "this gateway does not exist": keep them apart
      setLoadError(msg);
      notify('Failed to load gateway', msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [gatewayId, hydrateFromGateway, notify]);

  useEffect(() => {
    void loadGateway();
  }, [loadGateway]);

  const activeModeKey: 'test' | 'live' = isTestMode ? 'test' : 'live';
  const isManualUpi = Boolean(gateway && (gateway.providerName === 'manual_upi' || gateway.isCustom));
  const activeEnvView = gateway?.environments?.[activeModeKey] || null;
  const currentFields = activeEnvView?.credentialFields || gateway?.credentialFields || [];
  const currentCredValues = envCredDrafts[activeModeKey];
  const currentWebhookDraft = envWebhookDrafts[activeModeKey];

  const feePercentNum = Number(feePercentInput);
  const feeFlatNum = Number(feeFlatInput);

  // Clean unsaved changes detection
  const isDirty = useMemo(() => {
    if (!gateway) return false;
    if (!isManualUpi && isTestMode !== gateway.isTestMode) return true;
    if (currency !== (gateway.currency || 'INR')) return true;
    if (autoGenerateReceipt !== (gateway.autoGenerateReceipt !== false)) return true;
    if (feeBearer !== gateway.convenienceFeeBearer) return true;
    if (feeType !== gateway.convenienceFeeType) return true;
    if (Number(feePercentInput || 0) !== Number(gateway.convenienceFeePercent || 0)) return true;
    if (Number(feeFlatInput || 0) !== Number(gateway.convenienceFeeFlat || 0)) return true;

    if (isManualUpi) {
      if (displayName.trim() !== gateway.displayName) return true;
      if (upiId.trim() !== (gateway.customMeta?.upiId || '')) return true;
      if (payeeName.trim() !== (gateway.customMeta?.payeeName || 'Christ Mission School, Purnea')) return true;
      if (qrImageUrl.trim() !== (gateway.customMeta?.qrImageUrl || '')) return true;
      if (requireUtr !== (gateway.customMeta?.requireUtr !== false)) return true;
      if (instructions.trim() !== (gateway.customMeta?.instructions || '')) return true;
      return false;
    }

    if (envWebhookDrafts.test.trim() || envWebhookDrafts.live.trim()) return true;
    for (const mode of ['test', 'live'] as const) {
      const fields = gateway.environments?.[mode]?.credentialFields || [];
      for (const f of fields) {
        const cur = (envCredDrafts[mode][f.key] || '').trim();
        if (f.secret) {
          if (cur) return true;
        } else if (cur !== (f.value || '').trim()) {
          return true;
        }
      }
    }
    return false;
  }, [
    gateway,
    isManualUpi,
    isTestMode,
    currency,
    autoGenerateReceipt,
    feeBearer,
    feeType,
    feePercentInput,
    feeFlatInput,
    displayName,
    upiId,
    payeeName,
    qrImageUrl,
    requireUtr,
    instructions,
    envCredDrafts,
    envWebhookDrafts,
  ]);

  // Warn browser tab unload if unsaved edits exist
  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto space-y-6">
        <TableSkeleton rows={6} />
      </div>
    );
  }

  if (!gateway && loadError) {
    return (
      <div className="max-w-3xl mx-auto rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h2 className="font-display text-2xl font-bold text-[#1E3A5F]">Gateway settings could not be loaded</h2>
        <p className="text-sm text-slate-500">{loadError}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => void loadGateway()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#1E3A5F] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#142845] transition"
          >
            Try Again
          </button>
          <Link
            to="/payment-gateway"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-bold text-[#1E3A5F] hover:bg-slate-50 transition"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Integrations
          </Link>
        </div>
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

  const switchingToLive = gateway.isTestMode && !isTestMode && !isManualUpi;
  const curSym = currencySymbol(currency);

  function handleNavigateBack() {
    if (isDirty) {
      setConfirmLeaveModal(true);
      return;
    }
    navigate('/payment-gateway');
  }

  function buildPayload(): PaymentGatewayUpdatePayload {
    const payload: PaymentGatewayUpdatePayload = {
      isTestMode: isManualUpi ? false : isTestMode,
      currency,
      autoGenerateReceipt,
      convenienceFeeBearer: feeBearer,
      convenienceFeeType: feeType,
      convenienceFeePercent: Number.isFinite(feePercentNum) ? feePercentNum : 0,
      convenienceFeeFlat: Number.isFinite(feeFlatNum) ? feeFlatNum : 0,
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
      payload.credentialMode = activeModeKey;
      payload.environments = {
        test: {
          credentials: { ...envCredDrafts.test },
          ...(envWebhookDrafts.test.trim() ? { webhookSecret: envWebhookDrafts.test.trim() } : {}),
        },
        live: {
          credentials: { ...envCredDrafts.live },
          ...(envWebhookDrafts.live.trim() ? { webhookSecret: envWebhookDrafts.live.trim() } : {}),
        },
      };
    }
    return payload;
  }

  function validateForm(): string | null {
    // Fee validation applies to BOTH Manual UPI and API gateways!
    if (feeBearer === 'USER' && feeType === 'PERCENT') {
      if (!Number.isFinite(feePercentNum) || feePercentNum < 0 || feePercentNum > 25) {
        return 'Convenience fee percentage must be between 0% and 25%.';
      }
    }
    if (feeBearer === 'USER' && feeType === 'FLAT') {
      if (!Number.isFinite(feeFlatNum) || feeFlatNum < 0 || feeFlatNum > 5000) {
        return `Flat convenience fee must be between ${curSym}0 and ${curSym}5,000.`;
      }
    }

    if (isManualUpi) {
      if (!displayName.trim()) return 'Gateway display name is required.';
      if (!/^[\w.\-]{2,}@[A-Za-z0-9.\-]{2,}$/.test(upiId.trim())) {
        return 'Enter a valid UPI ID (e.g. schoolname@bank).';
      }
      if (
        qrImageUrl.trim() &&
        !/^https:\/\/[^\s"'<>]+$/i.test(qrImageUrl.trim()) &&
        !/^\/uploads\/[\w.\-/]+$/.test(qrImageUrl.trim())
      ) {
        return 'QR Code Image URL must be an https:// link or an uploaded /uploads/… path.';
      }
      return null;
    }

    // Validate the currently active environment's credentials
    for (const f of currentFields) {
      const typed = (currentCredValues[f.key] || '').trim();
      if (f.required && !typed && !f.isSet) {
        return `${f.label} (${isTestMode ? 'Test' : 'Live'} mode) is required.`;
      }
      if (!f.secret && typed && /\s/.test(typed)) {
        return `${f.label} must not contain spaces.`;
      }
    }

    // Provider-specific environment prefix checks (Test vs Live guard)
    if (gateway!.providerName === 'razorpay') {
      const key = (currentCredValues.apiKey || '').trim();
      const want = isTestMode ? 'rzp_test_' : 'rzp_live_';
      if (key && !key.startsWith(want)) {
        return `Razorpay Key ID must start with "${want}" in ${isTestMode ? 'Test' : 'Live'} mode.`;
      }
    }
    if (gateway!.providerName === 'stripe') {
      const pk = (currentCredValues.publishableKey || '').trim();
      const sk = (currentCredValues.apiSecret || '').trim();
      const wantPk = isTestMode ? 'pk_test_' : 'pk_live_';
      const wantSk = isTestMode ? 'sk_test_' : 'sk_live_';
      if (pk && !pk.startsWith(wantPk)) {
        return `Stripe Publishable Key must start with "${wantPk}" in ${isTestMode ? 'Test' : 'Live'} mode.`;
      }
      if (sk && !sk.startsWith(wantSk) && !sk.startsWith(isTestMode ? 'rk_test_' : 'rk_live_')) {
        return `Stripe Secret Key must start with "${wantSk}" in ${isTestMode ? 'Test' : 'Live'} mode.`;
      }
    }
    if (gateway!.providerName === 'phonepe') {
      const idx = (currentCredValues.saltIndex || '').trim();
      if (idx && !/^\d+$/.test(idx)) {
        return 'PhonePe Salt Index must be a whole number (e.g. 1).';
      }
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
      setGatewayErrors(
        (res.dashboard.recentErrors || []).filter((e) => e.providerName === res.gateway.providerName)
      );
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
        result.ok ? (result.verifiedWithProvider ? 'Keys Accepted by Provider' : 'Checks Passed') : 'Connection Check Failed',
        `${result.summary || (result.ok ? 'All checks passed.' : 'Please review the diagnostic checks.')}${
          result.persisted === false ? ' This test used your unsaved changes, so the saved status was not changed. Save, then test again.' : ''
        }`,
        result.ok ? 'success' : 'error'
      );
      // The server keeps the saved status unchanged for tests of unsaved values: do not show a status it did not store
      if (result.persisted === false) return;
      setGateway((prev) => {
        if (!prev) return prev;
        const mode = isTestMode ? 'test' : 'live';
        const nextEnvs = {
          ...prev.environments,
          [mode]: {
            ...prev.environments[mode],
            lastTestAt: result.testedAt || new Date().toISOString(),
            lastTestOk: result.ok,
            lastTestMessage: result.summary || '',
          },
        };
        return {
          ...prev,
          environments: nextEnvs,
          lastTestAt: result.testedAt || new Date().toISOString(),
          lastTestOk: result.ok,
          lastTestMessage: result.summary || '',
        };
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not run connection test.';
      notify('Test Connection Error', msg, 'error');
    } finally {
      setTesting(false);
    }
  }

  async function handleRunWebhookTest(action: 'simulate' | 'verify') {
    if (!gateway) return;
    setTestingWebhook(true);
    setWebhookResult(null);
    try {
      const res = await gatewayApi.testWebhook(gateway.id, {
        action,
        isTestMode,
        draftWebhookSecret: currentWebhookDraft.trim() || undefined,
        draftSaltKey:
          gateway.providerName === 'phonepe' ? currentCredValues.apiSecret?.trim() || undefined : undefined,
        draftSaltIndex:
          gateway.providerName === 'phonepe' ? currentCredValues.saltIndex?.trim() || undefined : undefined,
        rawPayload: action === 'verify' ? verifyPayload : undefined,
        signatureHeader: action === 'verify' ? verifySigHeader : undefined,
        timestampHeader: action === 'verify' ? verifyTimestampHeader : undefined,
      });
      setWebhookResult(res);
      notify(
        res.ok ? 'Webhook Signature Verified' : 'Webhook Verification Failed',
        res.reason,
        res.ok ? 'success' : 'error'
      );
    } catch (err) {
      notify(
        'Webhook Test Error',
        err instanceof Error ? err.message : 'Could not verify webhook signature.',
        'error'
      );
    } finally {
      setTestingWebhook(false);
    }
  }

  function handleTogglePrimary() {
    if (!gateway || switchingRole) return;
    if (gateway.isActive && !isDirty) {
      setConfirmDeactivateModal(true);
      return;
    }
    void executeTogglePrimary();
  }

  async function executeTogglePrimary() {
    if (!gateway || switchingRole) return;
    if (isDirty) {
      setFormError('Save your unsaved configuration changes first before toggling gateway status.');
      notify('Unsaved Changes', 'Save your configuration changes before activating or deactivating.', 'warning');
      return;
    }
    const nextActive = !gateway.isActive;
    if (nextActive && !gateway.configured) {
      setFormError(`Save valid credentials for ${gateway.displayName} first before activating it.`);
      notify('Save Credentials First', 'Save your configuration before setting this gateway as active.', 'warning');
      return;
    }
    setSwitchingRole(true);
    try {
      const res = await gatewayApi.setActive(gateway.id, nextActive);
      hydrateFromGateway(res.gateway);
      notify(
        nextActive ? `${res.gateway.displayName} Activated` : `${res.gateway.displayName} Deactivated`,
        nextActive
          ? 'This gateway is now the default active checkout gateway.'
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
    if (!gateway || switchingRole) return;
    if (isDirty) {
      setFormError('Save your unsaved configuration changes first before updating fallback routing.');
      notify('Unsaved Changes', 'Save your changes before toggling fallback routing.', 'warning');
      return;
    }
    const nextFallback = !gateway.isFallback;
    setSwitchingRole(true);
    try {
      const res = await gatewayApi.setFallback(gateway.id, nextFallback);
      hydrateFromGateway(res.gateway);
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

  async function handleRetryError(entry: GatewayErrorLogEntry) {
    setRetryingErrorId(entry.id);
    try {
      const res = await gatewayApi.retryError(entry.id);
      const updatedGw = res.dashboard.gateways.find((g) => g.id === gateway?.id);
      if (updatedGw) setGateway(updatedGw);
      setGatewayErrors(
        (res.dashboard.recentErrors || []).filter((e) => e.providerName === gateway?.providerName)
      );
      notify(
        res.ok ? 'Re-verification Passed' : 'Still Failing',
        res.detail,
        res.ok ? 'success' : 'error'
      );
    } catch (err) {
      notify('Retry Failed', err instanceof Error ? err.message : 'Try again.', 'error');
    } finally {
      setRetryingErrorId(null);
    }
  }

  function copyWebhookUrl() {
    if (!gateway) return;
    void copyText(gateway.webhookUrl);
    setCopiedWebhook(true);
    notify('Webhook URL Copied', 'Paste this endpoint into your payment gateway dashboard.', 'info');
    setTimeout(() => setCopiedWebhook(false), 2000);
  }

  // Live Convenience Fee Calculator Preview
  const safePct = Number.isFinite(feePercentNum) ? Math.max(0, feePercentNum) : 0;
  const safeFlat = Number.isFinite(feeFlatNum) ? Math.max(0, feeFlatNum) : 0;
  const sampleFee =
    feeBearer === 'USER'
      ? feeType === 'FLAT'
        ? safeFlat
        : Math.round(((sampleBase * safePct) / 100) * 100) / 100
      : 0;
  const sampleTotal = sampleBase + sampleFee;
  const unresolvedGwErrors = gatewayErrors.filter((e) => !e.resolved).length;

  return (
    <form onSubmit={handleSubmit} className="max-w-7xl mx-auto space-y-6 pb-8">
      {/* 1. Full-Page Top Breadcrumbs, Back Button & Gateway Identity Header */}
      <section className="rounded-2xl border border-[#1E3A5F]/15 bg-white shadow-xs overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/80 px-5 py-3">
          <nav aria-label="Gateway breadcrumb" className="flex items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={handleNavigateBack}
              className="font-semibold text-[#1E3A5F] hover:underline"
            >
              Payment Gateways
            </button>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
            <span className="font-semibold text-slate-600">Configure {gateway.displayName}</span>
          </nav>

          <button
            type="button"
            onClick={handleNavigateBack}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-[#1E3A5F] hover:border-[#1E3A5F] hover:bg-[#1E3A5F] hover:text-white transition shadow-2xs"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Integrations
          </button>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 px-6 py-5 bg-gradient-to-r from-[#0F1E36] via-[#1E3A5F] to-[#162E4E] text-white">
          <div className="flex items-center gap-4 min-w-0">
            <GatewayLogo providerName={gateway.providerName} size="lg" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-white truncate">
                  Configure {gateway.displayName}
                </h2>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold border ${
                    gateway.connectionStatus === 'Connected'
                      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                      : gateway.connectionStatus === 'Error'
                        ? 'bg-rose-500/25 text-rose-100 border-rose-300/45'
                        : 'bg-white/15 text-white/80 border-white/20'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      gateway.connectionStatus === 'Connected'
                        ? 'bg-emerald-400'
                        : gateway.connectionStatus === 'Error'
                          ? 'bg-rose-400'
                          : 'bg-white/60'
                    }`}
                  />
                  {gateway.connectionStatus}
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
                      ? 'Test / Sandbox Mode'
                      : 'Live / Production Mode'}
                </span>
                {gateway.isActive && (
                  <span className="rounded-full bg-emerald-500 px-2.5 py-0.5 text-[10px] font-extrabold text-[#062117]">
                    Default Active
                  </span>
                )}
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
              {encryptionAlgo} Isolated Vaults
            </span>
          </div>
        </div>
      </section>

      {activeEnvView?.credentialsUnreadable && (
        <div role="alert" className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <p>
            <b>The saved {isTestMode ? 'Test' : 'Live'} keys can no longer be read.</b> The server's encryption key
            (PAYMENT_CONFIG_KEY) changed after they were saved. Restore the previous key on the server, or enter the keys
            and webhook secret again below and save.
          </p>
        </div>
      )}
      {gateway.providerName === 'razorpay' && (
        <div className="flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <p>
            <b>Parents see &ldquo;Pay Online&rdquo; on the payment page</b> when Razorpay is the primary or fallback gateway, its
            keys are saved for the current mode, and &ldquo;Razorpay / Cards&rdquo; is ON in Admission Form Editor &rarr; payment
            settings. In Test mode, payments are checked but never mark an application Paid. Turn on automatic capture in the
            Razorpay Dashboard and add the webhook below.
          </p>
        </div>
      )}
      {!isManualUpi && gateway.publicCheckoutConnected === false && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <p>
            <b>The website's payment page does not use {gateway.displayName} yet.</b> You can save and test keys here, but
            parents currently pay only by Manual UPI or at the school office, even if this gateway is active.
          </p>
        </div>
      )}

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
        {/* LEFT COLUMN (7 cols): Environment Mode, Separate Vault Credentials, Webhook & Signature Tester */}
        <div className="xl:col-span-7 space-y-6">
          {/* 1. Environment Mode Card with Separate Test & Live Vault Status */}
          {!isManualUpi && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#1E3A5F]">
                    1. Environment Mode (Isolated Test &amp; Live Vaults)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Sandbox and Live credentials are stored separately — switching modes never overwrites the other environment&apos;s keys.
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-[11px] font-bold border ${
                    isTestMode
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}
                >
                  Editing: {isTestMode ? 'Test / Sandbox' : 'Live / Production'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setIsTestMode(true);
                    setTestResult(null);
                    setWebhookResult(null);
                    setFormError('');
                  }}
                  className={`rounded-xl border p-4 text-left transition ${
                    isTestMode
                      ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white shadow-sm'
                      : 'border-slate-200 bg-slate-50/50 text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold">Test / Sandbox Mode</p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        gateway.environments.test.configured
                          ? isTestMode
                            ? 'bg-emerald-400/25 text-emerald-200'
                            : 'bg-emerald-100 text-emerald-800'
                          : isTestMode
                            ? 'bg-white/15 text-white/75'
                            : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {gateway.environments.test.configured ? 'Configured' : 'Empty'}
                    </span>
                  </div>
                  <p className={`text-[11px] mt-1 ${isTestMode ? 'text-white/75' : 'text-slate-500'}`}>
                    Simulate fee checkouts safely using sandbox keys without real bank charges.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsTestMode(false);
                    setTestResult(null);
                    setWebhookResult(null);
                    setFormError('');
                  }}
                  className={`rounded-xl border p-4 text-left transition ${
                    !isTestMode
                      ? 'border-rose-600 bg-rose-600 text-white shadow-sm'
                      : 'border-slate-200 bg-slate-50/50 text-slate-700 hover:border-rose-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold">Live / Production Mode</p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        gateway.environments.live.configured
                          ? !isTestMode
                            ? 'bg-white/20 text-white'
                            : 'bg-emerald-100 text-emerald-800'
                          : !isTestMode
                            ? 'bg-white/15 text-rose-100'
                            : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {gateway.environments.live.configured ? 'Configured' : 'Empty'}
                    </span>
                  </div>
                  <p className={`text-[11px] mt-1 ${!isTestMode ? 'text-rose-100' : 'text-slate-500'}`}>
                    Processes real monetary school fee &amp; admission payments from parents.
                  </p>
                </button>
              </div>

              {/* Prominent Live Environment Safety Warning Banner */}
              {!isTestMode && (
                <div className="rounded-xl border-2 border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900 flex items-start gap-2.5">
                  <ShieldAlert className="h-4.5 w-4.5 text-rose-600 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-bold">Live Production Warning — Real Charges Active</p>
                    <p className="text-[11.5px] text-rose-800 leading-relaxed">
                      You are configuring <strong>Live / Production</strong> credentials. Enter your production API keys and production Webhook Signing Secret below, then click <strong>Test Connection</strong> before saving.
                    </p>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* 2. API Credentials (Secure Replace-Secret Flow) OR Manual UPI Form */}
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
                    placeholder="schoolname@bank"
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
                    type="text"
                    value={qrImageUrl}
                    onChange={(e) => setQrImageUrl(e.target.value)}
                    placeholder="https://... or /uploads/... (blank for auto QR)"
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
                    2. {isTestMode ? 'Test / Sandbox' : 'Live / Production'} API Credentials
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                  <Lock className="h-3.5 w-3.5" /> Saved secrets are never sent to the browser
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {currentFields.map((field) => {
                  const stateKey = `${activeModeKey}:${field.key}`;
                  const isReplacing = Boolean(replacingSecret[stateKey]);
                  const isTypedShown = Boolean(revealedTyped[stateKey]);
                  const typedVal = currentCredValues[field.key] ?? '';

                  // Secret field with already-saved encrypted value -> locked masked display + explicit Replace flow
                  if (field.secret && field.isSet && !isReplacing) {
                    return (
                      <div key={field.key} className="space-y-1.5">
                        <label className="block font-semibold text-slate-700">
                          {field.label} {field.required && <span className="text-rose-500">*</span>}
                        </label>
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-2.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <Lock className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                            <span className="font-mono text-xs font-bold text-emerald-900 truncate">
                              {field.maskedValue || '••••••••'}
                            </span>
                            <span className="text-[10px] font-semibold text-emerald-700 hidden sm:inline">
                              Encrypted
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setReplacingSecret((prev) => ({ ...prev, [stateKey]: true }))
                            }
                            className="shrink-0 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-bold text-[#1E3A5F] hover:bg-[#1E3A5F] hover:text-white transition"
                          >
                            Replace
                          </button>
                        </div>
                        {field.hint && <p className="text-[10.5px] text-slate-500">{field.hint}</p>}
                      </div>
                    );
                  }

                  return (
                    <div
                      key={field.key}
                      className={
                        currentFields.length === 3 && field.key === 'saltIndex' ? 'sm:col-span-2' : ''
                      }
                    >
                      <div className="flex items-center justify-between gap-1 mb-1.5">
                        <label htmlFor={`cfg-${stateKey}`} className="font-semibold text-slate-700">
                          {field.label} {field.required && <span className="text-rose-500">*</span>}
                        </label>
                        {field.secret && field.isSet && isReplacing && (
                          <button
                            type="button"
                            onClick={() => {
                              setReplacingSecret((prev) => ({ ...prev, [stateKey]: false }));
                              setEnvCredDrafts((prev) => ({
                                ...prev,
                                [activeModeKey]: { ...prev[activeModeKey], [field.key]: '' },
                              }));
                            }}
                            className="text-[10.5px] font-semibold text-slate-500 hover:text-[#1E3A5F] hover:underline"
                          >
                            Keep existing secret
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <input
                          id={`cfg-${stateKey}`}
                          type={field.secret && !isTypedShown ? 'password' : 'text'}
                          autoComplete="new-password"
                          value={typedVal}
                          onChange={(e) =>
                            setEnvCredDrafts((prev) => ({
                              ...prev,
                              [activeModeKey]: {
                                ...prev[activeModeKey],
                                [field.key]: e.target.value,
                              },
                            }))
                          }
                          placeholder={
                            field.secret && field.isSet
                              ? `Enter new ${field.label} to rotate…`
                              : field.placeholder
                          }
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-3.5 pr-10 font-mono text-xs text-slate-900 focus:border-[#1E3A5F] focus:bg-white focus:outline-none"
                        />
                        {field.secret && (
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedTyped((prev) => ({
                                ...prev,
                                [stateKey]: !prev[stateKey],
                              }))
                            }
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-700"
                            aria-label={isTypedShown ? `Hide typed ${field.label}` : `Reveal typed ${field.label}`}
                            title={isTypedShown ? 'Hide typed value' : 'Show typed value'}
                          >
                            {isTypedShown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        )}
                      </div>
                      {field.hint && (
                        <p className="mt-1 text-[10.5px] text-slate-500">{field.hint}</p>
                      )}
                    </div>
                  );
                })}

                {/* Webhook Signing Secret — Secure Masked + Replace Flow */}
                <div className="sm:col-span-2 pt-3 border-t border-slate-100">
                  {(() => {
                    const whKey = `${activeModeKey}:webhookSecret`;
                    const whHasSaved = Boolean(activeEnvView?.hasWebhookSecret);
                    const whMasked = activeEnvView?.maskedWebhookSecret || '••••••••';
                    const isReplacingWh = Boolean(replacingSecret[whKey]);
                    const showTypedWh = Boolean(revealedTyped[whKey]);

                    if (whHasSaved && !isReplacingWh) {
                      return (
                        <div className="space-y-1.5">
                          <label className="block font-semibold text-slate-700">
                            Webhook Signing Secret ({isTestMode ? 'Test' : 'Live'})
                          </label>
                          <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-2.5">
                            <div className="flex items-center gap-2 min-w-0">
                              <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" />
                              <span className="font-mono text-xs font-bold text-emerald-900">
                                {whMasked}
                              </span>
                              <span className="text-[10.5px] text-emerald-700 font-medium">
                                Active ({gateway.webhookSignatureHeader})
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setReplacingSecret((prev) => ({ ...prev, [whKey]: true }))
                              }
                              className="shrink-0 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-bold text-[#1E3A5F] hover:bg-[#1E3A5F] hover:text-white transition"
                            >
                              Replace Secret
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <label htmlFor={`cfg-${whKey}`} className="font-semibold text-slate-700">
                            Webhook Signing Secret ({isTestMode ? 'Test' : 'Live'})
                          </label>
                          {whHasSaved && isReplacingWh && (
                            <button
                              type="button"
                              onClick={() => {
                                setReplacingSecret((prev) => ({ ...prev, [whKey]: false }));
                                setEnvWebhookDrafts((prev) => ({ ...prev, [activeModeKey]: '' }));
                              }}
                              className="text-[10.5px] font-semibold text-slate-500 hover:text-[#1E3A5F] hover:underline"
                            >
                              Keep existing secret
                            </button>
                          )}
                        </div>
                        <div className="relative">
                          <input
                            id={`cfg-${whKey}`}
                            type={showTypedWh ? 'text' : 'password'}
                            autoComplete="new-password"
                            value={currentWebhookDraft}
                            onChange={(e) =>
                              setEnvWebhookDrafts((prev) => ({
                                ...prev,
                                [activeModeKey]: e.target.value,
                              }))
                            }
                            placeholder={
                              whHasSaved
                                ? 'Enter new Webhook Signing Secret to rotate…'
                                : 'Paste Webhook Signing Secret for signature verification'
                            }
                            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-3.5 pr-10 font-mono text-xs text-slate-900 focus:border-[#1E3A5F] focus:bg-white focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedTyped((prev) => ({ ...prev, [whKey]: !prev[whKey] }))
                            }
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-700"
                            aria-label={showTypedWh ? 'Hide webhook secret' : 'Show webhook secret'}
                          >
                            {showTypedWh ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                        <p className="mt-1 text-[10.5px] text-slate-500">
                          Required to verify incoming server-to-server payment confirmations safely.
                        </p>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </section>
          )}

          {/* 3. Webhook URL, Event Checklist & Signature Verification Utility */}
          {!isManualUpi && (
            <section className="rounded-2xl border border-[#1E3A5F]/20 bg-white p-5 shadow-xs space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Webhook className="h-4 w-4 text-[#D4AF37]" />
                  <h3 className="text-sm font-bold text-[#1E3A5F]">
                    3. Webhook Endpoint, Events &amp; Signature Utility
                  </h3>
                </div>
                <span className="font-mono text-[10.5px] rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-slate-600">
                  Header: {gateway.webhookSignatureHeader}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={gateway.webhookUrl}
                  aria-label="ERP Webhook Endpoint URL"
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-xs font-semibold text-[#1E3A5F] select-all focus:outline-none"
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
                      <Copy className="h-3.5 w-3.5 text-[#D4AF37]" /> Copy URL
                    </>
                  )}
                </button>
              </div>

              <div className="rounded-xl bg-[#1E3A5F]/[0.03] border border-slate-200/80 p-3 text-[11.5px] text-slate-600 leading-relaxed">
                <strong className="text-[#1E3A5F]">Setup Guide:</strong> {gateway.webhookInstructions}
              </div>

              {/* Event Checklist Status */}
              {gateway.webhookEventChecklist.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Webhook Event Checklist
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {gateway.webhookEventChecklist.map((ev) => (
                      <div
                        key={ev.key}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                          ev.receivedCount > 0
                            ? 'border-emerald-200 bg-emerald-50/50'
                            : 'border-slate-200 bg-slate-50/60'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-mono text-[11px] font-bold text-slate-900 truncate">
                            {ev.key}
                          </p>
                          <p className="text-[10px] text-slate-500">
                            {ev.label} {ev.required ? '· Required' : '· Optional'}
                          </p>
                        </div>
                        {ev.receivedCount > 0 ? (
                          <span
                            title={`Last received: ${formatTimestamp(ev.lastReceivedAt)}`}
                            className="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800"
                          >
                            <CheckCircle2 className="h-3 w-3" /> {ev.receivedCount}×
                          </span>
                        ) : (
                          <span className="shrink-0 rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            Awaiting
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Test Webhook & Verify Custom Signature Controls */}
              <div className="pt-2 border-t border-slate-100 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={testingWebhook}
                    onClick={() => handleRunWebhookTest('simulate')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E3A5F]/25 bg-white px-3.5 py-2 text-xs font-bold text-[#1E3A5F] hover:bg-[#1E3A5F] hover:text-white transition disabled:opacity-50"
                  >
                    {testingWebhook ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Webhook className="h-3.5 w-3.5 text-[#D4AF37]" />
                    )}
                    Test Webhook Signature
                  </button>

                  <button
                    type="button"
                    onClick={() => setVerifyUtilityOpen((o) => !o)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
                  >
                    Verify Custom Payload
                    {verifyUtilityOpen ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                {verifyUtilityOpen && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2.5">
                    <p className="text-[11px] font-semibold text-slate-700">
                      Verify a raw webhook payload &amp; header against your {isTestMode ? 'Test' : 'Live'} signing secret:
                    </p>
                    <textarea
                      rows={3}
                      value={verifyPayload}
                      onChange={(e) => setVerifyPayload(e.target.value)}
                      placeholder='Paste exact raw JSON body e.g. {"event":"payment.captured",...}'
                      className="w-full rounded-xl border border-slate-200 bg-white p-2.5 font-mono text-[11px] focus:border-[#1E3A5F] focus:outline-none"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={verifySigHeader}
                        onChange={(e) => setVerifySigHeader(e.target.value)}
                        placeholder={`Paste ${gateway.webhookSignatureHeader} value`}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-[11px] focus:border-[#1E3A5F] focus:outline-none"
                      />
                      {gateway.providerName === 'cashfree' ? (
                        <input
                          type="text"
                          value={verifyTimestampHeader}
                          onChange={(e) => setVerifyTimestampHeader(e.target.value)}
                          placeholder="Paste x-webhook-timestamp header"
                          className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-[11px] focus:border-[#1E3A5F] focus:outline-none"
                        />
                      ) : (
                        <button
                          type="button"
                          disabled={testingWebhook || !verifyPayload.trim()}
                          onClick={() => handleRunWebhookTest('verify')}
                          className="rounded-xl bg-[#1E3A5F] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#142845] disabled:opacity-50"
                        >
                          Verify Signature
                        </button>
                      )}
                    </div>
                    {gateway.providerName === 'cashfree' && (
                      <button
                        type="button"
                        disabled={testingWebhook || !verifyPayload.trim()}
                        onClick={() => handleRunWebhookTest('verify')}
                        className="rounded-xl bg-[#1E3A5F] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#142845] disabled:opacity-50"
                      >
                        Verify Signature
                      </button>
                    )}
                  </div>
                )}

                {webhookResult && (
                  <div
                    className={`rounded-xl border p-3 text-xs flex items-start gap-2 ${
                      webhookResult.ok
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border-rose-200 bg-rose-50 text-rose-900'
                    }`}
                  >
                    {webhookResult.ok ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-bold">
                        {webhookResult.ok ? 'Signature Verified' : 'Signature Rejected'} ({webhookResult.mode} mode · {webhookResult.latencyMs}ms)
                      </p>
                      <p className="text-[11px]">{webhookResult.reason}</p>
                      {webhookResult.signaturePreview && (
                        <p className="font-mono text-[10.5px] opacity-80">
                          {webhookResult.headerName}: {webhookResult.signaturePreview}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>

        {/* RIGHT COLUMN (5 cols): Fees/Currency/Auto-Receipt, Routing Controls, Diagnostics, Gateway Errors */}
        <div className="xl:col-span-5 space-y-6">
          {/* 4. Convenience Fee, Currency & Auto-Receipt Policy Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 text-xs">
            <div className="flex items-center gap-2">
              <IndianRupee className="h-4 w-4 text-[#D4AF37]" />
              <h3 className="text-sm font-bold text-[#1E3A5F]">
                {isManualUpi ? '2.' : '4.'} Fees, Currency &amp; Auto-Receipt
              </h3>
            </div>

            {/* Currency & Auto-Receipt Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-3 border-b border-slate-100">
              <div>
                <label
                  htmlFor="cfg-currency"
                  className="flex items-center gap-1 font-semibold text-slate-700 mb-1"
                >
                  <Globe className="h-3.5 w-3.5 text-slate-400" /> Settlement Currency
                </label>
                <select
                  id="cfg-currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as GatewayCurrency)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-[#1E3A5F] focus:outline-none"
                >
                  {CURRENCY_OPTIONS.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoGenerateReceipt}
                  onChange={(e) => setAutoGenerateReceipt(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded accent-[#1E3A5F]"
                />
                <span>
                  <span className="font-bold text-slate-900 flex items-center gap-1">
                    <Receipt className="h-3.5 w-3.5 text-emerald-600" /> Auto-Generate Receipts
                  </span>
                  <span className="block text-[10.5px] text-slate-500 mt-0.5">
                    Issue CMS-RCPT number automatically on verified payment.
                  </span>
                </span>
              </label>
            </div>

            {/* Convenience Fee Bearer */}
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
                  {curSym}0 extra fee shown to parents.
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
                    <option value="FLAT">Flat Fee ({curSym} {currency})</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {feeType === 'PERCENT' ? 'Percentage (0–25%)' : `Flat Amount (${curSym})`}
                  </label>
                  {feeType === 'PERCENT' ? (
                    <input
                      type="number"
                      step="0.05"
                      min={0}
                      max={25}
                      value={feePercentInput}
                      onChange={(e) => setFeePercentInput(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-[#1E3A5F] focus:border-[#1E3A5F] focus:outline-none"
                    />
                  ) : (
                    <input
                      type="number"
                      step="1"
                      min={0}
                      max={5000}
                      value={feeFlatInput}
                      onChange={(e) => setFeeFlatInput(e.target.value)}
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
                      {curSym}
                      {amt}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>School Fee Amount</span>
                <span>
                  {curSym}
                  {sampleBase.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Convenience Charge ({feeBearer === 'USER' ? 'Parent' : 'School'})</span>
                <span>
                  {curSym}
                  {sampleFee.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#D4AF37]/35 pt-1.5 font-bold text-[#1E3A5F]">
                <span>Total Charged to Parent</span>
                <span>
                  {curSym}
                  {sampleTotal.toFixed(2)}
                </span>
              </div>
            </div>
          </section>

          {/* Gateway Routing & Activation Controls */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3.5 text-xs">
            <div className="flex items-center gap-2">
              <ArrowRightLeft className="h-4 w-4 text-[#D4AF37]" />
              <h3 className="text-sm font-bold text-[#1E3A5F]">Routing &amp; Health</h3>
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
                <dd className="font-semibold text-slate-800 text-right">
                  {formatTimestamp(gateway.updatedAt)}
                  {gateway.updatedBy ? ` · ${gateway.updatedBy}` : ''}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">
                  Last Test ({isManualUpi ? 'UPI' : isTestMode ? 'Test' : 'Live'})
                </dt>
                <dd
                  className={`font-semibold text-right ${
                    activeEnvView?.lastTestOk === true
                      ? 'text-emerald-700'
                      : activeEnvView?.lastTestOk === false
                        ? 'text-rose-600'
                        : 'text-slate-400'
                  }`}
                >
                  {activeEnvView?.lastTestOk === true
                    ? `Passed (${formatTimestamp(activeEnvView.lastTestAt)})`
                    : activeEnvView?.lastTestOk === false
                      ? `Failed (${formatTimestamp(activeEnvView.lastTestAt)})`
                      : 'Not tested yet'}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Last Successful Txn</dt>
                <dd className="font-medium text-slate-700">{formatTimestamp(gateway.lastSuccessAt)}</dd>
              </div>
              {!isManualUpi && (
                <div className="flex justify-between py-2">
                  <dt className="text-slate-500">Last Webhook Received</dt>
                  <dd className="font-medium text-slate-700">{formatTimestamp(gateway.lastWebhookAt)}</dd>
                </div>
              )}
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

          {/* Collapsible Per-Gateway Errors Panel */}
          {gatewayErrors.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden text-xs">
              <button
                type="button"
                onClick={() => setErrorsExpanded((o) => !o)}
                className="w-full flex items-center justify-between gap-2 px-5 py-3.5 text-left hover:bg-slate-50 transition"
              >
                <span className="font-bold text-[#1E3A5F] flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-rose-500" />
                  Recent Errors ({unresolvedGwErrors} unresolved)
                </span>
                {errorsExpanded ? (
                  <ChevronUp className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                )}
              </button>
              {errorsExpanded && (
                <div className="border-t border-slate-100 p-4 space-y-2.5 max-h-72 overflow-y-auto">
                  {gatewayErrors.slice(0, 6).map((err) => (
                    <div
                      key={err.id}
                      className={`rounded-xl border p-3 space-y-1.5 ${
                        err.resolved ? 'border-slate-200 bg-slate-50' : 'border-rose-200 bg-rose-50/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-bold text-rose-700">
                          {err.errorCode}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {formatTimestamp(err.timestamp)}
                        </span>
                      </div>
                      <p className="text-[11px] font-semibold text-slate-800">{err.errorMessage}</p>
                      <p className="text-[10.5px] text-slate-600">{err.actionableHint}</p>
                      {err.retryable && !err.resolved && (
                        <button
                          type="button"
                          disabled={retryingErrorId === err.id}
                          onClick={() => handleRetryError(err)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#1E3A5F]/25 bg-white px-2.5 py-1 text-[10.5px] font-bold text-[#1E3A5F] hover:bg-[#1E3A5F] hover:text-white transition"
                        >
                          <RotateCcw className="h-3 w-3" />
                          {retryingErrorId === err.id ? 'Checking…' : 'Safe Re-verify'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {/* 3. Sticky Bottom Action Bar */}
      <div className="sticky bottom-0 z-10 rounded-2xl border border-slate-200 bg-white/95 px-5 py-3.5 shadow-lg backdrop-blur flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          {isDirty ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-800">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
              Unsaved changes
            </span>
          ) : (
            <>
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>
                Secrets are AES-256 encrypted, logged to Audit Trail (redacted), and synced immediately.
              </span>
            </>
          )}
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

          <button
            type="button"
            onClick={handleNavigateBack}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition"
          >
            Cancel
          </button>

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
        description="Live Mode processes real monetary payments from parents and students. Verify that your production credentials and Live webhook secret are configured and tested."
        confirmLabel="Yes, Switch to Live Mode"
        destructive
        busy={saving}
        onCancel={() => setConfirmLiveModal(false)}
        onConfirm={async () => {
          setConfirmLiveModal(false);
          await executeSave();
        }}
      />

      {/* Confirm Unsaved Navigation */}
      <ConfirmModal
        open={confirmLeaveModal}
        title="Discard Unsaved Gateway Changes?"
        description="You have unsaved edits to this payment gateway configuration. Leaving now will discard your changes."
        confirmLabel="Discard & Leave"
        cancelLabel="Stay & Keep Editing"
        destructive
        onCancel={() => setConfirmLeaveModal(false)}
        onConfirm={() => {
          setConfirmLeaveModal(false);
          navigate('/payment-gateway');
        }}
      />

      {/* Confirm turning off the primary gateway */}
      <ConfirmModal
        open={confirmDeactivateModal}
        title={`Turn off ${gateway.displayName}?`}
        description="It will stop being the primary payment gateway. Until you switch another gateway on, checkout uses only the fallback gateway, if one is set."
        confirmLabel="Turn Off Gateway"
        destructive
        busy={switchingRole}
        onCancel={() => setConfirmDeactivateModal(false)}
        onConfirm={async () => {
          setConfirmDeactivateModal(false);
          await executeTogglePrimary();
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
