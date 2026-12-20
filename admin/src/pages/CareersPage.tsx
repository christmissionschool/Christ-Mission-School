import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Briefcase,
  CalendarClock,
  CloudUpload,
  Download,
  FileSpreadsheet,
  FileText,
  Mail,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { careersApi } from '../services/api';
import type { CareerApplication, CareerStatus } from '../types';
import { useToast } from '../context/ToastContext';
import { EmptyState } from '../components/ui/EmptyState';
import { KpiSkeletonGrid, TableSkeleton } from '../components/ui/Skeletons';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { careerFit } from '../lib/smart';
import { daysAgo, exportTable, formatDate } from '../lib/exportUtils';

export const CAREER_STATUSES: CareerStatus[] = [
  'New',
  'Under Review',
  'Shortlisted',
  'Interview Scheduled',
  'On Hold',
  'Hired',
  'Rejected',
];

const STATUS_STYLES: Record<CareerStatus, string> = {
  New: 'bg-sky-50 text-sky-700 border-sky-200',
  'Under Review': 'bg-amber-50 text-amber-800 border-amber-200',
  Shortlisted: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'Interview Scheduled': 'bg-violet-50 text-violet-700 border-violet-200',
  'On Hold': 'bg-slate-100 text-slate-700 border-slate-200',
  Hired: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
};

function CareerStatusBadge({ status }: { status: CareerStatus }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${STATUS_STYLES[status] || STATUS_STYLES.New}`}>
      {status}
    </span>
  );
}

function FitPill({ score }: { score: number }) {
  const tone =
    score >= 75
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : score >= 55
        ? 'bg-sky-50 text-sky-700 border-sky-200'
        : score >= 35
          ? 'bg-amber-50 text-amber-800 border-amber-200'
          : 'bg-slate-100 text-slate-600 border-slate-200';
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${tone}`} title="Smart fit score">
      <Sparkles className="h-3 w-3" />
      {score}
    </span>
  );
}

function digits(phone: string) {
  const d = String(phone || '').replace(/\D/g, '');
  return d.length === 10 ? `91${d}` : d;
}

