import { useEffect, useMemo, useState } from 'react';
import { Camera, Edit3, Eye, EyeOff, ExternalLink, ImagePlus, Plus, Search, Star, Trash2, X } from 'lucide-react';
import { contentApi, lifeApi } from '../services/api';
import type { LifeCategory, LifeItem } from '../types';
import { useToast } from '../context/ToastContext';
import { EmptyState } from '../components/ui/EmptyState';
import { TableSkeleton } from '../components/ui/Skeletons';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { formatDate } from '../lib/exportUtils';

const CATEGORIES: LifeCategory[] = ['Activities', 'Events', 'Sports', 'Celebrations', 'Classroom', 'Campus Life'];

type Draft = Pick<LifeItem, 'title' | 'caption' | 'category' | 'date' | 'imageUrl' | 'status' | 'featured'>;

function today() {
  return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

const EMPTY: Draft = { title: '', caption: '', category: 'Activities', date: today(), imageUrl: '', status: 'Published', featured: false };

export function LifeAtCmsPage() {
  const { notify } = useToast();
  const [items, setItems] = useState<LifeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'ALL' | LifeCategory>('ALL');
  const [editing, setEditing] = useState<LifeItem | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<LifeItem | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    lifeApi
      .list()
      .then(setItems)
      .catch((err) => notify('Could not load Life at CMS', (err as Error).message, 'error'))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((i) => (category === 'ALL' || i.category === category) && (!q || `${i.title} ${i.caption}`.toLowerCase().includes(q)))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }, [items, search, category]);

  const published = items.filter((i) => i.status === 'Published').length;

  async function quickUpdate(item: LifeItem, patch: Partial<LifeItem>, msg: string) {
    try {
      const updated = await lifeApi.update(item.id, patch);
      setItems((prev) => prev.map((i) => (i.id === item.id ? updated : i)));
      notify(msg, item.title, 'success');
    } catch (err) {
      notify('Update failed', (err as Error).message, 'error');
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await lifeApi.remove(deleteTarget.id);
      setItems((prev) => prev.filter((i) => i.id !== deleteTarget.id));
      notify('Removed from Life at CMS', deleteTarget.title, 'info');
      setDeleteTarget(null);
    } catch (err) {
      notify('Delete failed', (err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <TableSkeleton rows={6} />;

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Life at CMS</h2>
          <p className="text-sm text-slate-500">
            Pictures, events and activities shown in the "Moments from Campus" gallery on the public Life at CMS page.
            {' '}{published} live · {items.length - published} hidden
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="/life-at-cms.html#campus-moments" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            <ExternalLink className="h-3.5 w-3.5" /> View public page
          </a>
          <button
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] px-3 py-2 text-xs font-semibold text-[#142845] hover:bg-[#E2C04D]"
          >
            <Plus className="h-3.5 w-3.5" /> Add picture / event
          </button>
        </div>
      </section>

      <section className="flex flex-col sm:flex-row gap-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <label className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search titles and captions…"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-[#1E3A5F] focus:bg-white focus:outline-none"
          />
        </label>
        <select aria-label="Filter by category" value={category} onChange={(e) => setCategory(e.target.value as typeof category)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
          <option value="ALL">All categories</option>
          {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </section>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Camera className="h-5 w-5" />}
          title={items.length ? 'Nothing matches your search' : 'No pictures yet'}
          description={items.length ? 'Clear the search or category filter.' : 'Add your first picture of school life. It appears on the public Life at CMS page straight away.'}
        />
      ) : (
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((i) => (
            <article key={i.id} className={`overflow-hidden rounded-2xl border bg-white shadow-xs ${i.status === 'Hidden' ? 'border-dashed border-slate-300 opacity-70' : 'border-slate-200'}`}>
              <div className="relative aspect-[4/3] bg-slate-100">
                <img src={i.imageUrl} alt={i.title} className="h-full w-full object-cover" loading="lazy" />
                <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-[#1E3A5F]">{i.category}</span>
                {i.featured && <span className="absolute right-2 top-2 rounded-full bg-[#D4AF37] px-2 py-0.5 text-[11px] font-semibold text-[#142845]">Featured</span>}
                {i.status === 'Hidden' && <span className="absolute bottom-2 left-2 rounded-full bg-slate-900/80 px-2 py-0.5 text-[11px] font-semibold text-white">Hidden from website</span>}
              </div>
              <div className="p-4">
                <p className="text-xs text-slate-500">{formatDate(i.date)}</p>
                <h3 className="mt-0.5 font-semibold text-slate-900">{i.title}</h3>
                {i.caption && <p className="mt-1 line-clamp-2 text-sm text-slate-600">{i.caption}</p>}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <button onClick={() => { setEditing(i); setFormOpen(true); }} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Edit3 className="h-3.5 w-3.5" /> Edit</button>
                  <button onClick={() => quickUpdate(i, { status: i.status === 'Published' ? 'Hidden' : 'Published' }, i.status === 'Published' ? 'Hidden from website' : 'Shown on website')} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                    {i.status === 'Published' ? <><EyeOff className="h-3.5 w-3.5" /> Hide</> : <><Eye className="h-3.5 w-3.5" /> Show</>}
                  </button>
                  <button onClick={() => quickUpdate(i, { featured: !i.featured }, i.featured ? 'Unfeatured' : 'Featured first')} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Star className={`h-3.5 w-3.5 ${i.featured ? 'fill-[#D4AF37] text-[#D4AF37]' : ''}`} /> Feature</button>
                  <button onClick={() => setDeleteTarget(i)} className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50" aria-label={`Delete ${i.title}`}><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              </div>
            </article>
          ))}
        </section>
      )}

      {formOpen && (
        <LifeForm
          initial={editing}
          onClose={() => setFormOpen(false)}
          onSaved={(saved, isNew) => {
            setItems((prev) => (isNew ? [saved, ...prev] : prev.map((p) => (p.id === saved.id ? saved : p))));
            setFormOpen(false);
            notify(isNew ? 'Added to Life at CMS' : 'Saved', saved.title, 'success');
          }}
        />
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Remove this from Life at CMS?"
        description={`"${deleteTarget?.title}" will no longer appear on the website. The picture file stays in the Media Library.`}
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function LifeForm({ initial, onClose, onSaved }: { initial: LifeItem | null; onClose: () => void; onSaved: (item: LifeItem, isNew: boolean) => void }) {
  const [d, setD] = useState<Draft>(
    initial
      ? { title: initial.title, caption: initial.caption, category: initial.category, date: initial.date, imageUrl: initial.imageUrl, status: initial.status, featured: initial.featured }
      : { ...EMPTY, date: today() }
  );
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const up = await contentApi.uploadImage(file, d.title || file.name);
      setD((prev) => ({ ...prev, imageUrl: up.url }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploading(false);
    }
  }

  async function save() {
    setError('');
    if (!d.title.trim()) return setError('Please add a title.');
    if (!d.imageUrl) return setError('Please upload a picture.');
    setSaving(true);
    try {
      const saved = initial ? await lifeApi.update(initial.id, d) : await lifeApi.create(d);
      onSaved(saved, !initial);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const input = 'mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={onClose}>
      <div role="dialog" aria-label={initial ? 'Edit Life at CMS item' : 'Add Life at CMS item'} className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">{initial ? 'Edit picture / event' : 'Add picture / event'}</h3>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <label className="mt-4 flex aspect-[16/9] cursor-pointer items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 hover:border-[#1E3A5F]">
          {d.imageUrl ? (
            <img src={d.imageUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="flex flex-col items-center gap-1 text-sm text-slate-500">
              <ImagePlus className="h-6 w-6" />
              {uploading ? 'Uploading…' : 'Click to upload a picture'}
              <span className="text-xs text-slate-400">JPG, PNG or WEBP · up to 5 MB</span>
            </span>
          )}
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onFile} className="hidden" aria-label="Upload picture" />
        </label>
        {d.imageUrl && <p className="mt-1 text-xs text-slate-500">{uploading ? 'Uploading…' : 'Click the picture to replace it.'}</p>}

        <div className="mt-4 grid grid-cols-2 gap-3 text-xs font-semibold text-slate-600">
          <label className="col-span-2">Title *<input value={d.title} maxLength={120} onChange={(e) => setD({ ...d, title: e.target.value })} placeholder="e.g. Annual Sports Day 2026" className={input} /></label>
          <label className="col-span-2">Caption / description<textarea rows={3} maxLength={1000} value={d.caption} onChange={(e) => setD({ ...d, caption: e.target.value })} placeholder="What happened, who took part…" className={input} /></label>
          <label>Category<select value={d.category} onChange={(e) => setD({ ...d, category: e.target.value as LifeCategory })} className={input}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label>Date<input type="date" value={d.date} onChange={(e) => setD({ ...d, date: e.target.value })} className={input} /></label>
          <label>Visibility<select value={d.status} onChange={(e) => setD({ ...d, status: e.target.value as Draft['status'] })} className={input}><option value="Published">Show on website</option><option value="Hidden">Hidden (draft)</option></select></label>
          <label className="flex items-end gap-2 pb-2"><input type="checkbox" checked={d.featured} onChange={(e) => setD({ ...d, featured: e.target.checked })} /> Show first (featured)</label>
        </div>

        {error && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{error}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700">Cancel</button>
          <button disabled={saving || uploading} onClick={save} className="rounded-xl bg-[#1E3A5F] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </div>
    </div>
  );
}
