import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  CreditCard,
  History,
  Lock,
  Plus,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { gatewayApi } from '../services/api';
import type { PaymentGatewayConfigView, PaymentGatewayDashboardData } from '../types';
import { useToast } from '../context/ToastContext';
import { KpiSkeletonGrid, TableSkeleton } from '../components/ui/Skeletons';
import { GatewayLogo } from '../components/payment-gateway/GatewayLogo';
import { CustomUpiModal } from '../components/payment-gateway/CustomUpiModal';

function formatRelativeTime(iso: string | null) {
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

export function PaymentGatewayPage() {
  const { notify } = useToast();
  const navigate = useNavigate();

  const [data, setData] = useState<PaymentGatewayDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [updatingFallback, setUpdatingFallback] = useState(false);
  const [customModalOpen, setCustomModalOpen] = useState(false);

  const loadDashboard = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      else setRefreshing(true);
      try {
        const res = await gatewayApi.list();
        setData(res);
      } catch (err) {
        notify(
          'Could not load payment gateways',
          err instanceof Error ? err.message : 'Please refresh the page.',
          'error'
        );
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

  async function handleTogglePrimary(gw: PaymentGatewayConfigView) {
    const nextActive = !gw.isActive;
    if (nextActive && !gw.configured) {
      notify(
        'Configuration Required',
        `Enter credentials for ${gw.displayName} first before activating it as the primary gateway.`,
        'warning'
      );
      navigate(`/payment-gateway/${encodeURIComponent(gw.id)}`);
      return;
    }

    setTogglingId(gw.id);
    try {
      const res = await gatewayApi.setActive(gw.id, nextActive);
      setData(res.dashboard);
      notify(
        nextActive ? `${gw.displayName} is now Active` : `${gw.displayName} Deactivated`,
        nextActive
          ? `Checkout requests now route to ${gw.displayName} (${gw.isTestMode ? 'Sandbox / Test' : 'Live / Production'}).`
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
      setTogglingId(null);
    }
  }

  async function handleChangeFallback(targetId: string) {
    if (!data) return;
    setUpdatingFallback(true);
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
      setUpdatingFallback(false);
    }
  }

  if (loading || !data) {
    return (
      <div className="max-w-7xl mx-auto space-y-6">
        <KpiSkeletonGrid count={4} />
        <TableSkeleton rows={5} />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* 1. Header & Active Gateway / Mode Indicator */}
      <section className="rounded-2xl border border-[#1E3A5F]/15 bg-gradient-to-r from-[#1E3A5F] via-[#22446F] to-[#162E4E] p-6 text-white shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/45 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-[#F6DF8F]">
                <ShieldCheck className="h-3.5 w-3.5" /> Super Admin Exclusive
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/15 px-2.5 py-0.5 text-[10.5px] font-semibold text-white/90">
                <Lock className="h-3 w-3 text-emerald-300" /> {data.encryptionAlgorithm} Encrypted
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/15 px-2.5 py-0.5 text-[10.5px] font-semibold text-white/80">
                <Zap className="h-3 w-3 text-[#F6DF8F]" /> Zero-Downtime Hot Swap
              </span>
            </div>

            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-white">
              Payment Gateway Integrations
            </h2>
            <p className="text-xs sm:text-sm text-white/80 leading-relaxed">
              Configure, switch, and test school payment gateways with zero code or environment file edits. All API secrets and webhook keys are AES-256 encrypted at rest and changes take effect immediately.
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

        {/* Live Active Gateway, Mode & Fallback Status Bar */}
        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-3 pt-5 border-t border-white/15 text-xs">
          {/* Active Primary Indicator */}
          <div className="rounded-xl bg-white/10 border border-white/15 p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {activeGateway ? (
                <GatewayLogo providerName={activeGateway.providerName} size="sm" />
              ) : (
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-white/70">
                  <CreditCard className="h-4 w-4" />
                </span>
              )}
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-white/65">
                  Active Primary Gateway
                </p>
                <p className="text-sm font-bold text-white truncate">
                  {activeGateway ? activeGateway.displayName : 'None Active'}
                </p>
              </div>
            </div>
            {activeGateway && (
              <span
                className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold border ${
                  activeGateway.isTestMode
                    ? 'bg-amber-400/20 text-amber-200 border-amber-300/40'
                    : 'bg-emerald-400/20 text-emerald-200 border-emerald-300/40'
                }`}
              >
                {activeGateway.isTestMode ? 'Test Mode' : 'Live Mode'}
              </span>
            )}
          </div>

          {/* Secondary Fallback Selector */}
          <div className="rounded-xl bg-white/10 border border-white/15 p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-white/65 flex items-center gap-1">
                <ArrowRightLeft className="h-3 w-3 text-[#F6DF8F]" /> Secondary Fallback Gateway
              </p>
              <select
                value={fallbackGateway?.id || ''}
                disabled={updatingFallback}
                onChange={(e) => handleChangeFallback(e.target.value)}
                aria-label="Select secondary fallback gateway"
                className="mt-1 w-full rounded-lg border border-white/20 bg-[#142845] px-2.5 py-1.5 text-xs font-semibold text-white focus:border-[#D4AF37] focus:outline-none disabled:opacity-60"
              >
                <option value="">Disabled (No Auto-Failover)</option>
                {eligibleFallbacks.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.displayName} ({g.isTestMode ? 'Test' : 'Live'})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 24h Overall Health Snapshot */}
          <div className="rounded-xl bg-white/10 border border-white/15 p-3.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-white/65 flex items-center gap-1">
                <Activity className="h-3 w-3 text-emerald-300" /> 24-Hour Checkout Health
              </p>
              <p className="mt-0.5 text-sm font-bold text-white">
                {overall24h.rate !== null ? `${overall24h.rate}% Success Rate` : 'No Transactions Yet'}
              </p>
              <p className="text-[11px] text-white/70">
                {overall24h.succeeded} succeeded · {overall24h.failed} failed ({overall24h.total} total)
              </p>
            </div>
            <span
              className={`h-3 w-3 rounded-full shrink-0 ${
                overall24h.rate === null
                  ? 'bg-slate-300'
                  : overall24h.rate >= 90
                    ? 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.8)]'
                    : 'bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.8)]'
              }`}
            />
          </div>
        </div>
      </section>

      {/* 2. Gateway Selection Grid */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#1E3A5F]">Available Payment Gateways</h3>
            <p className="text-xs text-slate-500">
              Only one gateway can be set as the primary active checkout gateway at a time. Configure credentials before enabling.
            </p>
          </div>
          <span className="text-[11px] font-medium text-slate-500">
            {data.gateways.filter((g) => g.configured).length} of {data.gateways.length} configured
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {data.gateways.map((gw) => {
            const isManual = gw.providerName === 'manual_upi' || gw.isCustom;
            const health = data.health24h.find((h) => h.gatewayId === gw.id);
            const busyToggle = togglingId === gw.id;

            return (
              <article
                key={gw.id}
                className={`relative flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-xs transition hover:shadow-md ${
                  gw.isActive
                    ? 'border-emerald-400 ring-2 ring-emerald-500/15'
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

                    {/* Primary Active Toggle */}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={gw.isActive}
                      aria-label={`Set ${gw.displayName} as primary active gateway`}
                      disabled={busyToggle}
                      onClick={() => handleTogglePrimary(gw)}
                      title={
                        gw.isActive
                          ? 'Active primary gateway — click to deactivate'
                          : gw.configured
                            ? 'Click to set as primary active gateway'
                            : 'Configure credentials first to activate'
                      }
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-50 ${
                        gw.isActive ? 'bg-emerald-600' : 'bg-slate-300 hover:bg-slate-400'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                          gw.isActive ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Badges Row: Status, Mode, Fallback */}
                  <div className="mt-4 flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold border ${
                        gw.status === 'Active'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : gw.status === 'Configured'
                            ? 'bg-sky-50 text-sky-700 border-sky-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          gw.status === 'Active'
                            ? 'bg-emerald-500'
                            : gw.status === 'Configured'
                              ? 'bg-sky-500'
                              : 'bg-slate-400'
                        }`}
                      />
                      {gw.status}
                    </span>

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
                          ? 'Sandbox / Test'
                          : 'Live / Production'}
                    </span>

                    {gw.isFallback && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#1E3A5F] px-2 py-0.5 text-[10px] font-bold text-[#F6DF8F]">
                        <Sparkles className="h-2.5 w-2.5" /> Fallback
                      </span>
                    )}
                  </div>

                  {/* Compact Info Details */}
                  <div className="mt-4 space-y-1.5 rounded-xl bg-slate-50 border border-slate-100 p-3 text-[11px] text-slate-600">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Fee Policy</span>
                      <span className="font-semibold text-slate-800">
                        {gw.convenienceFeeBearer === 'USER'
                          ? gw.convenienceFeeType === 'FLAT'
                            ? `Parent Pays +₹${gw.convenienceFeeFlat}`
                            : `Parent Pays +${gw.convenienceFeePercent}%`
                          : 'School Bears Fee'}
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
                      <span className="text-slate-500">Last Connection Test</span>
                      <span
                        className={`font-semibold ${
                          gw.lastTestOk === true
                            ? 'text-emerald-700'
                            : gw.lastTestOk === false
                              ? 'text-rose-600'
                              : 'text-slate-400'
                        }`}
                      >
                        {gw.lastTestOk === true
                          ? 'Passed'
                          : gw.lastTestOk === false
                            ? 'Failed'
                            : 'Not tested'}
                      </span>
                    </div>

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
                    {gw.updatedAt ? `Updated ${formatRelativeTime(gw.updatedAt)}` : 'Not configured yet'}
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

      {/* 3. Recent Transactions Health Check (Last 24 Hours) & Audit Trail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 24-Hour Health Check Widget */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#1E3A5F] flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#D4AF37]" />
                Recent Transactions Health Check (Last 24 Hours)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Monitor per-gateway success rate and API response time to spot downtime immediately.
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
                            <span className="rounded bg-emerald-100 px-1.5 py-0.2 text-[9.5px] font-bold text-emerald-800">
                              PRIMARY
                            </span>
                          )}
                          {row.isFallback && (
                            <span className="rounded bg-[#1E3A5F]/10 px-1.5 py-0.2 text-[9.5px] font-bold text-[#1E3A5F]">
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
                  Every key update, mode switch &amp; connection test (secrets redacted).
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
                {data.recentAudit.slice(0, 10).map((entry) => (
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
                      {entry.actorName} · {formatRelativeTime(entry.at)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600 flex items-start gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              Key encryption:{' '}
              <strong>
                {data.encryptionKeySource === 'env'
                  ? 'PAYMENT_CONFIG_KEY (.env)'
                  : 'Local AES-256 Keystore (data/.payment-master-key)'}
              </strong>
              . In-memory adapter cache refreshes immediately on save.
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
    </div>
  );
}
