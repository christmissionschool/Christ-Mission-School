import React, { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, FileImage, Film, Link2, UploadCloud, X } from 'lucide-react';
import { mediaApi } from '../../services/api';
import type { MediaAsset, MediaCategory } from '../../types';

const CATEGORIES: MediaCategory[] = [
  'Campus',
  'Sports Day',
  'Annual Function',
  'Classroom',
  'Events',
];

const ALLOWED_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'video/mp4',
  'video/webm',
]);
const MAX_BYTES = 50 * 1024 * 1024;

function parseExternalVideo(rawUrl: string): {
  source: 'youtube' | 'vimeo';
  embedUrl: string;
  thumbnailUrl: string;
} | null {
  const url = rawUrl.trim();
  if (!url) return null;

  // YouTube patterns
  const ytMatch = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/
  );
  if (ytMatch) {
    const id = ytMatch[1];
    return {
      source: 'youtube',
      embedUrl: `https://www.youtube.com/embed/${id}`,
      thumbnailUrl: `https://img.youtube.com/vi/${id}/hqdefault.jpg`,
    };
  }

  // Vimeo pattern
  const vimeoMatch = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeoMatch) {
    const id = vimeoMatch[1];
    return {
      source: 'vimeo',
      embedUrl: `https://player.vimeo.com/video/${id}`,
      thumbnailUrl: '/assets/homepage-hero-school.png',
    };
  }

  return null;
}

interface MediaUploadModalProps {
  open: boolean;
  onClose: () => void;
  onUploaded: (created: MediaAsset[]) => void;
}

