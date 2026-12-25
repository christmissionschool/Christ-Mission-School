import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Clock,
  Download,
  Lock,
  RefreshCw,
  ScrollText,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { auditApi } from '../services/api';
import type { AuditRecord } from '../types';
import { useToast } from '../context/ToastContext';
import {
  AUDIT_LOG_RETENTION_MONTHS,
  formatDisplayDate,
  getAuditLogCutoff,
  isAuditLogOlderThanRetention,
} from '../lib/confirmedStatus';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { TableSkeleton } from '../components/ui/Skeletons';
import { exportTable } from '../lib/exportUtils';

const MODULES: Array<{ value: string; label: string }> = [
  { value: '', label: 'All areas' },
  { value: 'admissions', label: 'Admissions' },
  { value: 'payments', label: 'Payments & gateways' },
  { value: 'users', label: 'Staff accounts & photos' },
  { value: 'auth', label: 'Sign-ins & security' },
  { value: 'content', label: 'Pages, media, news & life' },
  { value: 'careers', label: 'Job applications' },
  { value: 'settings', label: 'Site settings & form editor' },
  { value: 'retention', label: 'Data retention & cleanup' },
];

type CleanupConfirmState =
  | { mode: 'all_eligible'; count: number }
  | { mode: 'selected'; ids: string[]; count: number }
  | null;

function describe(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'object') return String(value);
  return Object.entries(value as Record<string, unknown>)
    .map(([k, v]) => `${k}: ${typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v)}`)
    .join(' · ');
}

function when(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
}

