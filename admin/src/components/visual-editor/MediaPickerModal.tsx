import { useEffect, useMemo, useRef, useState } from 'react';
import { Image as ImageIcon, Loader2, Search, UploadCloud, X } from 'lucide-react';
import { mediaApi } from '../../services/api';
import type { MediaAsset } from '../../types';

const ACCEPT = 'image/jpeg,image/png,image/webp';
const MAX_BYTES = 15 * 1024 * 1024;

/** Pick an image from the Media Library, or upload a new one, for the Visual Page Editor. */
export function MediaPickerModal({
  open,
  onClose,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (url: string, asset?: MediaAsset) => void;
}) {
  const [assets, setAssets] = useState<MediaAsset[] | null>(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [uploading, setUploading] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setError('');
    mediaApi
      .list()
      .then((list) => setAssets(list.filter((a) => a.type === 'image')))
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load the media library.'));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (assets || []).filter((a) => !q || `${a.title} ${a.altText} ${a.category}`.toLowerCase().includes(q));
  }, [assets, query]);

  async function upload(file: File) {
    if (!ACCEPT.split(',').includes(file.type)) return setError('Please choose a JPG, PNG or WebP image.');
    if (file.size > MAX_BYTES) return setError('That image is larger than 15 MB.');
    setError('');
    setUploading(0);
    try {
      const [asset] = await mediaApi.uploadFiles(
        [file],
        { title: file.name.replace(/\.[a-z0-9]+$/i, ''), category: 'Campus', showOnWebsite: false },
        (p) => setUploading(p)
      );
      if (!asset) throw new Error('Upload failed.');
      onPick(asset.url, asset);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed.');
    } finally {
      setUploading(null);
    }
  }

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/50 p-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Choose an image"
        className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Choose an image</h2>
            <p className="text-[11px] text-slate-500">From the Media Library, or upload a new photo.</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-3">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search photos…"
              className="w-full rounded-xl border border-slate-200 py-2 pl-8 pr-3 text-xs focus:border-[#1E3A5F] focus:outline-none"
            />
          </div>
          <input
            ref={fileRef}
            type="file"
            accept={ACCEPT}
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void upload(f);
            }}
          />
          <button
            type="button"
            disabled={uploading !== null}
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#142845] disabled:opacity-60"
          >
            {uploading !== null ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UploadCloud className="h-3.5 w-3.5" />}
            {uploading !== null ? `Uploading ${uploading}%` : 'Upload new photo'}
          </button>
        </div>
        {error && <p className="mx-5 mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
        <div className="min-h-[240px] flex-1 overflow-y-auto p-5">
          {assets === null && !error ? (
            <div className="flex h-40 items-center justify-center text-xs text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading photos…
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex h-40 flex-col items-center justify-center gap-2 text-xs text-slate-500">
              <ImageIcon className="h-6 w-6 text-slate-300" />
              {query ? 'No photos match your search.' : 'The media library has no photos yet. Upload one above.'}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {filtered.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => onPick(a.url, a)}
                  className="group overflow-hidden rounded-xl border border-slate-200 text-left hover:border-[#1E3A5F] hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
                >
                  <div className="aspect-[4/3] bg-slate-100">
                    <img src={a.thumbnailUrl || a.url} alt={a.altText || a.title} loading="lazy" className="h-full w-full object-cover" />
                  </div>
                  <p className="truncate px-2 py-1.5 text-[11px] font-medium text-slate-700 group-hover:text-[#1E3A5F]">{a.title}</p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