export function MediaUploadModal({ open, onClose, onUploaded }: MediaUploadModalProps) {
  const [mode, setMode] = useState<'files' | 'external'>('files');
  const [files, setFiles] = useState<File[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [title, setTitle] = useState('');
  const [altText, setAltText] = useState('');
  const [category, setCategory] = useState<MediaCategory>('Campus');
  const [showOnWebsite, setShowOnWebsite] = useState(true);
  const [externalUrl, setExternalUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const parsedExternal = useMemo(() => parseExternalVideo(externalUrl), [externalUrl]);

  function handleSelectFiles(incoming: FileList | null) {
    if (!incoming) return;
    setError('');
    const valid: File[] = [];
    const rejected: string[] = [];

    Array.from(incoming).forEach((file) => {
      if (!ALLOWED_TYPES.has(file.type)) {
        rejected.push(`${file.name} (unsupported type)`);
      } else if (file.size > MAX_BYTES) {
        rejected.push(`${file.name} (exceeds 50 MB limit)`);
      } else {
        valid.push(file);
      }
    });

    if (rejected.length > 0) {
      setError(`Skipped invalid files: ${rejected.join(', ')}`);
    }
    setFiles((prev) => [...prev, ...valid]);
  }

  function resetAndClose() {
    setFiles([]);
    setTitle('');
    setAltText('');
    setCaption('');
    setExternalUrl('');
    setProgress(0);
    setError('');
    onClose();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (mode === 'files') {
      if (files.length === 0) {
        setError('Please select or drop at least one image or video file.');
        return;
      }
      setBusy(true);
      setProgress(12);
      try {
        const created = await mediaApi.uploadFiles(
          files,
          { title, altText, category, showOnWebsite },
          (pct) => setProgress(pct)
        );
        onUploaded(created);
        resetAndClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Upload failed.');
      } finally {
        setBusy(false);
      }
    } else {
      if (!parsedExternal) {
        setError('Please enter a valid YouTube or Vimeo video URL.');
        return;
      }
      if (!title.trim()) {
        setError('Please provide a title for the video.');
        return;
      }
      setBusy(true);
      try {
        const created = await mediaApi.addExternalVideo({
          title: title.trim(),
          altText: altText.trim() || title.trim(),
          caption: caption.trim(),
          url: externalUrl.trim(),
          embedUrl: parsedExternal.embedUrl,
          thumbnailUrl: parsedExternal.thumbnailUrl,
          source: parsedExternal.source,
          category,
          showOnWebsite,
        });
        onUploaded([created]);
        resetAndClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not save video.');
      } finally {
        setBusy(false);
      }
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={resetAndClose}
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            className="relative z-10 w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col"
          >
            <div className="flex items-center justify-between px-6 py-4 bg-[#1E3A5F] text-white shrink-0">
              <div>
                <h3 className="text-base font-semibold">Add Media to Library</h3>
                <p className="text-xs text-white/75">
                  Upload photos/videos or embed YouTube &amp; Vimeo links
                </p>
              </div>
              <button
                type="button"
                onClick={resetAndClose}
                className="rounded-lg p-1.5 text-white/75 hover:bg-white/10"
                aria-label="Close upload modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Mode Switcher */}
            <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50 p-2 gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setMode('files');
                  setError('');
                }}
                className={`flex items-center justify-center gap-2 rounded-xl py-2 text-xs font-semibold transition ${
                  mode === 'files'
                    ? 'bg-white text-[#1E3A5F] shadow-xs border border-slate-200'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <UploadCloud className="h-4 w-4" />
                Upload Files (JPG, PNG, WEBP, MP4, WEBM)
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('external');
                  setError('');
                }}
                className={`flex items-center justify-center gap-2 rounded-xl py-2 text-xs font-semibold transition ${
                  mode === 'external'
                    ? 'bg-white text-[#1E3A5F] shadow-xs border border-slate-200'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Link2 className="h-4 w-4" />
                Add External Video URL (YouTube / Vimeo)
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
              {mode === 'files' ? (
                <>
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragActive(false);
                      handleSelectFiles(e.dataTransfer.files);
                    }}
                    onClick={() => fileInputRef.current?.click()}
                    className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center cursor-pointer transition ${
                      dragActive
                        ? 'border-[#1E3A5F] bg-[#1E3A5F]/5'
                        : 'border-slate-300 bg-slate-50/70 hover:border-[#1E3A5F]/60'
                    }`}
                  >
                    <UploadCloud className="h-9 w-9 text-[#1E3A5F]" />
                    <p className="mt-2.5 text-sm font-semibold text-slate-800">
                      Drag &amp; drop photos or videos here, or click to browse
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Supports JPG, PNG, WEBP, MP4, WEBM · Max 50 MB per file
                    </p>
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                      onChange={(e) => handleSelectFiles(e.target.files)}
                      className="hidden"
                    />
                  </div>

                  {files.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-slate-700">
                        Queued Files ({files.length})
                      </p>
                      <div className="max-h-36 overflow-y-auto space-y-1.5">
                        {files.map((f, idx) => (
                          <div
                            key={`${f.name}-${idx}`}
                            className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {f.type.startsWith('video/') ? (
                                <Film className="h-4 w-4 text-indigo-600 shrink-0" />
                              ) : (
                                <FileImage className="h-4 w-4 text-[#1E3A5F] shrink-0" />
                              )}
                              <span className="font-medium text-slate-800 truncate">{f.name}</span>
                              <span className="text-slate-400 shrink-0">
                                ({(f.size / (1024 * 1024)).toFixed(2)} MB)
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                              className="text-slate-400 hover:text-rose-600"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {busy && (
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs font-semibold text-[#1E3A5F]">
                        <span>Uploading media files…</span>
                        <span>{progress}%</span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className="h-full bg-[#1E3A5F] transition-all duration-200"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      YouTube or Vimeo URL *
                    </label>
                    <input
                      type="url"
                      value={externalUrl}
                      onChange={(e) => setExternalUrl(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=... or https://vimeo.com/..."
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
                      required
                    />
                  </div>

                  {parsedExternal && (
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-3 space-y-2.5">
                      <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                        <CheckCircle2 className="h-4 w-4" />
                        Valid {parsedExternal.source.toUpperCase()} embed detected — live preview:
                      </div>
                      <div className="aspect-video w-full overflow-hidden rounded-xl border border-slate-200 bg-black">
                        <iframe
                          src={parsedExternal.embedUrl}
                          title="Video preview"
                          className="h-full w-full"
                          allowFullScreen
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Metadata Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Title {mode === 'external' ? '*' : '(optional for batch)'}
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Annual Sports Day Relay"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Alt Text (Accessibility &amp; SEO)
                  </label>
                  <input
                    type="text"
                    value={altText}
                    onChange={(e) => setAltText(e.target.value)}
                    placeholder="Describe the image or video"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Category / Album
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as MediaCategory)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end pb-1">
                  <label className="flex items-center gap-2.5 cursor-pointer text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={showOnWebsite}
                      onChange={(e) => setShowOnWebsite(e.target.checked)}
                      className="h-4 w-4 rounded accent-[#1E3A5F]"
                    />
                    Show on Live Website Gallery
                  </label>
                </div>
              </div>

              {mode === 'external' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Caption</label>
                  <input
                    type="text"
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="Short description displayed beneath the video"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={resetAndClose}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-[#1E3A5F] px-5 py-2 text-xs font-semibold text-white hover:bg-[#142845] disabled:opacity-50"
                >
                  {busy
                    ? 'Saving…'
                    : mode === 'files'
                      ? `Upload ${files.length || ''} File${files.length === 1 ? '' : 's'}`
                      : 'Add Video to Library'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
