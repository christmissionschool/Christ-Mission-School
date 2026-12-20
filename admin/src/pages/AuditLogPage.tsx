import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, RefreshCw, ScrollText, Search } from 'lucide-react';
import { auditApi } from '../services/api';
import type { AuditRecord } from '../types';
import { useToast } from '../context/ToastContext';
import { EmptyState } from '../components/ui/EmptyState';
import { TableSkeleton } from '../components/ui/Skeletons';
import { exportTable } from '../lib/exportUtils';

const MODULES: Array<{ value: string; label: string }> = [
  { value: '', label: 'All areas' },
  { value: 'admissions', label: 'Admissions' },
  { value: 'form-editor', label: 'Admission form & fee' },
  { value: 'payments', label: 'Payments & gateway' },
  { value: 'staff', label: 'Staff accounts & photos' },
  { value: 'settings', label: 'Site settings' },
];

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
    : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Read-only, append-only log of critical actions (who, what, when, before → after). */
export function AuditLogPage() {
  const { notify } = useToast();
  const [rows, setRows] = useState<AuditRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [actor, setActor] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await auditApi.list({ q: q.trim(), module: moduleFilter, actor, from, to, limit: 1000 });
      setRows(res.rows);
      setTotal(res.total);
    } catch (err) {
      notify('Could not load the audit log', err instanceof Error ? err.message : 'Please try again.', 'error');
    } finally {
      setLoading(false);
    }
  }, [q, moduleFilter, actor, from, to, notify]);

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
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Audit Log</h2>
          <p className="text-sm text-slate-500">
            Every important change — status decisions, document checks, deletions, staff access and site settings. Entries cannot be edited or
            deleted.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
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

      {loading ? (
        <TableSkeleton rows={6} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<ScrollText className="h-6 w-6" />}
          title="No log entries yet"
          description="Actions such as approving applicants, verifying documents, changing staff access or turning on maintenance mode will appear here."
        />
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-100 bg-slate-50 px-4 py-2.5 text-[11px] text-slate-500">
            Showing {rows.length} of {total} entr{total === 1 ? 'y' : 'ies'}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-xs">
              <thead className="bg-slate-50 text-left text-[10.5px] uppercase tracking-wider text-slate-500">
                <tr>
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
                  return (
                    <tr key={r.id} className="align-top hover:bg-slate-50/60">
                      <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">{when(r.at)}</td>
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-slate-900">{r.actorName}</p>
                        <p className="text-[10.5px] text-slate-500">
                          {r.actorRole === 'super_admin' ? 'Super Admin' : r.actorRole === 'admission_admin' ? 'Admin' : r.actorRole}
                        </p>
                      </td>
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-[#1E3A5F]">{r.action}</p>
                        <p className="text-[10.5px] uppercase tracking-wider text-slate-400">{r.module}</p>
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
    </div>
  );
}
