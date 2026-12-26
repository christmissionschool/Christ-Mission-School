import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Calendar,
  Image as ImageIcon,
  Megaphone,
  Save,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { contentApi } from '../../services/api';
import type { MediaAsset, NewsCategory, NewsPost, NewsStatus } from '../../types';
import { RichTextEditor } from './RichTextEditor';
import { safeVideoEmbedUrl, safeUrl } from '../../lib/sanitize';

const CATEGORIES: NewsCategory[] = ['Academic', 'Sports', 'Circular', 'Holiday', 'Event'];

function slugify(input: string) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

interface NewsEditorModalProps {
  open: boolean;
  editingPost: NewsPost | null;
  mediaAssets: MediaAsset[];
  onClose: () => void;
  onSave: (payload: Omit<NewsPost, 'id' | 'updatedAt'>, existingId?: string) => Promise<void>;
}

/** Make a value safe inside an HTML attribute (quotes and angle brackets would break the markup). */
function escapeAttr(value: string) {
  return String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function NewsEditorModal({
  open,
  editingPost,
  mediaAssets,
  onClose,
  onSave,
}: NewsEditorModalProps) {
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [excerpt, setExcerpt] = useState('');
  const [content, setContent] = useState('<p></p>');
  const [category, setCategory] = useState<NewsCategory>('Academic');
  const [status, setStatus] = useState<NewsStatus>('Draft');
  const [coverImage, setCoverImage] = useState('/assets/cms-students-hero.png');
  const [publishDate, setPublishDate] = useState(new Date().toISOString().slice(0, 10));
  const [expiryDate, setExpiryDate] = useState('');
  const [pinToTicker, setPinToTicker] = useState(false);
  const [featured, setFeatured] = useState(false);
  const [publishNow, setPublishNow] = useState(true);
  const [author, setAuthor] = useState('Admissions Office');
  const [eventDate, setEventDate] = useState('');
  const [eventTime, setEventTime] = useState('');
  const [venue, setVenue] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [pickerCallback, setPickerCallback] = useState<((asset: MediaAsset) => void) | null>(null);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingPost) {
      setTitle(editingPost.title);
      setSlug(editingPost.slug);
      setSlugManuallyEdited(true);
      setExcerpt(editingPost.excerpt);
      setContent(editingPost.content);
      setCategory(editingPost.category);
      setStatus(editingPost.status);
      setCoverImage(editingPost.coverImage || '/assets/cms-students-hero.png');
      setPublishDate(editingPost.publishDate || new Date().toISOString().slice(0, 10));
      setExpiryDate(editingPost.expiryDate || '');
      setPinToTicker(editingPost.pinToTicker);
      setFeatured(editingPost.featured);
      setPublishNow(editingPost.status === 'Published');
      setAuthor(editingPost.author || 'Administrator');
      setEventDate(editingPost.eventDate || '');
      setEventTime(editingPost.eventTime || '');
      setVenue(editingPost.venue || '');
    } else {
      setTitle('');
      setSlug('');
      setSlugManuallyEdited(false);
      setExcerpt('');
      setContent('<p>Write your full announcement or circular details here…</p>');
      setCategory('Academic');
      setStatus('Published');
      setCoverImage('/assets/cms-students-hero.png');
      setPublishDate(new Date().toISOString().slice(0, 10));
      setExpiryDate('');
      setPinToTicker(false);
      setFeatured(false);
      setPublishNow(true);
      setAuthor('Principal Office');
      setEventDate('');
      setEventTime('');
      setVenue('');
    }
  }, [open, editingPost]);

  async function handleQuickCoverUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await contentApi.uploadImage(file, title || file.name);
      setCoverImage(uploaded.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cover upload failed.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!title.trim()) {
      setError('Headline title is required.');
      return;
    }
    if (!excerpt.trim()) {
      setError('Short excerpt is required for homepage news cards.');
      return;
    }
    if (category === 'Event' && !eventDate) {
      setError('Please add the event date so visitors know when it happens.');
      return;
    }
    if (expiryDate && expiryDate < publishDate) {
      setError('Expiry date cannot be earlier than the publish date.');
      return;
    }

    const finalStatus: NewsStatus = publishNow ? 'Published' : status === 'Published' ? 'Draft' : status;

    setSaving(true);
    try {
      await onSave(
        {
          title: title.trim(),
          slug: slug.trim() || slugify(title),
          excerpt: excerpt.trim(),
          content,
          category,
          status: finalStatus,
          coverImage,
          publishDate,
          expiryDate,
          pinToTicker,
          featured,
          author,
          eventDate: category === 'Event' ? eventDate : '',
          eventTime: category === 'Event' ? eventTime : '',
          venue: category === 'Event' ? venue.trim() : '',
        },
        editingPost?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save news post.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-5">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-900/55 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.98 }}
            className="relative z-10 flex flex-col w-full max-w-6xl max-h-[94vh] rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 bg-[#1E3A5F] text-white shrink-0">
              <div>
                <h3 className="text-base font-semibold">
                  {editingPost ? 'Edit News / Announcement' : 'Create News / Announcement'}
                </h3>
                <p className="text-xs text-white/75">
                  Compose school circulars, events, or holiday notices with live website card preview
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="rounded-lg p-1.5 text-white/75 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body Split: Editor (Left) + Live Card Preview (Right) */}
            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
              {/* Left Editor Column */}
              <div className="lg:col-span-8 p-6 space-y-5 border-b lg:border-b-0 lg:border-r border-slate-200">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                  <div className="sm:col-span-8">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Title / Headline *
                    </label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => {
                        setTitle(e.target.value);
                        if (!slugManuallyEdited) setSlug(slugify(e.target.value));
                      }}
                      placeholder="e.g. Admissions Open for Session 2026–27"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-900 focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Category
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as NewsCategory)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 focus:border-[#1E3A5F] focus:outline-none"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {category === 'Event' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-xl border border-[#D4AF37]/40 bg-[#FDF8E7] p-3">
                    <label className="block text-xs font-semibold text-slate-700">
                      Event date *
                      <input type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal" />
                    </label>
                    <label className="block text-xs font-semibold text-slate-700">
                      Start time
                      <input type="time" value={eventTime} onChange={(e) => setEventTime(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal" />
                    </label>
                    <label className="block text-xs font-semibold text-slate-700">
                      Venue
                      <input value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="School campus, Mirganj" className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal" />
                    </label>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      URL Slug (Auto-generated)
                    </label>
                    <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs">
                      <span className="text-slate-400 select-none">/news/</span>
                      <input
                        type="text"
                        value={slug}
                        onChange={(e) => {
                          setSlugManuallyEdited(true);
                          setSlug(slugify(e.target.value));
                        }}
                        className="w-full bg-transparent font-mono text-slate-800 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Author / Issuing Office
                    </label>
                    <input
                      type="text"
                      value={author}
                      onChange={(e) => setAuthor(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-800 focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Short Excerpt * <span className="font-normal text-slate-400">(shown on homepage cards)</span>
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={excerpt}
                    onChange={(e) => setExcerpt(e.target.value)}
                    placeholder="Concise 1–2 sentence summary for parents and visitors…"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs text-slate-800 focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Article Body (Rich Text Editor)
                  </label>
                  <RichTextEditor
                    value={content}
                    onChange={setContent}
                    onPickMedia={(insertHtml) =>
                      setPickerCallback(() => (asset: MediaAsset) => {
                        if (asset.type === 'video') {
                          const cleanEmbed = safeVideoEmbedUrl(asset.embedUrl || asset.url);
                          if (cleanEmbed) {
                            insertHtml(
                              `<iframe src="${escapeAttr(cleanEmbed)}" title="${escapeAttr(asset.title || 'School video')}" allowfullscreen></iframe><p></p>`
                            );
                          }
                        } else {
                          const cleanSrc = safeUrl(asset.url);
                          if (cleanSrc) {
                            insertHtml(`<img src="${escapeAttr(cleanSrc)}" alt="${escapeAttr(asset.altText || '')}" /><p></p>`);
                          }
                        }
                      })
                    }
                  />
                </div>

                {/* Cover Image & Dates */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Publish Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={publishDate}
                      onChange={(e) => setPublishDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Expiry Date <span className="font-normal text-slate-400">(optional)</span>
                    </label>
                    <input
                      type="date"
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Schedule Status
                    </label>
                    <select
                      disabled={publishNow}
                      value={publishNow ? 'Published' : status}
                      onChange={(e) => setStatus(e.target.value as NewsStatus)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs disabled:bg-slate-100"
                    >
                      <option value="Draft">Draft</option>
                      <option value="Scheduled">Scheduled</option>
                      <option value="Published">Published</option>
                    </select>
                  </div>
                </div>

                {error && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                    {error}
                  </div>
                )}
              </div>

              {/* Right Column: Cover Picker, Toggles & LIVE CARD PREVIEW */}
              <div className="lg:col-span-4 bg-slate-50 p-6 flex flex-col justify-between space-y-5">
                <div className="space-y-5">
                  {/* Cover Image Selector */}
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Cover Image
                    </p>
                    <div className="flex gap-2">
                      {mediaAssets.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setPickerCallback(() => (asset: MediaAsset) =>
                            setCoverImage(asset.type === 'video' ? asset.thumbnailUrl : asset.url)
                          )
                        }
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#1E3A5F]/25 bg-white px-3 py-2 text-xs font-semibold text-[#1E3A5F] hover:bg-[#1E3A5F]/5"
                      >
                        <ImageIcon className="h-3.5 w-3.5" /> Pick from Media
                      </button>
                      )}
                      <label className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                        <Upload className="h-3.5 w-3.5" /> {uploading ? 'Uploading…' : 'Upload'}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleQuickCoverUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Publishing Toggles */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Visibility &amp; Placement
                    </p>
                    <label className="flex items-center justify-between gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                      <span className="flex items-center gap-2">
                        <Megaphone className="h-3.5 w-3.5 text-[#D4AF37]" />
                        Pin to Top Ticker
                      </span>
                      <input
                        type="checkbox"
                        checked={pinToTicker}
                        onChange={(e) => setPinToTicker(e.target.checked)}
                        className="h-4 w-4 rounded accent-[#1E3A5F]"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                      <span className="flex items-center gap-2">
                        <Sparkles className="h-3.5 w-3.5 text-[#D4AF37]" />
                        Feature on Homepage
                      </span>
                      <input
                        type="checkbox"
                        checked={featured}
                        onChange={(e) => setFeatured(e.target.checked)}
                        className="h-4 w-4 rounded accent-[#1E3A5F]"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-xs font-medium text-slate-800 cursor-pointer pt-2 border-t border-slate-100">
                      <span>Publish Immediately</span>
                      <input
                        type="checkbox"
                        checked={publishNow}
                        onChange={(e) => setPublishNow(e.target.checked)}
                        className="h-4 w-4 rounded accent-emerald-600"
                      />
                    </label>
                  </div>

                  {/* Live Public Website Card Preview */}
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Live Website Card Preview
                    </p>
                    {pinToTicker && (
                      <div className="rounded-lg bg-[#1E3A5F] px-3 py-1.5 text-[11px] text-white flex items-center gap-2">
                        <span className="rounded bg-[#D4AF37] px-1.5 py-0.5 text-[9px] font-bold text-[#142845] uppercase shrink-0">
                          Notice
                        </span>
                        <span className="truncate">{title || 'Your headline appears in top ticker'}</span>
                      </div>
                    )}
                    <article className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-md">
                      <div className="relative h-36 bg-slate-200">
                        <img
                          src={coverImage}
                          alt="Cover preview"
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute top-2.5 left-2.5 rounded-full bg-[#1E3A5F] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#F6DF8F]">
                          {category}
                        </span>
                        {featured && (
                          <span className="absolute top-2.5 right-2.5 rounded-full bg-[#D4AF37] px-2 py-0.5 text-[10px] font-bold text-[#142845]">
                            Featured
                          </span>
                        )}
                      </div>
                      <div className="p-4 space-y-1.5">
                        <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
                          <Calendar className="h-3 w-3 text-[#D4AF37]" />
                          {publishDate} · {author}
                        </p>
                        <h4 className="font-display text-lg font-bold text-[#1E3A5F] leading-snug line-clamp-2">
                          {title || 'Untitled School Announcement'}
                        </h4>
                        <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">
                          {excerpt || 'Your short excerpt will appear here on the Christ Mission School website.'}
                        </p>
                      </div>
                    </article>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-5 py-2 text-xs font-semibold text-white hover:bg-[#142845] shadow-sm disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5 text-[#D4AF37]" />
                    {saving ? 'Saving…' : publishNow ? 'Save & Publish' : 'Save Draft'}
                  </button>
                </div>
              </div>
            </form>

            {/* Nested Media Manager Picker */}
            {pickerCallback && (
              <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-900/60">
                <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
                  <div className="flex items-center justify-between px-5 py-3.5 bg-[#1E3A5F] text-white">
                    <h4 className="text-sm font-semibold">Select Image from Media Manager</h4>
                    <button
                      type="button"
                      onClick={() => setPickerCallback(null)}
                      className="rounded-lg p-1 text-white/80 hover:bg-white/10"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-5 max-h-[60vh] overflow-y-auto">
                    {mediaAssets.map((asset) => (
                      <button
                        key={asset.id}
                        type="button"
                        onClick={() => {
                          pickerCallback(asset);
                          setPickerCallback(null);
                        }}
                        className="rounded-xl border border-slate-200 overflow-hidden text-left hover:border-[#1E3A5F] transition"
                      >
                        <img
                          src={asset.thumbnailUrl}
                          alt={asset.altText}
                          className="h-24 w-full object-cover"
                        />
                        <p className="p-2 text-xs font-semibold text-slate-800 truncate">
                          {asset.title}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
