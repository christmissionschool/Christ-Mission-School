import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, FileSpreadsheet, HandCoins, IndianRupee, Plus, Printer, RefreshCw, Search, X } from 'lucide-react';
import { admissionsApi, paymentsApi } from '../services/api';
import type { LedgerStatus, PaymentRecord, PaymentType } from '../types';
import { useToast } from '../context/ToastContext';
import { EmptyState } from '../components/ui/EmptyState';
import { KpiSkeletonGrid, TableSkeleton } from '../components/ui/Skeletons';
import { admissionFeeRows } from '../lib/smart';
import { exportTable, formatDate, formatINR } from '../lib/exportUtils';
import { escapeHtml, localDateYmd } from '../lib/sanitize';
import { useEscapeKey } from '../lib/useEscapeKey';

const TYPE_LABEL: Record<PaymentType, string> = {
  admission: 'Admission fee',
  careers: 'Careers fee',
  donation: 'Donation',
  other: 'Other',
};
const TYPE_COLOR: Record<PaymentType, string> = {
  admission: '#1E3A5F',
  careers: '#0D9488',
  donation: '#D4AF37',
  other: '#94A3B8',
};
const STATUSES: LedgerStatus[] = ['Initiated', 'Paid', 'Failed', 'Refunded', 'Cancelled'];
const STATUS_STYLE: Record<LedgerStatus, string> = {
  Initiated: 'bg-amber-50 text-amber-800 border-amber-200',
  Paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Failed: 'bg-rose-50 text-rose-700 border-rose-200',
  Refunded: 'bg-slate-100 text-slate-700 border-slate-200',
  Cancelled: 'bg-slate-100 text-slate-500 border-slate-200',
};

/** Rows counted in money totals: admission fees come from admission records or manual offline ledger entries; gateway/admin_entry rows are excluded to prevent double counting. */
export function countsTowardTotals(p: PaymentRecord) {
  return p.status === 'Paid' && (p.type !== 'admission' || p.source === 'admission-record' || p.source === 'offline');
}

