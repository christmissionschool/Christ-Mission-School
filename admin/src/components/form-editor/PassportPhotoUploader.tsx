import { useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  Crop,
  RefreshCw,
  Trash2,
  UserRound,
  X,
  ZoomIn,
} from 'lucide-react';
import type { StudentPhotoConfig } from '../../types';

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

interface PassportPhotoUploaderProps {
  config: StudentPhotoConfig;
  value: string;
  onChange: (nextUrl: string) => void;
}

export function PassportPhotoUploader({
  config,
  value,
  onChange,
}: PassportPhotoUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState('');

  // Crop / Zoom modal state
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1.1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [draggingImg, setDraggingImg] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number }>({
    x: 0,
    y: 0,
    ox: 0,
    oy: 0,
  });
  const cropImgRef = useRef<HTMLImageElement | null>(null);

  if (config.status === 'hidden') return null;

  const maxBytes = (config.maxSizeMb || 2) * 1024 * 1024;

  function processFile(file: File | undefined) {
    if (!file) return;
    setError('');
    if (!ALLOWED_MIMES.has(file.type)) {
      setError('Invalid format. Please upload a JPG, PNG, or WEBP image.');
      return;
    }
    if (file.size > maxBytes) {
      setError(`File exceeds the ${config.maxSizeMb || 2} MB maximum size limit.`);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) return;
      onChange(dataUrl);
      if (config.enableCropZoom) {
        setCropSrc(dataUrl);
        setZoom(1.1);
        setOffsetX(0);
        setOffsetY(0);
      }
    };
    reader.readAsDataURL(file);
  }

  function applyCrop() {
    const img = cropImgRef.current;
    if (!img || !cropSrc) {
      setCropSrc(null);
      return;
    }
    const outW = 350;
    const outH = 450; // 3.5 : 4.5 passport ratio
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, outW, outH);

    // Base cover scale relative to 210x270 preview frame mapped onto 350x450 canvas
    const frameW = 210;
    const frameH = 270;
    const ratio = outW / frameW;
    const baseScale = Math.max(frameW / img.naturalWidth, frameH / img.naturalHeight);
    const drawW = img.naturalWidth * baseScale * zoom * ratio;
    const drawH = img.naturalHeight * baseScale * zoom * ratio;
    const dx = (outW - drawW) / 2 + offsetX * ratio;
    const dy = (outH - drawH) / 2 + offsetY * ratio;

    ctx.drawImage(img, dx, dy, drawW, drawH);
    const cropped = canvas.toDataURL('image/jpeg', 0.9);
    onChange(cropped);
    setCropSrc(null);
  }

  return (
    <div className="flex flex-col items-center shrink-0">
      {/* Fixed Passport-Size Frame (140px x 180px · 3.5:4.5 ratio) */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          processFile(e.dataTransfer.files?.[0]);
        }}
        onClick={() => !value && inputRef.current?.click()}
        className={`group relative w-[140px] h-[180px] rounded-xl overflow-hidden border-2 transition shadow-sm flex flex-col items-center justify-center text-center select-none ${
          dragOver
            ? 'border-[#1E3A5F] bg-[#1E3A5F]/10 scale-[1.02]'
            : value
              ? 'border-[#1E3A5F]/30 bg-white'
              : 'border-dashed border-slate-300 bg-slate-50 hover:border-[#1E3A5F] hover:bg-slate-100/70 cursor-pointer'
        }`}
      >
        {value ? (
          <>
            <img
              src={value}
              alt="Student passport preview"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-slate-900/55 opacity-0 group-hover:opacity-100 transition flex flex-col items-center justify-center gap-1.5 p-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  inputRef.current?.click();
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[10px] font-bold text-[#1E3A5F] shadow hover:bg-slate-100"
              >
                <RefreshCw className="h-3 w-3" /> Change
              </button>
              {config.enableCropZoom && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCropSrc(value);
                    setZoom(1.1);
                    setOffsetX(0);
                    setOffsetY(0);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#D4AF37] px-2.5 py-1 text-[10px] font-bold text-[#142845] shadow"
                >
                  <Crop className="h-3 w-3" /> Crop / Zoom
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange('');
                  setError('');
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[10px] font-bold text-white shadow"
              >
                <Trash2 className="h-3 w-3" /> Remove
              </button>
            </div>
          </>
        ) : (
          <div className="px-3 py-2 flex flex-col items-center">
            <div className="h-14 w-14 rounded-full bg-[#1E3A5F]/10 text-[#1E3A5F] flex items-center justify-center mb-2">
              <UserRound className="h-7 w-7" />
            </div>
            <p className="text-[11px] font-bold text-[#1E3A5F] leading-tight">
              {config.label || 'Upload Passport-Size Photo'}
              {config.status === 'mandatory' && <span className="text-rose-500 ml-0.5">*</span>}
            </p>
            <p className="mt-1 text-[9.5px] text-slate-500 leading-snug">
              JPG/PNG, Max {config.maxSizeMb || 2}MB
            </p>
            <span className="mt-2 inline-flex items-center gap-1 rounded-md bg-[#1E3A5F] px-2 py-0.5 text-[9.5px] font-semibold text-white">
              <Camera className="h-2.5 w-2.5 text-[#D4AF37]" /> Choose / Drop
            </span>
          </div>
        )}

        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            processFile(e.target.files?.[0]);
            e.target.value = '';
          }}
          className="hidden"
        />
      </div>

      {/* Quick Action Controls Underneath */}
      {value && (
        <div className="mt-2 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-[#1E3A5F] hover:bg-slate-50"
          >
            Change Photo
          </button>
          <button
            type="button"
            onClick={() => {
              onChange('');
              setError('');
            }}
            className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[10px] font-semibold text-rose-600 hover:bg-rose-100"
          >
            Remove
          </button>
        </div>
      )}

      {config.helperText && !error && (
        <p className="mt-1.5 max-w-[155px] text-center text-[10px] text-slate-500 leading-snug">
          {config.helperText}
        </p>
      )}

      {error && (
        <p className="mt-1.5 max-w-[165px] text-center text-[10px] font-semibold text-rose-600 flex items-start gap-1">
          <AlertCircle className="h-3 w-3 shrink-0 mt-0.5" />
          <span>{error}</span>
        </p>
      )}

      {/* Built-in Passport Crop & Zoom Modal */}
      {cropSrc && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 bg-[#1E3A5F] text-white">
              <div className="flex items-center gap-2">
                <Crop className="h-4 w-4 text-[#D4AF37]" />
                <h4 className="text-xs font-semibold">Adjust Passport Photo (3.5 × 4.5)</h4>
              </div>
              <button
                type="button"
                onClick={() => setCropSrc(null)}
                className="rounded-lg p-1 text-white/75 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 flex flex-col items-center gap-4">
              <p className="text-[11px] text-slate-500 text-center">
                Drag image to center the student&apos;s face inside the passport guide frame.
              </p>

              {/* 210x270 interactive crop frame */}
              <div
                onMouseDown={(e) => {
                  setDraggingImg(true);
                  dragStartRef.current = {
                    x: e.clientX,
                    y: e.clientY,
                    ox: offsetX,
                    oy: offsetY,
                  };
                }}
                onMouseMove={(e) => {
                  if (!draggingImg) return;
                  setOffsetX(dragStartRef.current.ox + (e.clientX - dragStartRef.current.x));
                  setOffsetY(dragStartRef.current.oy + (e.clientY - dragStartRef.current.y));
                }}
                onMouseUp={() => setDraggingImg(false)}
                onMouseLeave={() => setDraggingImg(false)}
                className="relative w-[210px] h-[270px] rounded-xl overflow-hidden border-2 border-[#1E3A5F] bg-slate-900 cursor-move select-none shadow-inner"
              >
                <img
                  ref={cropImgRef}
                  src={cropSrc}
                  alt="Crop preview"
                  draggable={false}
                  style={{
                    transform: `translate(${offsetX}px, ${offsetY}px) scale(${zoom})`,
                  }}
                  className="h-full w-full object-cover pointer-events-none"
                />
                {/* Subtle Passport Head Guide Overlay */}
                <div className="pointer-events-none absolute inset-0 border-2 border-dashed border-[#D4AF37]/70 rounded-xl flex items-center justify-center">
                  <div className="w-28 h-36 rounded-full border border-white/55 -mt-6" />
                </div>
              </div>

              {/* Zoom Slider */}
              <div className="w-full flex items-center gap-2.5">
                <ZoomIn className="h-4 w-4 text-[#1E3A5F] shrink-0" />
                <input
                  type="range"
                  min={1}
                  max={2.6}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="w-full accent-[#1E3A5F]"
                />
                <span className="font-mono text-[11px] font-semibold text-slate-600 w-10 text-right">
                  {zoom.toFixed(1)}×
                </span>
              </div>

              <div className="flex w-full justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCropSrc(null)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={applyCrop}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#142845]"
                >
                  <Check className="h-3.5 w-3.5 text-[#D4AF37]" /> Apply Photo
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
