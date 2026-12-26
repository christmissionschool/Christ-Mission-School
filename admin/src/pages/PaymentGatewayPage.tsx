import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  History,
  Loader2,
  Lock,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Sparkles,
  Webhook,
  XCircle,
  Zap,
} from 'lucide-react';
import { gatewayApi } from '../services/api';
import type {
  GatewayConnectionStatus,
  GatewayErrorLogEntry,
  PaymentGatewayConfigView,
  PaymentGatewayDashboardData,
} from '../types';
import { useToast } from '../context/ToastContext';
import { KpiSkeletonGrid, TableSkeleton } from '../components/ui/Skeletons';
import { GatewayLogo } from '../components/payment-gateway/GatewayLogo';
import { CustomUpiModal } from '../components/payment-gateway/CustomUpiModal';
import { ConfirmModal } from '../components/ui/ConfirmModal';

const CURRENCY_SYMBOLS: Record<string, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
};

function formatDateTime(iso: string | null | undefined) {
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

function ConnectionStatusBadge({
  status,
  tooltip,
}: {
  status: GatewayConnectionStatus;
  tooltip?: string;
}) {
  if (status === 'Connected') {
    return (
      <span
        title={tooltip}
        className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-700"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        Connected
      </span>
    );
  }
  if (status === 'Error') {
    return (
      <span
        title={tooltip || 'Last connection test or recent checkout failed'}
        className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[10.5px] font-bold text-rose-700"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
        Error
      </span>
    );
  }
  return (
    <span
      title={tooltip || 'Credentials not configured for active mode'}
      className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[10.5px] font-bold text-slate-600"
    >
      <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
      Disconnected
    </span>
  );
}

export function PaymentGatewayPage() {
  const { notify } = useToast();
  const navigate = useNavigate();

  const [data, setData] = useState<PaymentGatewayDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  // Turning off the primary gateway stops online collection: ask first
  const [confirmDeactivate, setConfirmDeactivate] = useState<PaymentGatewayConfigView | null>(null);

  // Unified routing lock prevents concurrent race conditions across primary switch, default selector, and fallback dropdown
  const [routingBusy, setRoutingBusy] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [errorsOpen, setErrorsOpen] = useState(false);
  const [retryingErrorId, setRetryingErrorId] = useState<string | null>(null);
  const errorsPanelRef = useRef<HTMLElement | null>(null);

  const loadDashboard = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      else setRefreshing(true);
      try {
        const res = await gatewayApi.list();
        setData(res);
        setLoadError('');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Please refresh the page.';
        setLoadError(msg);
        notify('Could not load payment gateways', msg, 'error');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    void loadDashboard(false);
  }, [loadDashboard]);

  const activeGateway = useMemo(
    () => data?.gateways.find((g) => g.isActive) || null,
    [data]
  );
  const fallbackGateway = useMemo(
    () => data?.gateways.find((g) => g.isFallback) || null,
    [data]
  );
  const configuredGateways = useMemo(
    () => (data?.gateways || []).filter((g) => g.configured),
    [data]
  );
  const eligibleFallbacks = useMemo(
    () => (data?.gateways || []).filter((g) => g.configured && !g.isActive),
    [data]
  );

  const overall24h = useMemo(() => {
    const rows = data?.health24h || [];
    const total = rows.reduce((s, r) => s + r.total24h, 0);
    const succeeded = rows.reduce((s, r) => s + r.succeeded24h, 0);
    const failed = rows.reduce((s, r) => s + r.failed24h, 0);
    const rate = total > 0 ? Math.round((succeeded / total) * 1000) / 10 : null;
    return { total, succeeded, failed, rate };
  }, [data]);

  async function handleTogglePrimary(gw: PaymentGatewayConfigView, confirmed = false) {
    if (routingBusy) return;
    const nextActive = !gw.isActive;
    if (!nextActive && !confirmed) {
      setConfirmDeactivate(gw);
      return;
    }
    if (nextActive && !gw.configured) {
      notify(
        'Configuration Required',
        `Enter credentials for ${gw.displayName} (${gw.isTestMode ? 'Test' : 'Live'} mode) first before activating it.`,
        'warning'
      );
      navigate(`/payment-gateway/${encodeURIComponent(gw.id)}`);
      return;
    }

    setRoutingBusy(true);
    setTogglingId(gw.id);
    try {
      const res = await gatewayApi.setActive(gw.id, nextActive);
      setData(res.dashboard);
      notify(
        nextActive ? `${gw.displayName} is now Active` : `${gw.displayName} Deactivated`,
        nextActive
          ? `Checkout requests now route to ${gw.displayName} (${gw.isTestMode ? 'Test Mode' : 'Live Mode'}).`
          : 'No primary gateway is active until you switch another one on.',
        nextActive ? 'success' : 'info'
      );
    } catch (err) {
      notify(
        'Switch Failed',
        err instanceof Error ? err.message : 'Unable to switch active gateway.',
        'error'
      );
    } finally {
      setRoutingBusy(false);
      setTogglingId(null);
    }
  }

  async function handleSelectDefaultGateway(targetId: string) {
    if (!data || routingBusy) return;
    if (!targetId) {
      if (activeGateway) await handleTogglePrimary(activeGateway);
      return;
    }
    const target = data.gateways.find((g) => g.id === targetId);
    if (!target || target.isActive) return;
    await handleTogglePrimary(target);
  }

  async function handleChangeFallback(targetId: string) {
    if (!data || routingBusy) return;
    setRoutingBusy(true);
    try {
      if (!targetId) {
        if (fallbackGateway) {
          const res = await gatewayApi.setFallback(fallbackGateway.id, false);
          setData(res.dashboard);
          notify('Fallback Cleared', 'Automatic failover to a secondary gateway is turned off.', 'info');
        }
      } else {
        const res = await gatewayApi.setFallback(targetId, true);
        setData(res.dashboard);
        notify(
          'Fallback Gateway Updated',
          `${res.gateway.displayName} will automatically handle checkout if the primary gateway fails.`,
          'success'
        );
      }
    } catch (err) {
      notify('Could not update fallback', err instanceof Error ? err.message : 'Try again.', 'error');
    } finally {
      setRoutingBusy(false);
    }
  }

  async function handleRetryError(entry: GatewayErrorLogEntry) {
    setRetryingErrorId(entry.id);
    try {
      const res = await gatewayApi.retryError(entry.id);
      setData(res.dashboard);
      notify(
        res.ok ? `${res.gatewayName} Re-verification Passed` : `${res.gatewayName} Still Failing`,
        res.detail,
        res.ok ? 'success' : 'error'
      );
    } catch (err) {
      notify(
        'Retry Check Failed',
        err instanceof Error ? err.message : 'Could not run verification check.',
        'error'
      );
    } finally {
      setRetryingErrorId(null);
    }
  }

  if (!data && !loading) {
    return (
      <div className="max-w-3xl mx-auto rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h2 className="font-display text-2xl font-bold text-[#1E3A5F]">Payment gateways could not be loaded</h2>
        <p className="text-sm text-slate-500">{loadError || 'Please check your connection and try again.'}</p>
        <button
          type="button"
          onClick={() => void loadDashboard(false)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1E3A5F] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#142845] transition"
        >
          <RefreshCw className="h-4 w-4 text-[#D4AF37]" />
          Try Again
        </button>
      </div>
    );
  }

  if (loading || !data) {
    return (
      <div className="max-w-7xl mx-auto space-y-6">
        <KpiSkeletonGrid count={4} />
        <TableSkeleton rows={5} />
      </div>
    );
  }

  const recentErrors = data.recentErrors || [];
  const unresolvedCount = data.unresolvedErrorCount ?? recentErrors.filter((e) => !e.resolved).length;

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* 1. Hub Header, Default/Active Selector & Quick Health Strip */}
      <section className="rounded-2xl border border-[#1E3A5F]/15 bg-gradient-to-br from-[#0F1E36] via-[#1E3A5F] to-[#162E4E] p-6 text-white shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/45 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-[#F6DF8F]">
                <ShieldCheck className="h-3.5 w-3.5" /> Super Admin Payment Hub
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/15 px-2.5 py-0.5 text-[10.5px] font-semibold text-white/90">
                <Lock className="h-3 w-3 text-emerald-300" /> {data.encryptionAlgorithm} Vaults
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/15 px-2.5 py-0.5 text-[10.5px] font-semibold text-white/80">
                <Zap className="h-3 w-3 text-[#F6DF8F]" /> Zero-Downtime Hot Swap
              </span>
            </div>

            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-white">
              Payment Gateway Integrations
            </h2>
            <p className="text-xs sm:text-sm text-white/80 leading-relaxed">
              Manage Test &amp; Live credentials in isolated encrypted vaults, switch default checkout providers with automatic fallback, verify webhook signatures, and monitor payment health in real time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => loadDashboard(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-white/20 transition disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setCustomModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] px-4 py-2.5 text-xs font-bold text-[#142845] hover:bg-[#E4C24F] shadow-sm transition"
            >
              <Plus className="h-4 w-4" />
              Add Custom / Manual UPI
            </button>
          </div>
        </div>

        {/* Default/Active Selector, Fallback Selector & Quick Health Telemetry */}
        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 pt-5 border-t border-white/15 text-xs">
          {/* Default / Active Gateway Selector */}
          <div className="rounded-xl bg-white/10 border border-white/15 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-white/65 flex items-center gap-1">
                <CreditCard className="h-3 w-3 text-emerald-300" /> Default / Active Gateway
              </p>
              {activeGateway && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[9.5px] font-bold border ${
                    activeGateway.providerName === 'manual_upi' || activeGateway.isCustom
                      ? 'bg-[#D4AF37]/20 text-[#F6DF8F] border-[#D4AF37]/40'
                      : activeGateway.isTestMode
                        ? 'bg-amber-400/20 text-amber-200 border-amber-300/40'
                        : 'bg-emerald-400/20 text-emerald-200 border-emerald-300/40'
                  }`}
                >
                  {activeGateway.providerName === 'manual_upi' || activeGateway.isCustom
                    ? 'UPI / QR'
                    : activeGateway.isTestMode
                      ? 'Test Mode'
                      : 'Live Mode'}
                </span>
              )}
            </div>
            <select
              value={activeGateway?.id || ''}
              disabled={routingBusy}
              onChange={(e) => handleSelectDefaultGateway(e.target.value)}
              aria-label="Select default active payment gateway"
              className="w-full rounded-lg border border-white/20 bg-[#142845] px-2.5 py-1.5 text-xs font-semibold text-white focus:border-[#D4AF37] focus:outline-none disabled:opacity-60"
            >
              <option value="">None Active (Checkout Paused)</option>
              {configuredGateways.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.displayName} ({g.isCustom || g.providerName === 'manual_upi' ? 'UPI' : g.isTestMode ? 'Test' : 'Live'})
                </option>
              ))}
            </select>
          </div>

          {/* Secondary Fallback Selector */}
          <div className="rounded-xl bg-white/10 border border-white/15 p-3.5 space-y-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-white/65 flex items-center gap-1">
              <ArrowRightLeft className="h-3 w-3 text-[#F6DF8F]" /> Secondary Fallback
            </p>
            <select
              value={fallbackGateway?.id || ''}
              disabled={routingBusy}
              onChange={(e) => handleChangeFallback(e.target.value)}
              aria-label="Select secondary fallback gateway"
              className="w-full rounded-lg border border-white/20 bg-[#142845] px-2.5 py-1.5 text-xs font-semibold text-white focus:border-[#D4AF37] focus:outline-none disabled:opacity-60"
            >
              <option value="">Disabled (No Auto-Failover)</option>
              {eligibleFallbacks.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.displayName} ({g.isCustom || g.providerName === 'manual_upi' ? 'UPI' : g.isTestMode ? 'Test' : 'Live'})
                </option>
              ))}
            </select>
          </div>

          {/* Last Successful Transaction Indicator */}
          <div className="rounded-xl bg-white/10 border border-white/15 p-3.5 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-white/65 flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3 text-emerald-300" /> Last Successful Txn
              </p>
              <p className="mt-1 text-xs font-bold text-white truncate">
                {data.lastSuccessTransaction
                  ? formatDateTime(data.lastSuccessTransaction.timestamp)
                  : 'No transactions yet'}
              </p>
              <p className="text-[10.5px] text-white/70 truncate mt-0.5">
                {data.lastSuccessTransaction
                  ? `${data.lastSuccessTransaction.providerName} · ₹${data.lastSuccessTransaction.amount.toLocaleString('en-IN')}`
                  : overall24h.rate !== null
                    ? `${overall24h.rate}% 24h success rate`
                    : 'Awaiting first checkout'}
              </p>
            </div>
            <span
              className={`mt-0.5 h-2.5 w-2.5 rounded-full shrink-0 ${
                data.lastSuccessTransaction
                  ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]'
                  : 'bg-slate-400'
              }`}
            />
          </div>

          {/* Last Webhook Received & Error Alert Indicator */}
          <div className="rounded-xl bg-white/10 border border-white/15 p-3.5 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-white/65 flex items-center gap-1">
                <Webhook className="h-3 w-3 text-sky-300" /> Last Webhook Received
              </p>
              <p className="mt-1 text-xs font-bold text-white truncate">
                {data.lastWebhookReceived
                  ? formatDateTime(data.lastWebhookReceived.timestamp)
                  : 'No webhooks yet'}
              </p>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-[10.5px] text-white/70 truncate">
                  {data.lastWebhookReceived
                    ? `${data.lastWebhookReceived.providerName} · ${data.lastWebhookReceived.eventName}`
                    : 'Configure secret to receive'}
                </span>
                {unresolvedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setErrorsOpen(true);
                      setTimeout(
                        () => errorsPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
                        80
                      );
                    }}
                    className="shrink-0 rounded-full bg-rose-500/30 border border-rose-300/45 px-1.5 py-0.5 text-[9.5px] font-bold text-rose-100 hover:bg-rose-500/50"
                  >
                    {unresolvedCount} err
                  </button>
                )}
              </div>
            </div>
            <span
              className={`mt-0.5 h-2.5 w-2.5 rounded-full shrink-0 ${
                unresolvedCount > 0
                  ? 'bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.8)]'
                  : data.lastWebhookReceived
                    ? 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.8)]'
                    : 'bg-slate-400'
              }`}
            />
          </div>
        </div>
      </section>

      {/* Security & routing warnings */}
      {(data.encryptionKeyWarning || data.gateways.some((g) => g.credentialsUnreadable)) && (
        <section className="space-y-2" aria-label="Payment gateway warnings">
          {data.gateways
            .filter((g) => g.credentialsUnreadable)
            .map((g) => (
              <div key={`vault-${g.id}`} className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
                <AlertOctagon className="h-4 w-4 shrink-0 mt-0.5" />
                <p>
                  <b>{g.displayName}: saved keys can no longer be read.</b> The server's encryption key
                  (PAYMENT_CONFIG_KEY) has changed since they were saved. Restore the old key, or open the gateway and
                  enter the keys again.
                </p>
              </div>
            ))}
          {data.encryptionKeyWarning && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <Lock className="h-4 w-4 shrink-0 mt-0.5" />
              <p>{data.encryptionKeyWarning}</p>
            </div>
          )}
        </section>
      )}

      <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900">
        <strong>Online checkout works through Razorpay only.</strong> Parents see &ldquo;Pay Online&rdquo; when Razorpay is switched on here
        and &ldquo;Razorpay / Cards&rdquo; is ON in Admission Form Editor &rarr; payment settings. Cashfree, PhonePe, PayU and Stripe keys can be
        saved, but the website does not use them yet. Verify each UPI QR payment in your bank statement before marking it Paid.
      </div>

      {/* Warning banner when no primary gateway is active */}
      {!activeGateway && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2 font-medium">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
            <span>
              <strong>No Primary Gateway Active.</strong> Online fee checkout will{' '}
              {fallbackGateway
                ? `route through fallback "${fallbackGateway.displayName}"`
                : 'be unavailable until you activate a configured gateway above.'}
            </span>
          </span>
        </div>
      )}

      {/* 2. Gateway Selection Grid */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#1E3A5F]">Payment Providers &amp; Connection Status</h3>
            <p className="text-xs text-slate-500">
              Each API gateway maintains separate encrypted Test and Live credentials. Configure and test a provider before enabling it.
            </p>
          </div>
          <span className="text-[11px] font-medium text-slate-500">
            {configuredGateways.length} of {data.gateways.length} ready · 24h success:{' '}
            <strong className="text-slate-800">
              {overall24h.rate !== null ? `${overall24h.rate}%` : '—'}
            </strong>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {data.gateways.map((gw) => {
            const isManual = gw.providerName === 'manual_upi' || gw.isCustom;
            const health = data.health24h.find((h) => h.gatewayId === gw.id);
            const busyToggle = togglingId === gw.id;
            const curSym = CURRENCY_SYMBOLS[gw.currency] || `${gw.currency} `;

            return (
              <article
                key={gw.id}
                className={`relative flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-xs transition hover:shadow-md ${
                  gw.isActive
                    ? 'border-emerald-400 ring-2 ring-emerald-500/15'
                    : gw.connectionStatus === 'Error'
                      ? 'border-rose-300 ring-1 ring-rose-500/15'
                      : gw.isFallback
                        ? 'border-[#D4AF37] ring-1 ring-[#D4AF37]/25'
                        : 'border-slate-200'
                }`}
              >
                <div>
                  {/* Top Row: Logo, Name & Primary Toggle Switch */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <GatewayLogo providerName={gw.providerName} />
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-slate-900 truncate">{gw.displayName}</h4>
                        <p className="text-[11px] text-slate-500 line-clamp-1">{gw.tagline}</p>
                      </div>
                    </div>

                    {/* Primary Active Toggle (globally locked during routing changes) */}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={gw.isActive}
                      aria-label={`Set ${gw.displayName} as primary active gateway`}
                      disabled={routingBusy}
                      onClick={() => handleTogglePrimary(gw)}
                      title={
                        gw.isActive
                          ? 'Default Active gateway — click to deactivate'
                          : gw.configured
                            ? 'Click to set as default active gateway'
                            : 'Configure credentials first to activate'
                      }
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-50 ${
                        gw.isActive ? 'bg-emerald-600' : 'bg-slate-300 hover:bg-slate-400'
                      }`}
                    >
                      {busyToggle ? (
                        <Loader2 className="mx-auto h-3.5 w-3.5 animate-spin text-white" />
                      ) : (
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                            gw.isActive ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      )}
                    </button>
                  </div>

                  {/* Badges Row: Connection Status, Mode, Default/Fallback */}
                  <div className="mt-4 flex flex-wrap items-center gap-1.5">
                    <ConnectionStatusBadge
                      status={gw.connectionStatus}
                      tooltip={gw.lastErrorMessage || gw.lastTestMessage}
                    />

                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold border ${
                        isManual
                          ? 'bg-[#FDF8E7] text-[#8F6F13] border-[#D4AF37]/40'
                          : gw.isTestMode
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}
                    >
                      {isManual
                        ? 'Direct UPI / QR'
                        : gw.isTestMode
                          ? 'Test Mode'
                          : 'Live Mode'}
                    </span>

                    {gw.isActive && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-2 py-0.5 text-[10px] font-bold text-white">
                        Default
                      </span>
                    )}

                    {gw.isFallback && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#1E3A5F] px-2 py-0.5 text-[10px] font-bold text-[#F6DF8F]">
                        <Sparkles className="h-2.5 w-2.5" /> Fallback
                      </span>
                    )}
                  </div>

                  {/* Compact Health & Config Details */}
                  <div className="mt-4 space-y-1.5 rounded-xl bg-slate-50 border border-slate-100 p-3 text-[11px] text-slate-600">
                    {!isManual && gw.environments && (
                      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200/70">
                        <span className="text-slate-500">Credential Vaults</span>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              gw.environments.test.configured
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-slate-200/70 text-slate-500'
                            }`}
                          >
                            Test {gw.environments.test.configured ? '✓' : '—'}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              gw.environments.live.configured
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200/70 text-slate-500'
                            }`}
                          >
                            Live {gw.environments.live.configured ? '✓' : '—'}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Fee &amp; Currency</span>
                      <span className="font-semibold text-slate-800">
                        {gw.currency} ·{' '}
                        {gw.convenienceFeeBearer === 'USER'
                          ? gw.convenienceFeeType === 'FLAT'
                            ? `+${curSym}${gw.convenienceFeeFlat}`
                            : `+${gw.convenienceFeePercent}%`
                          : 'School Bears'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 flex items-center gap-1">
                        <Receipt className="h-3 w-3 text-slate-400" /> Auto-Receipt
                      </span>
                      <span className="font-semibold text-slate-800">
                        {gw.autoGenerateReceipt ? 'Enabled' : 'Manual'}
                      </span>
                    </div>

                    {isManual && gw.customMeta?.upiId && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">UPI ID</span>
                        <span className="font-mono font-semibold text-[#1E3A5F] truncate">
                          {gw.customMeta.upiId}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Last Success Txn</span>
                      <span className="font-medium text-slate-700 truncate">
                        {gw.lastSuccessAt ? formatDateTime(gw.lastSuccessAt) : 'None'}
                      </span>
                    </div>

                    {!isManual && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">Last Webhook</span>
                        <span className="font-medium text-slate-700 truncate">
                          {gw.lastWebhookAt ? formatDateTime(gw.lastWebhookAt) : 'None'}
                        </span>
                      </div>
                    )}

                    {health && health.total24h > 0 && (
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70">
                        <span className="text-slate-500">24h Success Rate</span>
                        <span className="font-bold text-slate-800">
                          {health.successRate}% ({health.total24h} txns)
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Card Footer Actions */}
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="text-[10.5px] text-slate-400 truncate">
                    {gw.updatedAt ? `Updated ${formatDateTime(gw.updatedAt)}` : 'Not configured yet'}
                  </span>
                  <Link
                    to={`/payment-gateway/${encodeURIComponent(gw.id)}`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E3A5F]/25 bg-white px-3.5 py-1.5 text-xs font-bold text-[#1E3A5F] hover:bg-[#1E3A5F] hover:text-white transition shrink-0"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    Configure
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 3. Collapsible Recent Payment Errors / Webhook Failures Log Panel */}
      <section
        ref={errorsPanelRef}
        className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden"
      >
        <button
          type="button"
          onClick={() => setErrorsOpen((o) => !o)}
          aria-expanded={errorsOpen}
          className="w-full flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-left hover:bg-slate-50/80 transition"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                unresolvedCount > 0
                  ? 'bg-rose-50 text-rose-600 border border-rose-200'
                  : 'bg-emerald-50 text-emerald-600 border border-emerald-200'
              }`}
            >
              {unresolvedCount > 0 ? (
                <AlertOctagon className="h-4.5 w-4.5" />
              ) : (
                <CheckCircle2 className="h-4.5 w-4.5" />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-[#1E3A5F]">
                  Recent Payment Errors &amp; Webhook Failures
                </h3>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold border ${
                    unresolvedCount > 0
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  {unresolvedCount > 0
                    ? `${unresolvedCount} Unresolved`
                    : `${recentErrors.length} Logged · All Clear`}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Inspect failed checkout attempts and rejected webhook signatures with actionable fix steps and safe re-verification.
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E3A5F] shrink-0">
            {errorsOpen ? 'Collapse' : 'Inspect Log'}
            {errorsOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </span>
        </button>

        {errorsOpen && (
          <div className="border-t border-slate-100 p-5">
            {recentErrors.length === 0 ? (
              <div className="rounded-xl border border-dashed border-emerald-200 bg-emerald-50/40 p-6 text-center text-xs text-emerald-900">
                No payment or webhook failures recorded. All gateway transactions and webhooks are healthy.
              </div>
            ) : (
              <div className="space-y-3">
                {recentErrors.map((err) => {
                  const retrying = retryingErrorId === err.id;
                  return (
                    <div
                      key={err.id}
                      className={`rounded-xl border p-4 text-xs space-y-2.5 ${
                        err.resolved
                          ? 'border-slate-200 bg-slate-50/70'
                          : 'border-rose-200 bg-rose-50/40'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                err.kind === 'webhook'
                                  ? 'bg-indigo-100 text-indigo-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {err.kind === 'webhook' ? 'Webhook Failure' : 'Checkout Error'}
                            </span>
                            <span className="font-bold text-slate-900">{err.displayName}</span>
                            <span className="font-mono text-[10.5px] rounded bg-white border border-slate-200 px-1.5 py-0.5 text-slate-600">
                              {err.errorCode}
                            </span>
                            {err.resolved && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                <CheckCircle2 className="h-3 w-3" /> Re-verified Healthy
                              </span>
                            )}
                          </div>
                          <p className="font-semibold text-slate-900 flex items-start gap-1.5">
                            <XCircle className="h-3.5 w-3.5 text-rose-600 shrink-0 mt-0.5" />
                            <span>{err.errorMessage}</span>
                          </p>
                          <p className="text-[11px] text-slate-600 bg-white/80 rounded-lg border border-slate-200/80 px-2.5 py-1.5">
                            <strong className="text-[#1E3A5F]">Recommended Fix:</strong>{' '}
                            {err.actionableHint}
                          </p>
                          <p className="text-[10.5px] text-slate-500 flex flex-wrap gap-x-3 gap-y-0.5">
                            <span>Occurred: {formatDateTime(err.timestamp)}</span>
                            {err.orderId && <span className="font-mono">Order: {err.orderId}</span>}
                            {err.amount > 0 && <span>Amount: ₹{err.amount}</span>}
                            {err.retriedAt && <span>Last re-check: {formatDateTime(err.retriedAt)}</span>}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {err.retryable && (
                            <button
                              type="button"
                              disabled={retrying}
                              onClick={() => handleRetryError(err)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E3A5F]/25 bg-white px-3 py-1.5 text-[11px] font-bold text-[#1E3A5F] hover:bg-[#1E3A5F] hover:text-white transition disabled:opacity-50"
                            >
                              {retrying ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <RotateCcw className="h-3.5 w-3.5" />
                              )}
                              {retrying ? 'Checking…' : 'Safe Retry / Verify'}
                            </button>
                          )}
                          {err.gatewayId && (
                            <Link
                              to={`/payment-gateway/${encodeURIComponent(err.gatewayId)}`}
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Configure →
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 4. Recent Transactions Health Check (Last 24 Hours) & Audit Trail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 24-Hour Health Check Widget */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#1E3A5F] flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#D4AF37]" />
                Gateway Health Breakdown (Last 24 Hours)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Per-gateway success rate, response latency, and last successful activity.
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
              Rolling 24h Window
            </span>
          </div>

          <div className="space-y-3">
            {data.health24h.map((row) => {
              const barPct = row.successRate !== null ? row.successRate : 0;
              const barColor =
                row.healthStatus === 'healthy'
                  ? 'bg-emerald-500'
                  : row.healthStatus === 'degraded'
                    ? 'bg-amber-500'
                    : row.healthStatus === 'down'
                      ? 'bg-rose-500'
                      : 'bg-slate-200';
              return (
                <div
                  key={row.gatewayId}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <GatewayLogo providerName={row.providerName} size="sm" />
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 flex items-center gap-1.5">
                          <span className="truncate">{row.displayName}</span>
                          {row.isActive && (
                            <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-800">
                              PRIMARY
                            </span>
                          )}
                          {row.isFallback && (
                            <span className="rounded bg-[#1E3A5F]/10 px-1.5 py-0.5 text-[9.5px] font-bold text-[#1E3A5F]">
                              FALLBACK
                            </span>
                          )}
                        </p>
                        <p className="text-[10.5px] text-slate-500">
                          {row.total24h > 0
                            ? `${row.succeeded24h} ok · ${row.failed24h} failed · avg ${row.avgLatencyMs}ms`
                            : 'No checkout traffic in the last 24 hours'}
                          {row.fallbackTriggered > 0 && ` · ${row.fallbackTriggered} failover(s)`}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {row.healthStatus === 'healthy' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" /> {row.successRate}% Healthy
                        </span>
                      )}
                      {row.healthStatus === 'degraded' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[10.5px] font-bold text-amber-800">
                          <AlertTriangle className="h-3 w-3" /> {row.successRate}% Degraded
                        </span>
                      )}
                      {row.healthStatus === 'down' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-[10.5px] font-bold text-rose-700">
                          <AlertTriangle className="h-3 w-3" /> {row.successRate}% Alert
                        </span>
                      )}
                      {row.healthStatus === 'idle' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[10.5px] font-semibold text-slate-500">
                          <Clock className="h-3 w-3" /> Idle
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                      style={{ width: `${row.total24h > 0 ? barPct : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Recent Gateway Security Audit Log */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#1E3A5F] flex items-center gap-2">
                  <History className="h-4 w-4 text-[#D4AF37]" />
                  Gateway Security Audit Log
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Every key rotation, mode switch, toggle &amp; test (secrets never logged).
                </p>
              </div>
              <Link
                to="/audit-log"
                className="text-[11px] font-bold text-[#1E3A5F] hover:underline shrink-0"
              >
                Full Log →
              </Link>
            </div>

            {data.recentAudit.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                No payment gateway changes recorded yet. Updates to credentials, Test/Live switches, and connection tests appear here automatically.
              </div>
            ) : (
              <ol className="relative border-l-2 border-slate-200 ml-2 space-y-3.5 pl-4 max-h-[380px] overflow-y-auto pr-1">
                {data.recentAudit.slice(0, 12).map((entry) => (
                  <li key={entry.id} className="relative text-xs">
                    <span className="absolute -left-[22px] top-1 h-2.5 w-2.5 rounded-full bg-[#1E3A5F] ring-4 ring-white" />
                    <p className="font-bold text-slate-900">
                      {entry.action}{' '}
                      <span className="font-normal text-slate-500">· {entry.target}</span>
                    </p>
                    <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                      {entry.details}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      {entry.actorName} · {formatDateTime(entry.at)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600 flex items-start gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              Vault encryption:{' '}
              <strong>
                {data.encryptionKeySource === 'env'
                  ? 'PAYMENT_CONFIG_KEY (.env)'
                  : 'Local AES-256 Keystore (data/.payment-master-key)'}
              </strong>
              . Checkout adapter cache refreshes immediately on save.
            </span>
          </div>
        </section>
      </div>

      {/* Add Custom / Manual UPI Modal */}
      <CustomUpiModal
        open={customModalOpen}
        onClose={() => setCustomModalOpen(false)}
        onCreated={(nextDashboard) => setData(nextDashboard)}
      />
      <ConfirmModal
        open={Boolean(confirmDeactivate)}
        title={`Turn off ${confirmDeactivate?.displayName || 'this gateway'}?`}
        description="It will stop being the primary payment gateway. Until you switch another gateway on, checkout uses only the fallback gateway, if one is set."
        confirmLabel="Turn Off Gateway"
        destructive
        busy={routingBusy}
        onCancel={() => setConfirmDeactivate(null)}
        onConfirm={async () => {
          const target = confirmDeactivate;
          setConfirmDeactivate(null);
          if (target) await handleTogglePrimary(target, true);
        }}
      />
    </div>
  );
}