/** Audit log with automated 6-month retention and manual cleanup for 6+ month old entries. */
export function AuditLogPage() {
  const { notify } = useToast();
  const [rows, setRows] = useState<AuditRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [eligibleCount, setEligibleCount] = useState(0);
  const [cutoffDate, setCutoffDate] = useState<string>(() => getAuditLogCutoff().toISOString());
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [actor, setActor] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [eligibleOnly, setEligibleOnly] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  // Manual selection & cleanup confirmation state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [cleanupConfirm, setCleanupConfirm] = useState<CleanupConfirmState>(null);
  const [cleaning, setCleaning] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await auditApi.list({
        q: q.trim(),
        module: moduleFilter,
        actor,
        from,
        to,
        eligibleOnly,
        limit: 1000,
      });
      setRows(res.rows);
      setTotal(res.total);
      setEligibleCount(res.eligibleCount);
      setCutoffDate(res.cutoffDate);
      // Drop any selected IDs that are no longer present or no longer eligible
      const visibleEligibleSet = new Set(
        res.rows.filter((r) => isAuditLogOlderThanRetention(r.at)).map((r) => r.id)
      );
      setSelectedIds((prev) => {
        if (prev.size === 0) return prev;
        const next = new Set(Array.from(prev).filter((id) => visibleEligibleSet.has(id)));
        return next.size === prev.size ? prev : next;
      });
    } catch (err) {
      notify(
        'Could not load the audit log',
        err instanceof Error ? err.message : 'Please try again.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [q, moduleFilter, actor, from, to, eligibleOnly, notify]);

  useEffect(() => {
    const t = window.setTimeout(load, 250);
    return () => window.clearTimeout(t);
  }, [load]);

  // Remember everyone seen so far so the "person" list doesn't shrink while it is being used as a filter.
  const [knownActors, setKnownActors] = useState<Record<string, string>>({});
  useEffect(() => {
    setKnownActors((prev) => {
      const next = { ...prev };
      rows.forEach((r) => {
        next[r.actorId] = r.actorName;
      });
      return next;
    });
  }, [rows]);
  const actors = useMemo(() => Object.entries(knownActors), [knownActors]);

  const visibleEligibleIds = useMemo(
    () => rows.filter((r) => isAuditLogOlderThanRetention(r.at)).map((r) => r.id),
    [rows]
  );

  const allVisibleEligibleSelected =
    visibleEligibleIds.length > 0 && visibleEligibleIds.every((id) => selectedIds.has(id));

  function toggleRowSelection(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleToggleSelectAllEligible() {
    if (visibleEligibleIds.length === 0) return;
    if (allVisibleEligibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(visibleEligibleIds));
    }
  }

  async function handleConfirmCleanup() {
    if (!cleanupConfirm) return;
    setCleaning(true);
    try {
      const result =
        cleanupConfirm.mode === 'selected'
          ? await auditApi.cleanup({ mode: 'selected', ids: cleanupConfirm.ids })
          : await auditApi.cleanup({ mode: 'all_eligible' });

      setCleanupConfirm(null);
      setSelectedIds(new Set());

      if (result.deletedCount > 0) {
        notify(
          'Audit logs cleaned up',
          `Permanently deleted ${result.deletedCount} audit log record${result.deletedCount === 1 ? '' : 's'} older than ${AUDIT_LOG_RETENTION_MONTHS} months. Cleanup logged.`,
          'success'
        );
      } else {
        notify(
          'No eligible logs to remove',
          `No audit logs were older than ${AUDIT_LOG_RETENTION_MONTHS} months.`,
          'info'
        );
      }

      await load();
    } catch (err) {
      notify(
        'Cleanup failed',
        err instanceof Error ? err.message : 'Could not delete old audit logs.',
        'error'
      );
      setCleanupConfirm(null);
    } finally {
      setCleaning(false);
    }
  }

  function exportRows(format: 'csv' | 'excel') {
    if (!rows.length) {
      notify('Nothing to export', 'No log entries match the filters.', 'warning');
      return;
    }
    exportTable(
      format,
      'cms-audit-log',
      'Audit Log',
      ['When', 'Who', 'Role', 'Area', 'Action', 'Record', 'Details', 'Before', 'After', 'IP'],
      rows.map((r) => [
        when(r.at),
        r.actorName,
        r.actorRole,
        r.module,
        r.action,
        r.target,
        r.details,
        describe(r.before),
        describe(r.after),
        r.ip || '',
      ])
    );
  }

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      {/* Header & Toolbar */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Audit Log</h2>
          <p className="text-sm text-slate-500">
            Tracks critical changes across admissions, payments, staff, and site settings. Entries
            within the last 6 months are protected; older logs are eligible for automated or manual
            cleanup.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={eligibleCount === 0}
            onClick={() => setCleanupConfirm({ mode: 'all_eligible', count: eligibleCount })}
            title={
              eligibleCount === 0
                ? 'No audit logs are older than 6 months'
                : `Permanently delete ${eligibleCount} audit log(s) older than 6 months`
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-600 hover:text-white hover:border-rose-600 transition disabled:opacity-50 disabled:hover:bg-rose-50 disabled:hover:text-rose-700 disabled:hover:border-rose-200"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clean Up Old Logs (6+ Months)
            <span className="rounded-full bg-rose-600/15 px-1.5 py-0.5 text-[10.5px] font-bold">
              {eligibleCount}
            </span>
          </button>
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
          <button
            type="button"
            onClick={() => exportRows('csv')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={() => exportRows('excel')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-3 py-2 text-xs font-semibold text-white hover:bg-[#142845]"
          >
            <Download className="h-3.5 w-3.5 text-[#D4AF37]" /> Excel
          </button>
        </div>
      </div>

      {/* 6-Month Retention Policy & Quick Filter Strip */}
      <section className="rounded-2xl border border-[#1E3A5F]/15 bg-white px-4 py-3 shadow-2xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1E3A5F] px-3 py-1 text-[11px] font-bold text-[#F6DF8F]">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
            6-Month Auto-Retention Active
          </span>
          <span className="inline-flex items-center gap-1 text-slate-600">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            Cutoff date:{' '}
            <strong className="text-slate-900">{formatDisplayDate(cutoffDate)}</strong>
          </span>
          <span className="text-slate-300 hidden sm:inline">•</span>
          <span className="text-slate-600">
            <strong className={eligibleCount > 0 ? 'text-amber-700' : 'text-emerald-700'}>
              {eligibleCount}
            </strong>{' '}
            log{eligibleCount === 1 ? '' : 's'} older than 6 months
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setEligibleOnly(false)}
              className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                !eligibleOnly
                  ? 'bg-[#1E3A5F] text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Logs
            </button>
            <button
              type="button"
              onClick={() => setEligibleOnly(true)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold transition ${
                eligibleOnly
                  ? 'bg-amber-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Older than 6 Months
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  eligibleOnly ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
                }`}
              >
                {eligibleCount}
              </span>
            </button>
          </div>

          {visibleEligibleIds.length > 0 && (
            <button
              type="button"
              onClick={handleToggleSelectAllEligible}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 transition"
            >
              <CheckSquare className="h-3.5 w-3.5" />
              {allVisibleEligibleSelected
                ? 'Deselect All Eligible'
                : `Select All Eligible (${visibleEligibleIds.length})`}
            </button>
          )}
        </div>
      </section>

      {/* Search & Filter Controls */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
        <label className="relative col-span-2 md:col-span-2">
          <span className="sr-only">Search the log</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by application ID, name, action…"
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs focus:border-[#1E3A5F] focus:outline-none"
          />
        </label>
        <select
          value={moduleFilter}
          onChange={(e) => setModuleFilter(e.target.value)}
          aria-label="Filter by area"
          className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700"
        >
          {MODULES.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
        <select
          value={actor}
          onChange={(e) => setActor(e.target.value)}
          aria-label="Filter by person"
          className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700"
        >
          <option value="">Everyone</option>
          {actors.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <div className="flex gap-1.5">
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            aria-label="From date"
            className="w-1/2 rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs"
          />
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            aria-label="To date"
            className="w-1/2 rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs"
          />
        </div>
      </div>

      {/* Bulk Manual Deletion Bar (when eligible rows are checked) */}
      {selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs">
          <span className="font-bold text-rose-900">
            {selectedIds.size} eligible audit log{selectedIds.size === 1 ? '' : 's'} (6+ months
            old) selected for deletion
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {!allVisibleEligibleSelected && visibleEligibleIds.length > selectedIds.size && (
              <button
                type="button"
                onClick={handleToggleSelectAllEligible}
                className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100"
              >
                Select All Eligible ({visibleEligibleIds.length})
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                setCleanupConfirm({
                  mode: 'selected',
                  ids: Array.from(selectedIds),
                  count: selectedIds.size,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 shadow-2xs transition"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Selected ({selectedIds.size})
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:text-rose-950"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <TableSkeleton rows={6} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<ScrollText className="h-6 w-6" />}
          title={eligibleOnly ? 'No audit logs older than 6 months' : 'No log entries match'}
          description={
            eligibleOnly
              ? 'All audit logs are within the protected 6-month retention window. Nothing requires cleanup right now.'
              : 'Actions such as approving applicants, verifying documents, changing staff access or running retention cleanups appear here.'
          }
          action={
            eligibleOnly ? (
              <button
                type="button"
                onClick={() => setEligibleOnly(false)}
                className="rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#142845]"
              >
                View All Audit Logs
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-4 py-2.5 text-[11px] text-slate-500">
            <span>
              Showing <strong className="text-slate-800">{rows.length}</strong> of{' '}
              <strong className="text-slate-800">{total}</strong> entr
              {total === 1 ? 'y' : 'ies'}
            </span>
            <span>
              {visibleEligibleIds.length > 0
                ? `${visibleEligibleIds.length} eligible for cleanup (6+ months) in this view`
                : 'All entries in this view are within the 6-month protected window'}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-xs">
              <thead className="bg-slate-50 text-left text-[10.5px] uppercase tracking-wider text-slate-500 border-b border-slate-100">
                <tr>
                  <th className="px-3.5 py-2.5 w-10">
                    <input
                      type="checkbox"
                      checked={allVisibleEligibleSelected}
                      disabled={visibleEligibleIds.length === 0}
                      onChange={handleToggleSelectAllEligible}
                      aria-label="Select all eligible audit logs older than 6 months"
                      title={
                        visibleEligibleIds.length === 0
                          ? 'No eligible logs (6+ months old) in current view'
                          : 'Select all eligible logs (6+ months old)'
                      }
                      className="h-3.5 w-3.5 rounded accent-[#1E3A5F] disabled:opacity-35"
                    />
                  </th>
                  <th className="px-4 py-2.5 font-semibold">When</th>
                  <th className="px-4 py-2.5 font-semibold">Who</th>
                  <th className="px-4 py-2.5 font-semibold">Action</th>
                  <th className="px-4 py-2.5 font-semibold">Record</th>
                  <th className="px-4 py-2.5 font-semibold">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => {
                  const hasDiff = r.before !== undefined || r.after !== undefined;
                  const open = expanded === r.id;
                  const eligible = isAuditLogOlderThanRetention(r.at);
                  const checked = selectedIds.has(r.id);
                  return (
                    <tr
                      key={r.id}
                      className={`align-top transition ${
                        checked ? 'bg-rose-50/50' : 'hover:bg-slate-50/60'
                      }`}
                    >
                      <td className="px-3.5 py-2.5">
                        {eligible ? (
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleRowSelection(r.id)}
                            aria-label={`Select audit log ${r.action} from ${when(r.at)}`}
                            className="mt-0.5 h-3.5 w-3.5 rounded accent-rose-600"
                          />
                        ) : (
                          <span
                            title="Protected — within 6-month retention period"
                            className="inline-flex items-center justify-center text-slate-300 mt-0.5"
                          >
                            <Lock className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">
                        <p>{when(r.at)}</p>
                        {eligible && (
                          <span className="mt-1 inline-block rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[9.5px] font-bold text-amber-800">
                            6+ Months · Eligible
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-slate-900">{r.actorName}</p>
                        <p className="text-[10.5px] text-slate-500">
                          {r.actorRole === 'super_admin'
                            ? 'Super Admin'
                            : r.actorRole === 'admission_admin'
                              ? 'Admin'
                              : r.actorRole === 'system'
                                ? 'Automated System'
                                : r.actorRole}
                        </p>
                      </td>
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-[#1E3A5F]">{r.action}</p>
                        <p className="text-[10.5px] uppercase tracking-wider text-slate-400">
                          {r.module}
                        </p>
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{r.target || '—'}</td>
                      <td className="px-4 py-2.5 text-slate-600 max-w-[340px]">
                        {r.details && <p className="break-words">{r.details}</p>}
                        {hasDiff && (
                          <button
                            type="button"
                            onClick={() => setExpanded(open ? null : r.id)}
                            className="mt-1 text-[11px] font-semibold text-[#1E3A5F] hover:underline"
                          >
                            {open ? 'Hide changes' : 'Show before → after'}
                          </button>
                        )}
                        {open && (
                          <div className="mt-1.5 grid gap-1.5">
                            {r.before !== undefined && (
                              <pre className="whitespace-pre-wrap break-words rounded-lg bg-rose-50 px-2 py-1.5 text-[10.5px] text-rose-900">
                                Before: {JSON.stringify(r.before, null, 1)}
                              </pre>
                            )}
                            {r.after !== undefined && (
                              <pre className="whitespace-pre-wrap break-words rounded-lg bg-emerald-50 px-2 py-1.5 text-[10.5px] text-emerald-900">
                                After: {JSON.stringify(r.after, null, 1)}
                              </pre>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Safety Confirmation Modal */}
      <ConfirmModal
        open={Boolean(cleanupConfirm)}
        title={
          cleanupConfirm?.mode === 'selected'
            ? `Delete ${cleanupConfirm.count} Selected Audit Log${cleanupConfirm.count === 1 ? '' : 's'}?`
            : `Clean Up ${cleanupConfirm?.count || 0} Old Audit Log${cleanupConfirm?.count === 1 ? '' : 's'}?`
        }
        description={
          cleanupConfirm
            ? `This will permanently remove ${cleanupConfirm.count} audit log record${cleanupConfirm.count === 1 ? '' : 's'} dated on or before ${formatDisplayDate(cutoffDate)} (6+ months old). Recent logs within the 6-month retention window will never be affected. This cleanup action itself will be recorded in the Audit Log.`
            : ''
        }
        confirmLabel={`Permanently Delete (${cleanupConfirm?.count || 0})`}
        destructive
        busy={cleaning}
        onConfirm={handleConfirmCleanup}
        onCancel={() => {
          if (!cleaning) setCleanupConfirm(null);
        }}
      />
    </div>
  );
}
