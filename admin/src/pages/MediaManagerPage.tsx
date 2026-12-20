import { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Eye,
  Film,
  Image as ImageIcon,
  LayoutGrid,
  List,
  MapPin,
  Plus,
  Search,
  Square,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { mediaApi } from '../services/api';
import type { MediaAsset, MediaCategory } from '../types';
import { useToast } from '../context/ToastContext';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { TableSkeleton } from '../components/ui/Skeletons';
import { MediaUploadModal } from '../components/media/MediaUploadModal';
import { MediaLightboxModal } from '../components/media/MediaLightboxModal';

const CATEGORIES: Array<'ALL' | MediaCategory> = [
  'ALL',
  'Campus',
  'Sports Day',
  'Annual Function',
  'Classroom',
  'Events',
];

function formatSize(bytes: number) {
  if (!bytes) return 'External Video';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function MediaManagerPage() {
  const { notify } = useToast();

  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [typeFilter, setTypeFilter] = useState<'all' | 'image' | 'video'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | MediaCategory>('ALL');
  const [search, setSearch] = useState('');

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [uploadOpen, setUploadOpen] = useState(false);
  const [lightboxAsset, setLightboxAsset] = useState<MediaAsset | null>(null);
  const [deleteTargets, setDeleteTargets] = useState<MediaAsset[] | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    mediaApi
      .list()
      .then((list) => setAssets(list))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets.filter((m) => {
      if (typeFilter !== 'all' && m.type !== typeFilter) return false;
      if (categoryFilter !== 'ALL' && m.category !== categoryFilter) return false;
      if (q) {
        const hay = `${m.title} ${m.altText} ${m.caption} ${m.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [assets, typeFilter, categoryFilter, search]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  async function handleToggleWebsiteVisibility(asset: MediaAsset) {
    const updated = await mediaApi.update(asset.id, { showOnWebsite: !asset.showOnWebsite });
    setAssets((prev) => prev.map((a) => (a.id === asset.id ? updated : a)));
    notify(
      updated.showOnWebsite ? 'Visible on website' : 'Hidden from website',
      `"${updated.title}" gallery visibility updated.`,
      'info'
    );
  }

  async function handleUpdateAsset(id: string, patch: Partial<MediaAsset>) {
    const updated = await mediaApi.update(id, patch);
    setAssets((prev) => prev.map((a) => (a.id === id ? updated : a)));
    notify('Media saved', `Updated metadata for "${updated.title}".`, 'success');
  }

  async function handleConfirmDelete() {
    if (!deleteTargets || deleteTargets.length === 0) return;
    setDeleting(true);
    try {
      const ids = deleteTargets.map((t) => t.id);
      if (ids.length === 1) {
        await mediaApi.remove(ids[0]);
      } else {
        await mediaApi.bulkRemove(ids);
      }
      const idSet = new Set(ids);
      setAssets((prev) => prev.filter((a) => !idSet.has(a.id)));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.delete(id));
        return next;
      });
      if (lightboxAsset && idSet.has(lightboxAsset.id)) setLightboxAsset(null);
      notify(
        'Media deleted',
        `Removed ${ids.length} item${ids.length === 1 ? '' : 's'} from library.`,
        'info'
      );
      setDeleteTargets(null);
    } finally {
      setDeleting(false);
    }
  }

  const warningUsages = useMemo(() => {
    if (!deleteTargets) return [];
    const warnings: string[] = [];
    deleteTargets.forEach((item) => {
      (item.usedIn || []).forEach((ref) => {
        warnings.push(`${item.title} → ${ref.label}`);
      });
    });
    return warnings;
  }, [deleteTargets]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto">
        <TableSkeleton rows={6} />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#1E3A5F]">
            Media Manager — Images &amp; Videos
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Centralized asset library connected directly to Web Control page blocks and News posts.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {selectedIds.size > 0 && (
            <button
              type="button"
              onClick={() =>
                setDeleteTargets(assets.filter((a) => selectedIds.has(a.id)))
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 shadow-xs"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Selected ({selectedIds.size})
            </button>
          )}
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#142845] shadow-sm transition"
          >
            <UploadCloud className="h-4 w-4 text-[#D4AF37]" />
            Upload / Add Video
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        {/* Filter Tabs */}
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs">
          {(
            [
              ['all', `All Media (${assets.length})`],
              ['image', `Images (${assets.filter((a) => a.type === 'image').length})`],
              ['video', `Videos (${assets.filter((a) => a.type === 'video').length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTypeFilter(id)}
              className={`rounded-lg px-3 py-1.5 font-semibold transition ${
                typeFilter === id
                  ? 'bg-[#1E3A5F] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Category + Search + View Toggle */}
        <div className="flex flex-wrap items-center gap-2.5 flex-1 justify-end">
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, alt, album…"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs focus:border-[#1E3A5F] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as typeof categoryFilter)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-[#1E3A5F] focus:outline-none"
            aria-label="Filter by category"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c === 'ALL' ? 'All Categories' : c}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`rounded-lg p-1.5 ${
                viewMode === 'grid' ? 'bg-white text-[#1E3A5F] shadow-2xs' : 'text-slate-500'
              }`}
              title="Grid view"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`rounded-lg p-1.5 ${
                viewMode === 'list' ? 'bg-white text-[#1E3A5F] shadow-2xs' : 'text-slate-500'
              }`}
              title="List view"
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Media Library Grid or List */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<ImageIcon className="h-6 w-6" />}
          title="No media assets found"
          description="Upload campus photos, sports highlights, or add a YouTube/Vimeo video link to populate your library."
          action={
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4 text-[#D4AF37]" /> Upload Media
            </button>
          }
        />
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {filtered.map((asset) => {
            const checked = selectedIds.has(asset.id);
            const usageCount = asset.usedIn?.length || 0;
            return (
              <article
                key={asset.id}
                className={`group rounded-2xl border bg-white overflow-hidden shadow-xs hover:shadow-md transition flex flex-col ${
                  checked ? 'border-[#1E3A5F] ring-2 ring-[#1E3A5F]/20' : 'border-slate-200'
                }`}
              >
                {/* Thumbnail Area */}
                <div className="relative h-44 bg-slate-100 overflow-hidden">
                  <img
                    src={asset.thumbnailUrl}
                    alt={asset.altText}
                    onClick={() => setLightboxAsset(asset)}
                    className="h-full w-full object-cover cursor-pointer group-hover:scale-105 transition duration-300"
                  />

                  {/* Selection Checkbox */}
                  <button
                    type="button"
                    onClick={() => toggleSelect(asset.id)}
                    className="absolute top-2.5 left-2.5 rounded-lg bg-white/90 p-1 text-[#1E3A5F] shadow hover:bg-white"
                    aria-label={`Select ${asset.title}`}
                  >
                    {checked ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4 text-slate-400" />}
                  </button>

                  {/* Type Badge */}
                  <span
                    className={`absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase shadow ${
                      asset.type === 'video'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-[#1E3A5F]/90 text-white'
                    }`}
                  >
                    {asset.type === 'video' ? (
                      <>
                        <Film className="h-3 w-3" /> Video
                      </>
                    ) : (
                      <>
                        <ImageIcon className="h-3 w-3" /> Image
                      </>
                    )}
                  </span>

                  {/* Hover Preview Overlay */}
                  <button
                    type="button"
                    onClick={() => setLightboxAsset(asset)}
                    className="absolute bottom-2.5 right-2.5 opacity-0 group-hover:opacity-100 transition inline-flex items-center gap-1 rounded-lg bg-slate-900/85 px-2.5 py-1 text-[11px] font-semibold text-white"
                  >
                    <Eye className="h-3.5 w-3.5" /> Preview / Edit
                  </button>
                </div>

                {/* Card Body */}
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-xs font-bold text-slate-900 line-clamp-1">{asset.title}</h3>
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 shrink-0">
                        {asset.category}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {formatSize(asset.size)} ·{' '}
                      {new Date(asset.uploadedAt).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </p>

                    {/* Where Used Pill */}
                    <div className="mt-2">
                      {usageCount > 0 ? (
                        <span
                          title={asset.usedIn?.map((u) => u.label).join('\n')}
                          className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-semibold text-amber-800"
                        >
                          <MapPin className="h-3 w-3" />
                          Used on {usageCount} place{usageCount === 1 ? '' : 's'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                          Unused
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Card Footer Controls */}
                  <div className="flex items-center justify-between pt-2.5 border-t border-slate-100">
                    <label className="inline-flex items-center gap-2 cursor-pointer text-[11px] font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={asset.showOnWebsite}
                        onChange={() => handleToggleWebsiteVisibility(asset)}
                        className="h-3.5 w-3.5 rounded accent-[#1E3A5F]"
                      />
                      Live on site
                    </label>
                    <button
                      type="button"
                      onClick={() => setDeleteTargets([asset])}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                      title="Delete asset"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 w-10">Sel</th>
                <th className="px-4 py-3">Media</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Type / Size</th>
                <th className="px-4 py-3">Where Used</th>
                <th className="px-4 py-3">Website</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((asset) => (
                <tr key={asset.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(asset.id)}
                      onChange={() => toggleSelect(asset.id)}
                      className="h-4 w-4 rounded accent-[#1E3A5F]"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={asset.thumbnailUrl}
                        alt={asset.altText}
                        onClick={() => setLightboxAsset(asset)}
                        className="h-10 w-14 rounded-lg object-cover border border-slate-200 cursor-pointer"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">{asset.title}</p>
                        <p className="text-[11px] text-slate-500 truncate max-w-xs">{asset.altText}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-700">{asset.category}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {asset.type.toUpperCase()} · {formatSize(asset.size)}
                  </td>
                  <td className="px-4 py-3">
                    {asset.usedIn && asset.usedIn.length > 0 ? (
                      <span className="text-amber-800 font-medium">
                        {asset.usedIn.map((u) => u.label).join(', ')}
                      </span>
                    ) : (
                      <span className="text-slate-400">Unused</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={asset.showOnWebsite}
                      onChange={() => handleToggleWebsiteVisibility(asset)}
                      className="h-4 w-4 rounded accent-[#1E3A5F]"
                    />
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setLightboxAsset(asset)}
                      className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
                      title="Preview & edit"
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTargets([asset])}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                      title="Delete"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Upload Modal */}
      <MediaUploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUploaded={(created) => {
          setAssets((prev) => [...created, ...prev]);
          notify(
            'Media added',
            `Added ${created.length} asset${created.length === 1 ? '' : 's'} to the library.`,
            'success'
          );
        }}
      />

      {/* Lightbox Preview & Metadata Editor */}
      <MediaLightboxModal
        asset={lightboxAsset}
        onClose={() => setLightboxAsset(null)}
        onSave={handleUpdateAsset}
        onRequestDelete={(a) => setDeleteTargets([a])}
      />

      {/* Safe Deletion Warning Modal with Live Usage Detection */}
      <ConfirmModal
        open={Boolean(deleteTargets && deleteTargets.length > 0)}
        title={
          deleteTargets && deleteTargets.length > 1
            ? `Delete ${deleteTargets.length} Media Assets?`
            : `Delete "${deleteTargets?.[0]?.title}"?`
        }
        description={
          warningUsages.length > 0
            ? 'Warning: One or more selected items are currently placed on your live website pages or news articles. Removing them may leave broken visuals.'
            : 'This will permanently remove the selected media item(s) from the Media Manager.'
        }
        warningItems={warningUsages}
        confirmLabel={warningUsages.length > 0 ? 'Delete Anyway' : 'Delete Permanently'}
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTargets(null)}
      />
    </div>
  );
}
