import { useEffect, useMemo, useState } from 'react';
import { Inbox, Loader2, Mail, Phone, RefreshCw, Search, Trash2 } from 'lucide-react';
import { siteEnquiriesApi, type SiteEnquiry } from '../services/api';
import { useToast } from '../context/ToastContext';
import { ConfirmModal } from '../components/ui/ConfirmModal';

const STATUS_STYLE: Record<SiteEnquiry['status'], string> = {
  New: 'bg-amber-100 text-amber-800',
  Replied: 'bg-blue-100 text-blue-800',
  Closed: 'bg-slate-100 text-slate-600',
};

/** Messages sent by visitors through the website enquiry form. */
export function SiteEnquiriesPage() {
  const { notify } = useToast();
  const [items, setItems] = useState<SiteEnquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'All' | SiteEnquiry['status']>('All');
  const [toDelete, setToDelete] = useState<SiteEnquiry | null>(null);

  const load = () => {
    setLoading(true);
    siteEnquiriesApi
      .list()
      .then(setItems)
      .catch((e) => notify('Could not load messages', e instanceof Error ? e.message : '', 'error'))
      .finally(() => setLoading(false));
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(
      (i) => (filter === 'All' || i.status === filter) && (!q || `${i.name} ${i.phone} ${i.email} ${i.message}`.toLowerCase().includes(q))
    );
  }, [items, query, filter]);

  async function setStatus(item: SiteEnquiry, status: SiteEnquiry['status']) {
    try {
      const updated = await siteEnquiriesApi.setStatus(item.id, status);
      setItems((list) => list.map((i) => (i.id === item.id ? updated : i)));
    } catch (e) {
      notify('Could not update', e instanceof Error ? e.message : '', 'error');
    }
  }

  async function remove() {
    if (!toDelete) return;
    try {
      await siteEnquiriesApi.remove(toDelete.id);
      setItems((list) => list.filter((i) => i.id !== toDelete.id));
      notify('Message deleted', '', 'info');
    } catch (e) {
      notify('Could not delete', e instanceof Error ? e.message : '', 'error');
    } finally {
      setToDelete(null);
    }
  }

  const newCount = items.filter((i) => i.status === 'New').length;

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Website Messages</h1>
          <p className="text-xs text-slate-500">
            Sent through the “Send us a message” form on the website. {newCount ? `${newCount} new.` : ''}
          </p>
        </div>
        <button type="button" onClick={load} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, phone or message" className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-[#1E3A5F] focus:outline-none" />
        </label>
        {(['All', 'New', 'Replied', 'Closed'] as const).map((f) => (
          <button key={f} type="button" onClick={() => setFilter(f)} className={`rounded-xl px-3 py-2 text-xs font-semibold ${filter === f ? 'bg-[#1E3A5F] text-white' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>
            {f}
          </button>
        ))}
      </div>
      {loading ? (
        <div className="flex items-center justify-center py-16 text-sm text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading…
        </div>
      ) : !shown.length ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center">
          <Inbox className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-slate-700">No messages{filter !== 'All' || query ? ' match' : ' yet'}</p>
          <p className="text-xs text-slate-500">Messages sent through the “Send us a message” form at the bottom of the website’s pages will appear here.</p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {shown.map((i) => (
            <li key={i.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{i.name}</p>
                  <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
                    <a href={`tel:${i.phone.replace(/[\s-]/g, '')}`} className="inline-flex items-center gap-1 hover:text-[#1E3A5F]">
                      <Phone className="h-3 w-3" /> {i.phone}
                    </a>
                    {i.email && (
                      <a href={`mailto:${i.email}`} className="inline-flex items-center gap-1 hover:text-[#1E3A5F]">
                        <Mail className="h-3 w-3" /> {i.email}
                      </a>
                    )}
                    <span>
                      {new Date(i.createdAt).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      {i.page ? ` · from ${i.page}` : ''}
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <select
                    value={i.status}
                    onChange={(e) => void setStatus(i, e.target.value as SiteEnquiry['status'])}
                    aria-label={`Status of message from ${i.name}`}
                    className={`rounded-full border-0 px-2.5 py-1 text-[11px] font-semibold ${STATUS_STYLE[i.status]}`}
                  >
                    <option>New</option>
                    <option>Replied</option>
                    <option>Closed</option>
                  </select>
                  <button type="button" onClick={() => setToDelete(i)} aria-label={`Delete message from ${i.name}`} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <p className="mt-2.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{i.message}</p>
            </li>
          ))}
        </ul>
      )}
      <ConfirmModal
        open={toDelete !== null}
        title="Delete this message?"
        description="It is removed for everyone. This cannot be undone."
        confirmLabel="Delete"
        destructive
        onCancel={() => setToDelete(null)}
        onConfirm={() => void remove()}
      />
    </div>
  );
}