export function CareersPage() {
  const { notify } = useToast();
  const [searchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<CareerApplication[]>([]);
  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [status, setStatus] = useState<string>(searchParams.get('status') || 'ALL');

  // Keep filters in step when arriving from the dashboard or global search
  useEffect(() => {
    if (searchParams.get('q') !== null) setSearch(searchParams.get('q') || '');
    if (searchParams.get('status') !== null) setStatus(searchParams.get('status') || 'ALL');
  }, [searchParams]);
  const [role, setRole] = useState('ALL');
  const [fitFilter, setFitFilter] = useState('ALL');
  const [sort, setSort] = useState<'newest' | 'fit' | 'oldest'>('newest');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkTarget, setBulkTarget] = useState<CareerStatus>('Under Review');
  const [openId, setOpenId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CareerApplication | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      setItems(await careersApi.list());
    } catch (err) {
      notify('Could not load job applications', (err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const withFit = useMemo(() => items.map((c) => ({ c, fit: careerFit(c) })), [items]);
  const roles = useMemo(
    () => Array.from(new Set(items.map((c) => c.position.role).filter(Boolean))).sort(),
    [items]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = withFit.filter(({ c, fit }) => {
      if (status !== 'ALL' && c.status !== status) return false;
      if (role !== 'ALL' && c.position.role !== role) return false;
      if (fitFilter === 'STRONG' && fit.score < 75) return false;
      if (fitFilter === 'GOOD' && (fit.score < 55 || fit.score >= 75)) return false;
      if (fitFilter === 'LOW' && fit.score >= 55) return false;
      if (!q) return true;
      return [c.id, c.personal.name, c.personal.email, c.personal.mobile, c.position.role, c.position.subject, c.education.qualification, c.skills]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
    return list.sort((a, b) => {
      if (sort === 'fit') return b.fit.score - a.fit.score;
      const diff = new Date(b.c.createdAt).getTime() - new Date(a.c.createdAt).getTime();
      return sort === 'newest' ? diff : -diff;
    });
  }, [withFit, search, status, role, fitFilter, sort]);

  const kpis = useMemo(() => {
    const open = items.filter((c) => !['Hired', 'Rejected'].includes(c.status));
    return {
      total: items.length,
      fresh: items.filter((c) => c.status === 'New').length,
      week: items.filter((c) => daysAgo(c.createdAt) <= 7).length,
      shortlisted: items.filter((c) => c.status === 'Shortlisted' || c.status === 'Interview Scheduled').length,
      hired: items.filter((c) => c.status === 'Hired').length,
      strongOpen: open.filter((c) => careerFit(c).score >= 75).length,
    };
  }, [items]);

  const browserOnlyCount = items.filter((c) => c.browserOnly).length;
  const current = items.find((c) => c.id === openId) || null;

  function replace(updated: CareerApplication) {
    setItems((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  }

  async function patch(c: CareerApplication, p: Parameters<typeof careersApi.update>[1], msg: string) {
    if (c.browserOnly) {
      notify('Sync first', 'This application is only in this browser. Use "Save to server" first.', 'warning');
      return;
    }
    try {
      replace(await careersApi.update(c.id, p));
      notify(msg, c.personal.name, 'success');
    } catch (err) {
      notify('Update failed', (err as Error).message, 'error');
    }
  }

  async function applyBulk() {
    const ids = Array.from(selected).filter((id) => !items.find((c) => c.id === id)?.browserOnly);
    if (!ids.length) return;
    setBusy(true);
    try {
      const all = await careersApi.bulkStatus(ids, bulkTarget);
      const byId = new Map(all.map((c) => [c.id, c]));
      setItems((prev) => prev.map((c) => byId.get(c.id) || c));
      setSelected(new Set());
      notify('Status updated', `Moved ${ids.length} application${ids.length === 1 ? '' : 's'} to "${bulkTarget}".`, 'success');
    } catch (err) {
      notify('Bulk update failed', (err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function sync() {
    setBusy(true);
    try {
      const n = await careersApi.syncBrowserRecords();
      notify('Saved to server', `${n} application${n === 1 ? '' : 's'} uploaded from this browser.`, 'success');
      await load();
    } catch (err) {
      notify('Sync failed', (err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await careersApi.remove(deleteTarget.id);
      setItems((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      setOpenId(null);
      notify('Application deleted', deleteTarget.id, 'info');
      setDeleteTarget(null);
    } catch (err) {
      notify('Delete failed', (err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  function doExport(format: 'csv' | 'excel') {
    if (!filtered.length) {
      notify('Nothing to export', 'No applications match your filters.', 'warning');
      return;
    }
    exportTable(
      format,
      'cms-job-applications',
      'Job Applications',
      ['Reference', 'Applied On', 'Status', 'Fit Score', 'Name', 'Mobile', 'Email', 'Position', 'Subject', 'Grade Level', 'Qualification', 'University', 'B.Ed.', 'Experience (yrs)', 'Current Employer', 'Expected Salary', 'Available From', 'Fee Reference', 'Rating', 'Notes'],
      filtered.map(({ c, fit }) => [
        c.id,
        formatDate(c.createdAt),
        c.status,
        fit.score,
        c.personal.name,
        c.personal.mobile,
        c.personal.email,
        c.position.role,
        c.position.subject,
        c.position.grade,
        c.education.qualification,
        c.education.university,
        c.education.bed,
        c.experience.years,
        c.experience.employer,
        c.experience.expectedSalary,
        c.position.joinDate,
        c.feePayment?.reference || '',
        c.rating || '',
        c.notes,
      ])
    );
    notify('Exported', `${filtered.length} job applications.`, 'success');
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <KpiSkeletonGrid count={5} />
        <TableSkeleton rows={6} />
      </div>
    );
  }

  const allVisibleSelected = filtered.length > 0 && filtered.every(({ c }) => selected.has(c.id));

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Job Applications</h2>
          <p className="text-sm text-slate-500">Teachers and staff who applied through the website's "Join Our Mission" page.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={load} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
          <button onClick={() => doExport('csv')} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
          <button onClick={() => doExport('excel')} className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-3 py-2 text-xs font-semibold text-white hover:bg-[#162C4A]">
            <FileSpreadsheet className="h-3.5 w-3.5" /> Export Excel
          </button>
        </div>
      </section>

      {browserOnlyCount > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm text-amber-900">
            <strong>{browserOnlyCount}</strong> application{browserOnlyCount === 1 ? ' was' : 's were'} found saved only in this browser (submitted before server saving was added).
          </p>
          <button disabled={busy} onClick={sync} className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60">
            <CloudUpload className="h-3.5 w-3.5" /> Save to server
          </button>
        </div>
      )}

      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { label: 'Total applications', value: kpis.total, sub: `${kpis.week} in the last 7 days` },
          { label: 'Awaiting review', value: kpis.fresh, sub: 'Status "New"', onClick: () => setStatus('New') },
          { label: 'Strong matches open', value: kpis.strongOpen, sub: 'Fit score 75+', onClick: () => { setFitFilter('STRONG'); setStatus('ALL'); } },
          { label: 'Shortlisted / interview', value: kpis.shortlisted, sub: 'In the hiring pipeline' },
          { label: 'Hired', value: kpis.hired, sub: 'Joined the mission' },
        ].map((k) => (
          <button
            key={k.label}
            type="button"
            onClick={k.onClick}
            className={`text-left rounded-2xl border border-slate-200 bg-white p-4 shadow-xs ${k.onClick ? 'hover:border-[#1E3A5F]/40 hover:shadow-md' : 'cursor-default'} transition`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{k.label}</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">{k.value}</p>
            <p className="mt-1 text-xs text-slate-500">{k.sub}</p>
          </button>
        ))}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col lg:flex-row gap-2.5 p-4 border-b border-slate-100">
          <label className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, email, subject, qualification, reference…"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-[#1E3A5F] focus:bg-white focus:outline-none"
            />
          </label>
          <select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
            <option value="ALL">All statuses</option>
            {CAREER_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
          <select aria-label="Filter by position" value={role} onChange={(e) => setRole(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
            <option value="ALL">All positions</option>
            {roles.map((r) => <option key={r}>{r}</option>)}
          </select>
          <select aria-label="Filter by fit" value={fitFilter} onChange={(e) => setFitFilter(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
            <option value="ALL">Any fit score</option>
            <option value="STRONG">Strong match (75+)</option>
            <option value="GOOD">Good match (55–74)</option>
            <option value="LOW">Below 55</option>
          </select>
          <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
            <option value="newest">Newest first</option>
            <option value="fit">Best fit first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </div>

        {selected.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 bg-[#1E3A5F]/5 px-4 py-2.5 text-sm">
            <span className="font-semibold text-[#1E3A5F]">{selected.size} selected</span>
            <span className="text-slate-500">→ move to</span>
            <select aria-label="Bulk status" value={bulkTarget} onChange={(e) => setBulkTarget(e.target.value as CareerStatus)} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm">
              {CAREER_STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
            <button disabled={busy} onClick={applyBulk} className="rounded-lg bg-[#1E3A5F] px-3 py-1 text-xs font-semibold text-white disabled:opacity-60">Apply</button>
            <button onClick={() => setSelected(new Set())} className="text-xs font-semibold text-slate-500 hover:underline">Clear</button>
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={<Briefcase className="h-5 w-5" />}
              title={items.length ? 'No applications match your filters' : 'No job applications yet'}
              description={items.length ? 'Clear the search or widen the filters.' : 'Applications sent from the website careers page will appear here automatically.'}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3 w-8">
                    <input
                      type="checkbox"
                      aria-label="Select all"
                      checked={allVisibleSelected}
                      onChange={(e) => setSelected(e.target.checked ? new Set(filtered.map(({ c }) => c.id)) : new Set())}
                    />
                  </th>
                  <th className="px-3 py-3">Applicant</th>
                  <th className="px-3 py-3">Position</th>
                  <th className="px-3 py-3">Qualification</th>
                  <th className="px-3 py-3">Fit</th>
                  <th className="px-3 py-3">Applied</th>
                  <th className="px-3 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map(({ c, fit }) => (
                  <tr key={c.id} className="hover:bg-slate-50/70 cursor-pointer" onClick={() => setOpenId(c.id)}>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={`Select ${c.personal.name}`}
                        checked={selected.has(c.id)}
                        onChange={(e) => {
                          const next = new Set(selected);
                          if (e.target.checked) next.add(c.id);
                          else next.delete(c.id);
                          setSelected(next);
                        }}
                      />
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-semibold text-slate-900">{c.personal.name || '—'}</p>
                      <p className="text-xs text-slate-500">{c.personal.mobile} {c.browserOnly && <span className="ml-1 rounded bg-amber-100 px-1.5 text-[10px] font-semibold text-amber-800">browser only</span>}</p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-medium text-slate-800">{c.position.role || '—'}</p>
                      <p className="text-xs text-slate-500">{c.position.subject}</p>
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-700">
                      {c.education.qualification || '—'}
                      <p className="text-slate-500">B.Ed.: {c.education.bed || '—'} · {c.experience.years || 0} yrs</p>
                    </td>
                    <td className="px-3 py-3"><FitPill score={fit.score} /></td>
                    <td className="px-3 py-3 text-xs text-slate-600 whitespace-nowrap">{formatDate(c.createdAt)}</td>
                    <td className="px-3 py-3"><CareerStatusBadge status={c.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {current && (
        <CareerDrawer
          c={current}
          onClose={() => setOpenId(null)}
          onPatch={(p, msg) => patch(current, p, msg)}
          onDelete={() => setDeleteTarget(current)}
          onResume={() => careersApi.downloadResume(current).catch((err) => notify('Resume', (err as Error).message, 'warning'))}
        />
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete this job application?"
        description={`This permanently removes ${deleteTarget?.personal.name || 'the applicant'} (${deleteTarget?.id}) and their stored resume.`}
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function CareerDrawer({
  c,
  onClose,
  onPatch,
  onDelete,
  onResume,
}: {
  c: CareerApplication;
  onClose: () => void;
  onPatch: (p: Parameters<typeof careersApi.update>[1], msg: string) => void;
  onDelete: () => void;
  onResume: () => void;
}) {
  const fit = careerFit(c);
  const [notes, setNotes] = useState(c.notes || '');
  const [iv, setIv] = useState({ date: c.interview?.date || '', time: c.interview?.time || '10:00', location: c.interview?.location || 'School office, Mirganj' });

  useEffect(() => {
    setNotes(c.notes || '');
    setIv({ date: c.interview?.date || '', time: c.interview?.time || '10:00', location: c.interview?.location || 'School office, Mirganj' });
  }, [c.id, c.notes, c.interview]);

  const firstName = (c.personal.name || '').split(' ')[0];
  const waText = encodeURIComponent(
    `Dear ${firstName}, thank you for applying for the ${c.position.role || 'teaching'} post at Christ Mission School, Purnea (ref ${c.id}). `
  );

  const Row = ({ k, v }: { k: string; v?: string }) => (
    <div className="flex justify-between gap-3 py-1.5 text-sm">
      <span className="text-slate-500">{k}</span>
      <span className="text-right font-medium text-slate-800 break-words">{v || '—'}</span>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40" onClick={onClose}>
      <aside
        role="dialog"
        aria-label={`Job application ${c.id}`}
        className="h-full w-full max-w-xl overflow-y-auto bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-100 bg-white px-5 py-4">
          <div>
            <p className="font-mono text-xs text-slate-500">{c.id}</p>
            <h3 className="text-lg font-bold text-slate-900">{c.personal.name}</h3>
            <p className="text-sm text-slate-600">{c.position.role}{c.position.subject ? ` · ${c.position.subject}` : ''}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </header>

        <div className="space-y-5 p-5">
          <div className="flex flex-wrap gap-2">
            {c.personal.mobile && (
              <a href={`tel:${c.personal.mobile}`} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Phone className="h-3.5 w-3.5" /> Call</a>
            )}
            {c.personal.mobile && (
              <a href={`https://wa.me/${digits(c.personal.mobile)}?text=${waText}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"><MessageCircle className="h-3.5 w-3.5" /> WhatsApp</a>
            )}
            {c.personal.email && (
              <a href={`mailto:${c.personal.email}?subject=${encodeURIComponent(`Your application to Christ Mission School (${c.id})`)}`} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Mail className="h-3.5 w-3.5" /> Email</a>
            )}
            {c.resume && (
              <button onClick={onResume} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"><FileText className="h-3.5 w-3.5" /> Resume</button>
            )}
          </div>

          <section className="rounded-2xl border border-[#D4AF37]/40 bg-[#FDF8E7] p-4">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-[#1E3A5F]"><Sparkles className="h-4 w-4 text-[#B59224]" /> Smart fit: {fit.label}</p>
              <FitPill score={fit.score} />
            </div>
            <div className="mt-2 h-2 rounded-full bg-white">
              <div className="h-2 rounded-full bg-[#1E3A5F]" style={{ width: `${fit.score}%` }} />
            </div>
            {fit.reasons.length > 0 && <ul className="mt-3 space-y-1 text-xs text-slate-700">{fit.reasons.map((r) => <li key={r}>✓ {r}</li>)}</ul>}
            {fit.gaps.length > 0 && <ul className="mt-1 space-y-1 text-xs text-slate-500">{fit.gaps.map((r) => <li key={r}>• {r}</li>)}</ul>}
            <p className="mt-2 text-[11px] text-slate-500">Rule-based guide using the school's stated requirements. It does not replace your judgement.</p>
          </section>

          <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs font-semibold text-slate-600">
              Status
              <select
                value={c.status}
                onChange={(e) => onPatch({ status: e.target.value as CareerStatus }, `Status: ${e.target.value}`)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal"
              >
                {CAREER_STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
            <div className="text-xs font-semibold text-slate-600">
              Your rating
              <div className="mt-1.5 flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} aria-label={`Rate ${n}`} onClick={() => onPatch({ rating: c.rating === n ? 0 : n }, `Rated ${n}/5`)}>
                    <Star className={`h-6 w-6 ${n <= (c.rating || 0) ? 'fill-[#D4AF37] text-[#D4AF37]' : 'text-slate-300'}`} />
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 p-4">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-900"><CalendarClock className="h-4 w-4" /> Interview</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <input type="date" aria-label="Interview date" value={iv.date} onChange={(e) => setIv({ ...iv, date: e.target.value })} className="rounded-lg border border-slate-200 px-2 py-1.5 text-sm" />
              <input type="time" aria-label="Interview time" value={iv.time} onChange={(e) => setIv({ ...iv, time: e.target.value })} className="rounded-lg border border-slate-200 px-2 py-1.5 text-sm" />
              <input aria-label="Interview location" value={iv.location} onChange={(e) => setIv({ ...iv, location: e.target.value })} className="col-span-2 rounded-lg border border-slate-200 px-2 py-1.5 text-sm" />
            </div>
            <div className="mt-2 flex gap-2">
              <button
                disabled={!iv.date}
                onClick={() => onPatch({ interview: iv, status: 'Interview Scheduled' }, 'Interview scheduled')}
                className="rounded-lg bg-[#1E3A5F] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                Save interview
              </button>
              {c.interview && <button onClick={() => onPatch({ interview: null }, 'Interview cleared')} className="text-xs font-semibold text-slate-500 hover:underline">Clear</button>}
            </div>
          </section>

          <section>
            <label className="text-xs font-semibold text-slate-600" htmlFor="career-notes">Internal notes</label>
            <textarea id="career-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" placeholder="Call outcome, demo class feedback, references…" />
            <button disabled={notes === (c.notes || '')} onClick={() => onPatch({ notes }, 'Notes saved')} className="mt-1 rounded-lg bg-[#1E3A5F] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Save notes</button>
          </section>

          <section className="divide-y divide-slate-100 rounded-2xl border border-slate-200 px-4">
            <Row k="Mobile" v={c.personal.mobile} />
            <Row k="Email" v={c.personal.email} />
            <Row k="Date of birth" v={c.personal.dob} />
            <Row k="Gender" v={c.personal.gender} />
            <Row k="Address" v={c.personal.address} />
            <Row k="Grade level" v={c.position.grade} />
            <Row k="Available from" v={c.position.joinDate} />
            <Row k="Qualification" v={c.education.qualification} />
            <Row k="University / year" v={[c.education.university, c.education.year].filter(Boolean).join(', ')} />
            <Row k="B.Ed." v={c.education.bed} />
            <Row k="Experience" v={c.experience.years ? `${c.experience.years} years` : ''} />
            <Row k="Current employer" v={[c.experience.designation, c.experience.employer].filter(Boolean).join(' at ')} />
            <Row k="Expected salary" v={c.experience.expectedSalary} />
            <Row k="Languages" v={c.languages} />
            <Row k="Skills" v={c.skills} />
            <Row k="Application fee" v={c.feePayment ? `₹${c.feePayment.amount} · ${c.feePayment.method} · ${c.feePayment.reference}` : 'Not linked'} />
            <Row k="Resume" v={c.resume ? `${c.resume.name}${c.resume.storedFile ? '' : ' (file not on server)'}` : ''} />
          </section>

          {c.coverLetter && (
            <section>
              <p className="text-xs font-semibold text-slate-600">Cover letter</p>
              <p className="mt-1 whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-sm text-slate-700">{c.coverLetter}</p>
            </section>
          )}

          {c.auditLog?.length > 0 && (
            <section>
              <p className="text-xs font-semibold text-slate-600">Activity</p>
              <ul className="mt-2 space-y-2">
                {c.auditLog.slice(0, 12).map((e) => (
                  <li key={e.id} className="text-xs text-slate-600">
                    <span className="font-semibold text-slate-800">{e.action}</span> · {e.details}
                    <span className="block text-slate-400">{e.actorName} · {new Date(e.timestamp).toLocaleString('en-IN')}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {!c.browserOnly && (
            <button onClick={onDelete} className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:underline">
              <Trash2 className="h-3.5 w-3.5" /> Delete application
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}