export function PaymentsPage() {
  const { notify } = useToast();
  const [params] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<PaymentRecord[]>([]);
  const [tab, setTab] = useState<'ALL' | PaymentType>((params.get('type') as PaymentType) || 'ALL');
  const [status, setStatus] = useState(params.get('status') || 'ALL');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  useEffect(() => {
    if (params.get('status') !== null) setStatus(params.get('status') || 'ALL');
    if (params.get('type') !== null) setTab((params.get('type') as PaymentType) || 'ALL');
  }, [params]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const [ledger, admissions] = await Promise.all([paymentsApi.list(), admissionsApi.list()]);
      setRows(
        [...ledger, ...admissionFeeRows(admissions)].sort(
          (a, b) => new Date(b.paidAt || b.createdAt).getTime() - new Date(a.paidAt || a.createdAt).getTime()
        )
      );
    } catch (err) {
      notify('Could not load payments', (err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((p) => {
      if (tab !== 'ALL' && p.type !== tab) return false;
      if (status !== 'ALL' && p.status !== status) return false;
      const day = (p.paidAt || p.createdAt || '').slice(0, 10);
      if (from && day < from) return false;
      if (to && day > to) return false;
      if (!q) return true;
      return [p.id, p.purpose, p.payer.name, p.payer.phone, p.payer.email, p.reference, p.method].join(' ').toLowerCase().includes(q);
    });
  }, [rows, tab, status, search, from, to]);

  const totals = useMemo(() => {
    const sum = (list: PaymentRecord[]) => list.filter(countsTowardTotals).reduce((s, p) => s + p.amount, 0);
    const thisMonth = localDateYmd().slice(0, 7);
    const donations = rows.filter((p) => p.type === 'donation');
    return {
      all: sum(rows),
      month: sum(rows.filter((p) => (p.paidAt || p.createdAt).slice(0, 7) === thisMonth)),
      admission: sum(rows.filter((p) => p.type === 'admission')),
      careers: sum(rows.filter((p) => p.type === 'careers')),
      donation: sum(donations),
      donors: new Set(donations.filter((p) => p.status === 'Paid').map((p) => (p.payer.phone || p.payer.email || p.payer.name).toLowerCase())).size,
      pending: rows.filter((p) => p.status === 'Initiated' && !p.readOnly).length,
      filteredSum: sum(filtered),
    };
  }, [rows, filtered]);

  const monthly = useMemo(() => {
    const months: { key: string; label: string; admission: number; careers: number; donation: number; other: number }[] = [];
    const d = new Date();
    d.setDate(1);
    for (let i = 5; i >= 0; i--) {
      const m = new Date(d.getFullYear(), d.getMonth() - i, 1);
      months.push({
        key: `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`,
        label: m.toLocaleDateString('en-IN', { month: 'short' }),
        admission: 0,
        careers: 0,
        donation: 0,
        other: 0,
      });
    }
    rows.filter(countsTowardTotals).forEach((p) => {
      const bucket = months.find((m) => m.key === (p.paidAt || p.createdAt).slice(0, 7));
      if (bucket) bucket[p.type] += p.amount;
    });
    return months;
  }, [rows]);

  const current = rows.find((p) => p.id === openId) || null;

  async function update(p: PaymentRecord, patch: Parameters<typeof paymentsApi.update>[1]) {
    try {
      const updated = await paymentsApi.update(p.id, patch);
      setRows((prev) => prev.map((r) => (r.id === p.id ? updated : r)));
      notify('Payment updated', p.id, 'success');
    } catch (err) {
      notify('Update failed', (err as Error).message, 'error');
    }
  }

  function doExport(format: 'csv' | 'excel') {
    if (!filtered.length) {
      notify('Nothing to export', 'No payments match your filters.', 'warning');
      return;
    }
    exportTable(
      format,
      'cms-payments',
      'Payments',
      ['ID', 'Date', 'Type', 'Purpose', 'Payer', 'Phone', 'Email', 'Amount (INR)', 'Status', 'Method', 'Reference', 'Source', 'Notes'],
      filtered.map((p) => [
        p.id,
        formatDate(p.paidAt || p.createdAt),
        TYPE_LABEL[p.type],
        p.purpose,
        p.payer.name,
        p.payer.phone,
        p.payer.email,
        p.amount,
        p.status,
        p.method,
        p.reference || '',
        p.source,
        p.notes || '',
      ])
    );
    notify('Exported', `${filtered.length} payment rows.`, 'success');
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <KpiSkeletonGrid count={5} />
        <TableSkeleton rows={6} />
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Payments &amp; Donations</h2>
          <p className="text-sm text-slate-500">Admission fees, careers application fees and donations in one ledger.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={load} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"><RefreshCw className="h-3.5 w-3.5" /> Refresh</button>
          <button onClick={() => doExport('csv')} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Download className="h-3.5 w-3.5" /> Export CSV</button>
          <button onClick={() => doExport('excel')} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"><FileSpreadsheet className="h-3.5 w-3.5" /> Export Excel</button>
          <button onClick={() => setShowAdd(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] px-3 py-2 text-xs font-semibold text-[#142845] hover:bg-[#E2C04D]"><Plus className="h-3.5 w-3.5" /> Record offline donation / payment</button>
        </div>
      </section>

      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { label: 'Total collected', value: formatINR(totals.all), sub: `${formatINR(totals.month)} this month` },
          { label: 'Admission fees', value: formatINR(totals.admission), sub: 'From admission records', type: 'admission' as const },
          { label: 'Careers fees', value: formatINR(totals.careers), sub: '₹100 per applicant', type: 'careers' as const },
          { label: 'Donations', value: formatINR(totals.donation), sub: `${totals.donors} donor${totals.donors === 1 ? '' : 's'}`, type: 'donation' as const },
          { label: 'Awaiting confirmation', value: String(totals.pending), sub: 'Online payments started', status: 'Initiated' },
        ].map((k) => (
          <button
            key={k.label}
            type="button"
            onClick={() => {
              if (k.type) setTab(k.type);
              if (k.status) setStatus(k.status);
            }}
            className="text-left rounded-2xl border border-slate-200 bg-white p-4 shadow-xs hover:border-[#1E3A5F]/40 hover:shadow-md transition"
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{k.label}</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">{k.value}</p>
            <p className="mt-1 text-xs text-slate-500">{k.sub}</p>
          </button>
        ))}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-slate-900">Money received, last 6 months</h3>
        <div className="mt-3 h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthly} margin={{ left: 8, right: 8 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
              <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`} width={70} />
              <Tooltip formatter={(v: number, n: string) => [formatINR(v), TYPE_LABEL[n as PaymentType] || n]} />
              <Legend formatter={(v) => TYPE_LABEL[v as PaymentType] || v} wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="admission" stackId="a" fill={TYPE_COLOR.admission} />
              <Bar dataKey="careers" stackId="a" fill={TYPE_COLOR.careers} />
              <Bar dataKey="donation" stackId="a" fill={TYPE_COLOR.donation} />
              <Bar dataKey="other" stackId="a" fill={TYPE_COLOR.other} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap gap-1.5 border-b border-slate-100 px-4 pt-3">
          {(['ALL', 'admission', 'careers', 'donation', 'other'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded-t-lg px-3 py-2 text-xs font-semibold ${tab === t ? 'border-b-2 border-[#1E3A5F] text-[#1E3A5F]' : 'text-slate-500 hover:text-slate-800'}`}
            >
              {t === 'ALL' ? 'All' : t === 'other' ? 'Other' : TYPE_LABEL[t] + 's'}
            </button>
          ))}
        </div>
        <div className="flex flex-col lg:flex-row gap-2.5 p-4 border-b border-slate-100">
          <label className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search payer, phone, reference, ID…"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-[#1E3A5F] focus:bg-white focus:outline-none"
            />
          </label>
          <select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
            <option value="ALL">All statuses</option>
            {STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
          <input type="date" aria-label="From date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          <input type="date" aria-label="To date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
        </div>
        <p className="px-4 py-2 text-xs text-slate-500">
          {filtered.length} rows · <strong className="text-slate-800">{formatINR(totals.filteredSum)}</strong> received in this view.
          Admission-fee totals come from admission records; gateway admission entries are listed for checking only.
        </p>

        {filtered.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={<IndianRupee className="h-5 w-5" />}
              title={rows.length ? 'No payments match your filters' : 'No payments yet'}
              description="Online payments started on the website, admission fees and offline donations you record appear here."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-3 py-3">Payer</th>
                  <th className="px-3 py-3">Type</th>
                  <th className="px-3 py-3 text-right">Amount</th>
                  <th className="px-3 py-3">Method</th>
                  <th className="px-3 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70 cursor-pointer" onClick={() => setOpenId(p.id)}>
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{formatDate(p.paidAt || p.createdAt)}</td>
                    <td className="px-3 py-3">
                      <p className="font-semibold text-slate-900">{p.payer.name || '—'}</p>
                      <p className="text-xs text-slate-500">{p.payer.phone || p.payer.email}</p>
                    </td>
                    <td className="px-3 py-3">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                        <span className="h-2 w-2 rounded-full" style={{ background: TYPE_COLOR[p.type] }} />
                        {TYPE_LABEL[p.type]}
                      </span>
                      <p className="text-[11px] text-slate-400">{p.source === 'offline' ? 'Recorded by staff' : p.source === 'gateway' ? 'Online gateway' : 'Admission record'}</p>
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-slate-900">{formatINR(p.amount)}</td>
                    <td className="px-3 py-3 text-xs text-slate-600">{p.method}</td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[p.status]}`}>{p.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {current && <PaymentDrawer p={current} onClose={() => setOpenId(null)} onUpdate={(patch) => update(current, patch)} />}
      {showAdd && (
        <OfflinePaymentModal
          onClose={() => setShowAdd(false)}
          onSaved={(p) => {
            setRows((prev) => [p, ...prev]);
            setShowAdd(false);
            notify('Recorded', `${formatINR(p.amount)} from ${p.payer.name}`, 'success');
          }}
        />
      )}
    </div>
  );
}

function PaymentDrawer({ p, onClose, onUpdate }: { p: PaymentRecord; onClose: () => void; onUpdate: (patch: Parameters<typeof paymentsApi.update>[1]) => void }) {
  useEscapeKey(true, onClose);
  const [notes, setNotes] = useState(p.notes || '');
  const [reference, setReference] = useState(p.reference || '');
  useEffect(() => {
    setNotes(p.notes || '');
    setReference(p.reference || '');
  }, [p.id, p.notes, p.reference]);

  function printReceipt() {
    const w = window.open('', '_blank', 'width=700,height=800');
    if (!w) return;
    try { w.opener = null; } catch { /* ignore */ }
    w.document.write(`<!DOCTYPE html><html><head><title>Receipt ${escapeHtml(p.id)}</title>
      <style>body{font-family:Georgia,serif;max-width:560px;margin:40px auto;color:#0B1B3E}h1{font-size:22px;margin:0}
      .sub{color:#555;font-size:13px}table{width:100%;border-collapse:collapse;margin-top:24px;font-family:Arial,sans-serif;font-size:14px}
      td{padding:8px;border-bottom:1px solid #ddd}td:first-child{color:#555;width:40%}.amt{font-size:20px;font-weight:bold}
      .foot{margin-top:32px;font-size:12px;color:#555;text-align:center}</style></head><body>
      <h1>Christ Mission School</h1><div class="sub">Mirganj, Purnea, Bihar – 854304 · cmsmirganj@gmail.com</div>
      <h2 style="font-size:16px;margin-top:28px">${p.type === 'donation' ? 'Donation Receipt' : 'Payment Receipt'}</h2>
      <table>
      <tr><td>Receipt no.</td><td>${escapeHtml(p.id)}</td></tr>
      <tr><td>Date</td><td>${escapeHtml(formatDate(p.paidAt || p.createdAt))}</td></tr>
      <tr><td>Received from</td><td>${escapeHtml(p.payer.name)}</td></tr>
      <tr><td>Purpose</td><td>${escapeHtml(p.purpose)}</td></tr>
      <tr><td>Method</td><td>${escapeHtml(p.method)}${p.reference ? ' · Ref ' + escapeHtml(p.reference) : ''}</td></tr>
      <tr><td>Amount</td><td class="amt">${escapeHtml(formatINR(p.amount))}</td></tr>
      </table>
      <p class="foot">Thank you for your support. "Serving the Lord through Education"</p>
      <script>window.onload=function(){window.print()}<\/script></body></html>`);
    w.document.close();
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40" onClick={onClose}>
      <aside role="dialog" aria-label={`Payment ${p.id}`} className="h-full w-full max-w-md overflow-y-auto bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <header className="flex items-start justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <p className="font-mono text-xs text-slate-500">{p.id}</p>
            <h3 className="text-lg font-bold text-slate-900">{formatINR(p.amount)} · {TYPE_LABEL[p.type]}</h3>
            <p className="text-sm text-slate-600">{p.payer.name}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </header>
        <div className="space-y-4 p-5 text-sm">
          <dl className="divide-y divide-slate-100 rounded-2xl border border-slate-200 px-4">
            {[
              ['Purpose', p.purpose],
              ['Status', p.status],
              ['Method', p.method],
              ['Reference', p.reference],
              ['Phone', p.payer.phone],
              ['Email', p.payer.email],
              ['Started', formatDate(p.createdAt)],
              ['Paid on', formatDate(p.paidAt)],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 py-1.5">
                <dt className="text-slate-500">{k}</dt>
                <dd className="text-right font-medium text-slate-800 break-all">{v || '—'}</dd>
              </div>
            ))}
          </dl>

          {p.readOnly ? (
            <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">This fee belongs to an admission record. Change it from Admission Monitoring.</p>
          ) : (
            <>
              <label className="block text-xs font-semibold text-slate-600">
                Status
                <select value={p.status} onChange={(e) => onUpdate({ status: e.target.value as LedgerStatus })} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal">
                  {STATUSES.map((s) => <option key={s}>{s}</option>)}
                </select>
              </label>
              <label className="block text-xs font-semibold text-slate-600">
                Bank / UTR reference
                <input value={reference} onChange={(e) => setReference(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal" />
              </label>
              <label className="block text-xs font-semibold text-slate-600">
                Notes
                <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal" />
              </label>
              <button
                disabled={notes === (p.notes || '') && reference === (p.reference || '')}
                onClick={() => onUpdate({ notes, reference })}
                className="rounded-lg bg-[#1E3A5F] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                Save
              </button>
            </>
          )}

          {p.status === 'Paid' && (
            <button onClick={printReceipt} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <Printer className="h-3.5 w-3.5" /> Print receipt
            </button>
          )}

          {p.auditLog?.length > 0 && (
            <ul className="space-y-2">
              {p.auditLog.map((e) => (
                <li key={e.id} className="text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">{e.action}</span> · {e.details}
                  <span className="block text-slate-400">{e.actorName} · {new Date(e.timestamp).toLocaleString('en-IN')}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}

function OfflinePaymentModal({ onClose, onSaved }: { onClose: () => void; onSaved: (p: PaymentRecord) => void }) {
  useEscapeKey(true, onClose);
  const { notify } = useToast();
  const [form, setForm] = useState({
    type: 'donation' as PaymentType,
    amount: '',
    purpose: 'Donation',
    method: 'Cash',
    reference: '',
    name: '',
    phone: '',
    email: '',
    notes: '',
    paidAt: localDateYmd(),
  });
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  async function save() {
    setSaving(true);
    try {
      const p = await paymentsApi.recordOffline({
        type: form.type,
        amount: Number(form.amount),
        purpose: form.purpose,
        method: form.method,
        reference: form.reference,
        payer: { name: form.name, phone: form.phone, email: form.email },
        notes: form.notes,
        paidAt: form.paidAt,
      });
      onSaved(p);
    } catch (err) {
      notify('Could not save', (err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  }

  const input = 'mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={onClose}>
      <div role="dialog" aria-label="Record offline payment" className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-900"><HandCoins className="h-5 w-5 text-[#B59224]" /> Record offline donation / payment</h3>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 text-xs font-semibold text-slate-600">
          <label>Type<select value={form.type} onChange={set('type')} className={input}>{(['donation', 'admission', 'careers', 'other'] as PaymentType[]).map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}</select></label>
          <label>Amount (₹)<input type="number" min="1" value={form.amount} onChange={set('amount')} className={input} /></label>
          <label className="col-span-2">Donor / payer name<input value={form.name} onChange={set('name')} className={input} /></label>
          <label>Phone<input value={form.phone} onChange={set('phone')} className={input} /></label>
          <label>Email<input type="email" value={form.email} onChange={set('email')} className={input} /></label>
          <label>Method<select value={form.method} onChange={set('method')} className={input}>{['Cash', 'Cheque', 'Bank Transfer', 'UPI', 'Other'].map((m) => <option key={m}>{m}</option>)}</select></label>
          <label>Date received<input type="date" value={form.paidAt} onChange={set('paidAt')} className={input} /></label>
          <label className="col-span-2">Purpose<input value={form.purpose} onChange={set('purpose')} className={input} /></label>
          <label className="col-span-2">Cheque no. / UTR reference<input value={form.reference} onChange={set('reference')} className={input} /></label>
          <label className="col-span-2">Notes<textarea rows={2} value={form.notes} onChange={set('notes')} className={input} /></label>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700">Cancel</button>
          <button disabled={saving || !form.name.trim() || !(Number(form.amount) > 0)} onClick={save} className="rounded-xl bg-[#1E3A5F] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Save</button>
        </div>
      </div>
    </div>
  );
}
