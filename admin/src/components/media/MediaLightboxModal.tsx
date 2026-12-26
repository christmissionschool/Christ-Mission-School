import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ExternalLink, MapPin, Save, Trash2, X } from 'lucide-react';
import type { MediaAsset, MediaCategory } from '../../types';
import { safeUrl, safeVideoEmbedUrl } from '../../lib/sanitize';
import { useEscapeKey } from '../../lib/useEscapeKey';

const CATEGORIES: MediaCategory[] = [
  'Campus',
  'Sports Day',
  'Annual Function',
  'Classroom',
  'Events',
];

interface MediaLightboxModalProps {
  asset: MediaAsset | null;
  onClose: () => void;
  onSave: (id: string, patch: Partial<MediaAsset>) => Promise<void>;
  onRequestDelete: (asset: MediaAsset) => void;
}

export function MediaLightboxModal({
  asset,
  onClose,
  onSave,
  onRequestDelete,
}: MediaLightboxModalProps) {
  const [title, setTitle] = useState('');
  const [altText, setAltText] = useState('');
  const [caption, setCaption] = useState('');
  const [category, setCategory] = useState<MediaCategory>('Campus');
  const [showOnWebsite, setShowOnWebsite] = useState(true);
  const [saving, setSaving] = useState(false);

  useEscapeKey(Boolean(asset), onClose);

  useEffect(() => {
    if (!asset) return;
    setTitle(asset.title);
    setAltText(asset.altText);
    setCaption(asset.caption);
    setCategory(asset.category);
    setShowOnWebsite(asset.showOnWebsite);
  }, [asset]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!asset) return;
    setSaving(true);
    try {
      await onSave(asset.id, { title, altText, caption, category, showOnWebsite });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  const safeAssetUrl = asset ? safeUrl(asset.url, { allowHttp: true }) : '';
  const safeEmbed = asset ? safeVideoEmbedUrl(asset.embedUrl || asset.url) : '';

  return (
    <AnimatePresence>
      {asset && (
      <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs"
        />
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          className="relative z-10 grid grid-cols-1 lg:grid-cols-12 w-full max-w-5xl max-h-[90vh] rounded-2xl bg-white shadow-2xl overflow-hidden border border-slate-200"
        >
          {/* Media Stage */}
          <div className="lg:col-span-8 bg-slate-950 flex items-center justify-center p-4 min-h-[280px] max-h-[60vh] lg:max-h-[90vh]">
            {asset.type === 'image' ? (
              <img
                src={safeAssetUrl || '/assets/homepage-hero-school.png'}
                alt={asset.altText}
                className="max-h-full max-w-full object-contain rounded-lg"
              />
            ) : asset.source === 'local' ? (
              <video
                src={safeAssetUrl}
                controls
                className="max-h-full max-w-full rounded-lg bg-black"
              />
            ) : safeEmbed ? (
              <div className="aspect-video w-full">
                <iframe
                  src={safeEmbed}
                  title={asset.title}
                  className="h-full w-full rounded-lg"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                />
              </div>
            ) : (
              <p className="text-xs text-slate-300">Video embed URL is not from a supported provider (YouTube/Vimeo).</p>
            )}
          </div>

          {/* Metadata Edit Panel */}
          <form
            onSubmit={handleSave}
            className="lg:col-span-4 flex flex-col justify-between bg-white border-l border-slate-200 overflow-y-auto"
          >
            <div className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Edit Media Details</h3>
                  <p className="text-[11px] text-slate-500">
                    {asset.mimeType} ·{' '}
                    {asset.size ? `${(asset.size / 1024).toFixed(0)} KB` : 'External Stream'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Alt Text
                </label>
                <input
                  type="text"
                  value={altText}
                  onChange={(e) => setAltText(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Category / Album
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as MediaCategory)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Caption</label>
                <textarea
                  rows={2}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={showOnWebsite}
                  onChange={(e) => setShowOnWebsite(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#1E3A5F]"
                />
                Show on Live Website
              </label>

              {/* Where Used Indicator */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#1E3A5F]">
                  <MapPin className="h-3.5 w-3.5 text-[#D4AF37]" />
                  Where Used ({asset.usedIn?.length || 0})
                </p>
                {asset.usedIn && asset.usedIn.length > 0 ? (
                  <ul className="mt-1.5 space-y-1 text-[11px] text-slate-600">
                    {asset.usedIn.map((u, idx) => (
                      <li key={idx}>• {u.label}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Not currently embedded on any Web Control page or news post.
                  </p>
                )}
              </div>

              {safeAssetUrl && (
                <a
                  href={safeAssetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E3A5F] hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Open original source URL
                </a>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3.5">
              <button
                type="button"
                onClick={() => onRequestDelete(asset)}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#142845] disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5 text-[#D4AF37]" />
                {saving ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </form>
        </motion.div>
      </div>
      )}
    </AnimatePresence>
  );
}
