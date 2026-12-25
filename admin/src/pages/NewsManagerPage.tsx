import { useEffect, useMemo, useState } from 'react';
import {
  Copy,
  Edit3,
  Eye,
  Megaphone,
  Newspaper,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { mediaApi, newsApi } from '../services/api';
import type { MediaAsset, NewsCategory, NewsPost, NewsStatus } from '../types';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { StatusBadge } from '../components/ui/StatusBadge';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { TableSkeleton } from '../components/ui/Skeletons';
import { sanitizeRichHtml, safeUrl } from '../lib/sanitize';
import { NewsEditorModal } from '../components/news/NewsEditorModal';

const CATEGORIES: Array<'ALL' | NewsCategory> = [
  'ALL',
  'Academic',
  'Sports',
  'Circular',
  'Holiday',
  'Event',
];

export function NewsManagerPage() {
  const { notify } = useToast();
  const { isSuperAdmin } = useAuth();

  const [posts, setPosts] = useState<NewsPost[]>([]);
  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | NewsCategory>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | NewsStatus>('ALL');

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<NewsPost | null>(null);
  const [previewPost, setPreviewPost] = useState<NewsPost | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<NewsPost | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    // Media library is Super Admin only; Admin simply gets no picker list.
    Promise.all([newsApi.list(), isSuperAdmin ? mediaApi.list().catch(() => [] as MediaAsset[]) : Promise.resolve([] as MediaAsset[])])
      .then(([n, m]) => {
        setPosts(n);
        setMediaAssets(m);
      })
      .catch((err) => notify('Could not load news', (err as Error).message, 'error'))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts.filter((p) => {
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (q) {
        const hay = `${p.title} ${p.excerpt} ${p.category} ${p.author}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [posts, search, categoryFilter, statusFilter]);

  async function handleSavePost(payload: Omit<NewsPost, 'id' | 'updatedAt'>, existingId?: string) {
    if (existingId) {
      const updated = await newsApi.update(existingId, payload);
      setPosts((prev) => prev.map((p) => (p.id === existingId ? updated : p)));
      notify('Announcement updated', `"${updated.title}" saved successfully.`, 'success');
    } else {
      const created = await newsApi.create(payload);
      setPosts((prev) => [created, ...prev]);
      notify('Announcement created', `"${created.title}" is now ${created.status}.`, 'success');
    }
  }

  async function guarded(fn: () => Promise<void>) {
    try {
      await fn();
    } catch (err) {
      notify('Action failed', (err as Error).message, 'error');
    }
  }

  async function handleToggleFeatured(post: NewsPost) {
    return guarded(async () => {
    const updated = await newsApi.update(post.id, { featured: !post.featured });
    setPosts((prev) => prev.map((p) => (p.id === post.id ? updated : p)));
    notify(
      updated.featured ? 'Featured on Homepage' : 'Removed from Featured',
      `"${updated.title}" updated.`,
      'info'
    );
    });
  }

  async function handleToggleTicker(post: NewsPost) {
    return guarded(async () => {
    const updated = await newsApi.update(post.id, { pinToTicker: !post.pinToTicker });
    setPosts((prev) => prev.map((p) => (p.id === post.id ? updated : p)));
    notify(
      updated.pinToTicker ? 'Pinned to Top Ticker' : 'Unpinned from Ticker',
      `"${updated.title}" ticker visibility updated.`,
      'info'
    );
    });
  }

  async function handleDuplicate(post: NewsPost) {
    return guarded(async () => {
    const created = await newsApi.create({
      title: `${post.title} (Copy)`,
      slug: `${post.slug}-copy-${Date.now().toString().slice(-4)}`,
      excerpt: post.excerpt,
      content: post.content,
      category: post.category,
      status: 'Draft',
      coverImage: post.coverImage,
      publishDate: new Date().toISOString().slice(0, 10),
      expiryDate: post.expiryDate,
      pinToTicker: false,
      featured: false,
      author: post.author,
    });
    setPosts((prev) => [created, ...prev]);
    notify('Duplicated as Draft', `Created draft copy of "${post.title}".`, 'info');
    });
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await newsApi.remove(deleteTarget.id);
      setPosts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      notify('Announcement deleted', `Deleted "${deleteTarget.title}".`, 'info');
      setDeleteTarget(null);
    } catch (err) {
      notify('Delete failed', (err as Error).message, 'error');
    } finally {
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto">
        <TableSkeleton rows={5} />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#1E3A5F]">
            News &amp; Announcements Manager
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Create, schedule, and publish school notices, holiday circulars, and homepage ticker updates.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingPost(null);
            setEditorOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1E3A5F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#142845] shadow-sm transition"
        >
          <Plus className="h-4 w-4 text-[#D4AF37]" />
          Create Announcement
        </button>
      </div>

      {/* Filters Bar */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search headline, excerpt, author…"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-10 pr-3 text-xs focus:border-[#1E3A5F] focus:bg-white focus:outline-none"
            />
          </div>
          <div className="md:col-span-3">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as typeof categoryFilter)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
              aria-label="Filter by category"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c === 'ALL' ? 'All Categories' : c}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
              aria-label="Filter by status"
            >
              <option value="ALL">All Statuses</option>
              <option value="Published">Published</option>
              <option value="Scheduled">Scheduled</option>
              <option value="Draft">Draft</option>
            </select>
          </div>
        </div>

        {/* Listing Table */}
        {filtered.length === 0 ? (
          <EmptyState
            icon={<Newspaper className="h-6 w-6" />}
            title="No announcements found"
            description="Publish a new circular, holiday alert, or event notice to keep parents updated."
            action={
              <button
                type="button"
                onClick={() => {
                  setEditingPost(null);
                  setEditorOpen(true);
                }}
                className="rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white"
              >
                Create First Post
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Post &amp; Headline</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Publish Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-center">Featured / Ticker</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((post) => (
                  <tr key={post.id} className="hover:bg-slate-50/75 transition">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3.5">
                        <img
                          src={post.coverImage}
                          alt={post.title}
                          className="h-12 w-16 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                        <div className="min-w-0 max-w-md">
                          <p className="font-semibold text-slate-900 line-clamp-1">{post.title}</p>
                          <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                            {post.excerpt}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className="rounded-lg bg-[#1E3A5F]/8 px-2.5 py-1 font-semibold text-[#1E3A5F]">
                        {post.category}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-slate-600">
                      <p className="font-medium text-slate-800">{post.publishDate}</p>
                      {post.expiryDate && (
                        <p className="text-[10px] text-slate-400">Expires {post.expiryDate}</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <StatusBadge status={post.status} />
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-center">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleFeatured(post)}
                          title={post.featured ? 'Featured on homepage' : 'Mark as featured'}
                          className={`rounded-lg p-1.5 border transition ${
                            post.featured
                              ? 'border-[#D4AF37] bg-[#FDF8E7] text-[#B59224]'
                              : 'border-slate-200 text-slate-400 hover:text-slate-700'
                          }`}
                        >
                          <Star className={`h-3.5 w-3.5 ${post.featured ? 'fill-current' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleTicker(post)}
                          title={post.pinToTicker ? 'Pinned to top ticker' : 'Pin to top ticker'}
                          className={`rounded-lg p-1.5 border transition ${
                            post.pinToTicker
                              ? 'border-[#1E3A5F] bg-[#1E3A5F] text-[#D4AF37]'
                              : 'border-slate-200 text-slate-400 hover:text-slate-700'
                          }`}
                        >
                          <Megaphone className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPreviewPost(post)}
                          className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
                          title="Preview post"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPost(post);
                            setEditorOpen(true);
                          }}
                          className="rounded-lg p-1.5 text-slate-600 hover:bg-[#1E3A5F]/10 hover:text-[#1E3A5F]"
                          title="Edit post"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicate(post)}
                          className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
                          title="Duplicate post"
                        >
                          <Copy className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(post)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                          title="Delete post"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Create / Edit News Editor Modal */}
      <NewsEditorModal
        open={editorOpen}
        editingPost={editingPost}
        mediaAssets={mediaAssets}
        onClose={() => setEditorOpen(false)}
        onSave={handleSavePost}
      />

      {/* Full Article Preview Modal */}
      {previewPost && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-900/55">
          <div className="w-full max-w-2xl max-h-[88vh] rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#1E3A5F] text-white">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#F6DF8F]">
                Public Preview · {previewPost.category}
              </span>
              <button
                type="button"
                onClick={() => setPreviewPost(null)}
                className="rounded-lg p-1 text-white/80 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="overflow-y-auto p-6 space-y-4">
              <img
                src={safeUrl(previewPost.coverImage) || '/assets/cms-students-hero.png'}
                alt={previewPost.title}
                className="h-56 w-full object-cover rounded-xl"
              />
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <StatusBadge status={previewPost.status} />
                <span>{previewPost.publishDate}</span>
                <span>· {previewPost.author}</span>
              </div>
              <h2 className="font-display text-3xl font-bold text-[#1E3A5F]">
                {previewPost.title}
              </h2>
              <p className="text-sm font-medium text-slate-600">{previewPost.excerpt}</p>
              <div
                className="cms-prose pt-2 border-t border-slate-100"
                dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(previewPost.content) }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Announcement?"
        description={
          deleteTarget
            ? `Permanently delete "${deleteTarget.title}"? If published, it will be removed from the live website immediately.`
            : ''
        }
        confirmLabel="Delete Post"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
