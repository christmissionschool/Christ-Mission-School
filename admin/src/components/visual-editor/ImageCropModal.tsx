import { useCallback, useEffect, useRef, useState } from 'react';
import { Crop, Loader2, X } from 'lucide-react';
import { mediaApi } from '../../services/api';

type Rect = { x: number; y: number; w: number; h: number }; // in displayed-image pixels
const ASPECTS: Array<{ id: string; label: string; ratio: number | null }> = [
  { id: 'free', label: 'Free', ratio: null },
  { id: 'orig', label: 'Original', ratio: -1 },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '3:2', label: '3:2', ratio: 3 / 2 },
];
const MIN = 24;
const MAX_OUTPUT = 2400;

/**
 * Crop an image and save the result as a NEW media library item (the original file is never changed).
 * Images hosted on other sites cannot be read by the browser for cropping; those must be uploaded first.
 */
export function ImageCropModal({
  open,
  src,
  onClose,
  onCropped,
}: {
  open: boolean;
  src: string;
  onClose: () => void;
  onCropped: (url: string) => void;
}) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [display, setDisplay] = useState<{ w: number; h: number; natW: number; natH: number } | null>(null);
  const [rect, setRect] = useState<Rect>({ x: 0, y: 0, w: 0, h: 0 });
  const [aspect, setAspect] = useState('free');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const drag = useRef<{ mode: 'move' | 'resize'; startX: number; startY: number; start: Rect } | null>(null);

  useEffect(() => {
    if (open) {
      setDisplay(null);
      setError('');
      setAspect('free');
    }
  }, [open, src]);

  const ratioFor = useCallback(
    (id: string) => {
      const a = ASPECTS.find((x) => x.id === id);
      if (!a || a.ratio === null) return null;
      if (a.ratio === -1) return display ? display.natW / display.natH : null;
      return a.ratio;
    },
    [display]
  );

  function onImgLoad() {
    const img = imgRef.current;
    if (!img) return;
    const w = img.clientWidth;
    const h = img.clientHeight;
    setDisplay({ w, h, natW: img.naturalWidth, natH: img.naturalHeight });
    setRect({ x: Math.round(w * 0.1), y: Math.round(h * 0.1), w: Math.round(w * 0.8), h: Math.round(h * 0.8) });
  }

  function applyAspect(id: string) {
    setAspect(id);
    const r = ratioFor(id);
    if (!r || !display) return;
    // Largest box of that ratio that fits, centred on the current box
    let w = Math.min(display.w, rect.w || display.w);
    let h = w / r;
    if (h > display.h) {
      h = display.h;
      w = h * r;
    }
    const cx = rect.x + rect.w / 2;
    const cy = rect.y + rect.h / 2;
    const x = Math.max(0, Math.min(display.w - w, cx - w / 2));
    const y = Math.max(0, Math.min(display.h - h, cy - h / 2));
    setRect({ x, y, w, h });
  }

  useEffect(() => {
    if (!open) return;
    const move = (e: PointerEvent) => {
      const d = drag.current;
      if (!d || !display) return;
      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;
      if (d.mode === 'move') {
        setRect({
          ...d.start,
          x: Math.max(0, Math.min(display.w - d.start.w, d.start.x + dx)),
          y: Math.max(0, Math.min(display.h - d.start.h, d.start.y + dy)),
        });
      } else {
        const r = ratioFor(aspect);
        let w = Math.max(MIN, Math.min(display.w - d.start.x, d.start.w + dx));
        let h = r ? w / r : Math.max(MIN, Math.min(display.h - d.start.y, d.start.h + dy));
        if (r && d.start.y + h > display.h) {
          h = display.h - d.start.y;
          w = h * r;
        }
        setRect({ ...d.start, w, h });
      }
    };
    const up = () => {
      drag.current = null;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, [open, display, aspect, ratioFor]);

  async function save() {
    const img = imgRef.current;
    if (!img || !display) return;
    setSaving(true);
    setError('');
    try {
      const scaleX = display.natW / display.w;
      const scaleY = display.natH / display.h;
      const sw = rect.w * scaleX;
      const sh = rect.h * scaleY;
      const out = Math.min(1, MAX_OUTPUT / Math.max(sw, sh));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(sw * out);
      canvas.height = Math.round(sh * out);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Your browser cannot crop images.');
      ctx.drawImage(img, rect.x * scaleX, rect.y * scaleY, sw, sh, 0, 0, canvas.width, canvas.height);
      const isPng = /\.png($|\?)/i.test(src);
      let blob: Blob | null;
      try {
        blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, isPng ? 'image/png' : 'image/jpeg', 0.9));
      } catch {
        throw new Error('This image is stored on another website, so it cannot be cropped here. Upload it to the Media Library first.');
      }
      if (!blob) throw new Error('Could not create the cropped image.');
      const file = new File([blob], `cropped-${Date.now()}.${isPng ? 'png' : 'jpg'}`, { type: blob.type });
      const [asset] = await mediaApi.uploadFiles([file], { title: 'Cropped photo', category: 'Campus', showOnWebsite: false }, () => {});
      if (!asset) throw new Error('Upload failed.');
      onCropped(asset.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not crop this image.');
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;
  const sameOrigin = (() => {
    try {
      return new URL(src, window.location.href).origin === window.location.origin;
    } catch {
      return false;
    }
  })();

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/60 p-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Crop image"
        className="w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <div className="flex items-center gap-2">
            <Crop className="h-4 w-4 text-[#D4AF37]" />
            <h2 className="text-sm font-semibold text-slate-900">Crop image</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 px-5 py-2.5">
          <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Shape</span>
          {ASPECTS.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => applyAspect(a.id)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${aspect === a.id ? 'bg-[#1E3A5F] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
            >
              {a.label}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-center bg-slate-900 p-4">
          {!sameOrigin ? (
            <p className="max-w-md py-16 text-center text-xs text-slate-200">
              This image is stored on another website, so it cannot be cropped here. Use <strong>Replace</strong> and upload the photo to the
              Media Library first.
            </p>
          ) : (
            <div className="relative inline-block select-none" style={{ touchAction: 'none' }}>
              <img ref={imgRef} src={src} alt="" onLoad={onImgLoad} draggable={false} className="block max-h-[56vh] max-w-full" />
              {display && (
                <div
                  className="absolute cursor-move border-2 border-white"
                  style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h, boxShadow: '0 0 0 9999px rgba(15,23,42,.6)' }}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    drag.current = { mode: 'move', startX: e.clientX, startY: e.clientY, start: rect };
                  }}
                >
                  <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                    {Array.from({ length: 9 }).map((_, i) => (
                      <div key={i} className="border border-white/25" />
                    ))}
                  </div>
                  <div
                    role="slider"
                    aria-label="Resize crop area"
                    aria-valuenow={Math.round(rect.w)}
                    tabIndex={0}
                    className="absolute -bottom-2 -right-2 h-4 w-4 cursor-se-resize rounded-sm border-2 border-[#1E3A5F] bg-white"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      drag.current = { mode: 'resize', startX: e.clientX, startY: e.clientY, start: rect };
                    }}
                  />
                </div>
              )}
            </div>
          )}
        </div>
        {error && <p className="mx-5 mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
        <div className="flex items-center justify-between gap-3 px-5 py-3">
          <p className="text-[11px] text-slate-500">
            {display ? `${Math.round(rect.w * (display.natW / display.w))} × ${Math.round(rect.h * (display.natH / display.h))} px · saved as a new photo` : ''}
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              Cancel
            </button>
            <button
              type="button"
              disabled={!display || saving || !sameOrigin}
              onClick={save}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#142845] disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {saving ? 'Saving…' : 'Apply crop'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
