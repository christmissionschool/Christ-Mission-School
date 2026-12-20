import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Loader2, Move, Trash2, Upload, X, ZoomIn } from 'lucide-react';
import { usersApi } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { ConfirmModal } from '../ui/ConfirmModal';
import { UserAvatar } from '../ui/UserAvatar';
import type { AdminUser } from '../../types';

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const FRAME = 220; // crop frame size in CSS pixels

interface Draft {
  file: File;
  url: string;
  w: number;
  h: number;
  zoom: number;
  ox: number; // image left edge relative to the frame (always <= 0)
  oy: number;
}

/** Check a chosen file before it is sent. Returns an error message, or null when it is fine. */
export function validateAvatarFile(file: File): string | null {
  const name = file.name.toLowerCase();
  if (!ALLOWED_TYPES.includes(file.type) || !/\.(jpe?g|png|webp)$/.test(name)) {
    return 'Please choose a JPG, PNG or WEBP picture. SVG, PDF and other files are not allowed.';
  }
  if (file.size > AVATAR_MAX_BYTES) {
    return `This picture is ${(file.size / 1024 / 1024).toFixed(1)} MB. The limit is 2 MB — please choose a smaller file.`;
  }
  if (file.size === 0) return 'This file is empty.';
  return null;
}

function clampDraft(d: Draft): Draft {
  const s = (FRAME / Math.min(d.w, d.h)) * d.zoom;
  const minX = FRAME - d.w * s;
  const minY = FRAME - d.h * s;
  return { ...d, ox: Math.min(0, Math.max(minX, d.ox)), oy: Math.min(0, Math.max(minY, d.oy)) };
}

interface AvatarUploaderProps {
  user: AdminUser;
  /** Called with the updated account after a successful upload or removal. */
  onUpdated?: (user: AdminUser) => void;
  size?: number;
}

/**
 * Profile picture editor. Only rendered for the Super Admin; the server also refuses everyone else.
 */
export function AvatarUploader({ user, onUpdated, size = 96 }: AvatarUploaderProps) {
  const { notify } = useToast();
  const { applyUserUpdate } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removing, setRemoving] = useState(false);
  const pan = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  // Free the preview's memory when the picture changes or the editor closes (not on every zoom/drag).
  const draftUrl = draft?.url;
  useEffect(
    () => () => {
      if (draftUrl) URL.revokeObjectURL(draftUrl);
    },
    [draftUrl]
  );

  const pickFile = useCallback((file: File | undefined | null) => {
    setError(null);
    if (!file) return;
    const problem = validateAvatarFile(file);
    if (problem) {
      setError(problem);
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      if (!w || !h) {
        URL.revokeObjectURL(url);
        setError('This picture could not be read. Please try another file.');
        return;
      }
      const s = FRAME / Math.min(w, h);
      setDraft(clampDraft({ file, url, w, h, zoom: 1, ox: (FRAME - w * s) / 2, oy: (FRAME - h * s) / 2 }));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setError('This picture could not be read. Please try another file.');
    };
    img.src = url;
  }, []);

  const cancelDraft = () => {
    setDraft(null);
    setError(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const setZoom = (zoom: number) => {
    setDraft((d) => {
      if (!d) return d;
      // Keep the centre of the frame steady while zooming.
      const s1 = (FRAME / Math.min(d.w, d.h)) * d.zoom;
      const s2 = (FRAME / Math.min(d.w, d.h)) * zoom;
      const cx = (FRAME / 2 - d.ox) / s1;
      const cy = (FRAME / 2 - d.oy) / s1;
      return clampDraft({ ...d, zoom, ox: FRAME / 2 - cx * s2, oy: FRAME / 2 - cy * s2 });
    });
  };

  const nudge = (dx: number, dy: number) => setDraft((d) => (d ? clampDraft({ ...d, ox: d.ox + dx, oy: d.oy + dy }) : d));

  const save = async () => {
    if (!draft) return;
    const s = (FRAME / Math.min(draft.w, draft.h)) * draft.zoom;
    const crop = { x: -draft.ox / s / draft.w, y: -draft.oy / s / draft.h, size: 1 / draft.zoom };
    setUploading(true);
    setProgress(0);
    setError(null);
    try {
      const updated = await usersApi.uploadAvatar(user.id, draft.file, crop, setProgress);
      applyUserUpdate(updated);
      onUpdated?.(updated);
      notify(user.avatarUrl ? 'Profile picture changed' : 'Profile picture added', updated.fullName, 'success');
      cancelDraft();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Upload failed.';
      setError(msg);
      notify('Profile picture not saved', msg, 'error');
    } finally {
      setUploading(false);
    }
  };

  const remove = async () => {
    setRemoving(true);
    try {
      const updated = await usersApi.removeAvatar(user.id);
      applyUserUpdate(updated);
      onUpdated?.(updated);
      notify('Profile picture removed', updated.fullName, 'success');
      setConfirmRemove(false);
    } catch (e) {
      notify('Could not remove the picture', e instanceof Error ? e.message : undefined, 'error');
    } finally {
      setRemoving(false);
    }
  };

  const scale = draft ? (FRAME / Math.min(draft.w, draft.h)) * draft.zoom : 1;

  return (
    <div
      className={`rounded-2xl border-2 border-dashed p-4 transition ${
        dragOver ? 'border-[#1E3A5F] bg-[#1E3A5F]/5' : 'border-slate-200 bg-slate-50/60'
      }`}
      onDragOver={(e) => {
        if (uploading) return;
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (!uploading) pickFile(e.dataTransfer.files?.[0]);
      }}
      data-testid="avatar-uploader"
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        className="hidden"
        onChange={(e) => pickFile(e.target.files?.[0])}
        data-testid="avatar-file-input"
        aria-label="Choose a profile picture"
      />

      {!draft ? (
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
          <UserAvatar name={user.fullName || user.displayName} avatarUrl={user.avatarUrl} size={size} />
          <div className="flex-1 text-center sm:text-left">
            <p className="text-sm font-semibold text-slate-800">
              {user.avatarUrl ? 'Profile picture' : 'No profile picture yet'}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Drag a picture here or choose one. JPG, PNG or WEBP, up to 2 MB. It is saved as a square.
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#16304F] transition"
                data-testid="avatar-choose"
              >
                {user.avatarUrl ? <Camera className="h-3.5 w-3.5" /> : <Upload className="h-3.5 w-3.5" />}
                {user.avatarUrl ? 'Change Photo' : 'Upload Photo'}
              </button>
              {user.avatarUrl && (
                <button
                  type="button"
                  onClick={() => setConfirmRemove(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 transition"
                  data-testid="avatar-remove"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove Photo
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          <div
            className="relative shrink-0 cursor-grab touch-none overflow-hidden rounded-2xl bg-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] active:cursor-grabbing"
            style={{ width: FRAME, height: FRAME }}
            tabIndex={0}
            role="application"
            aria-label="Position the picture: drag, or use the arrow keys"
            onPointerDown={(e) => {
              if (uploading) return;
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              pan.current = { x: e.clientX, y: e.clientY, ox: draft.ox, oy: draft.oy };
            }}
            onPointerMove={(e) => {
              const p = pan.current;
              if (!p) return;
              setDraft((d) => (d ? clampDraft({ ...d, ox: p.ox + e.clientX - p.x, oy: p.oy + e.clientY - p.y }) : d));
            }}
            onPointerUp={() => (pan.current = null)}
            onPointerCancel={() => (pan.current = null)}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 20 : 5;
              const moves: Record<string, [number, number]> = {
                ArrowLeft: [step, 0],
                ArrowRight: [-step, 0],
                ArrowUp: [0, step],
                ArrowDown: [0, -step],
              };
              if (moves[e.key]) {
                e.preventDefault();
                nudge(...moves[e.key]);
              }
            }}
            data-testid="avatar-crop-frame"
          >
            <img
              src={draft.url}
              alt="New profile picture preview"
              draggable={false}
              className="pointer-events-none absolute max-w-none select-none"
              style={{ left: draft.ox, top: draft.oy, width: draft.w * scale, height: draft.h * scale }}
            />
            {/* Circular guide: the corners outside the circle are dimmed. */}
            <div
              className="pointer-events-none absolute inset-0 rounded-full"
              style={{ boxShadow: '0 0 0 999px rgba(15,23,42,0.55)' }}
            />
            <div className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-white/80" />
            {uploading && (
              <div className="absolute inset-0 flex items-center justify-center bg-slate-900/50">
                <Loader2 className="h-8 w-8 animate-spin text-white" />
              </div>
            )}
          </div>

          <div className="w-full flex-1 space-y-3">
            <div>
              <p className="text-sm font-semibold text-slate-800">Position your picture</p>
              <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                <Move className="h-3.5 w-3.5" /> Drag the picture (or use arrow keys) and zoom until it looks right.
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
              <ZoomIn className="h-4 w-4 text-slate-400" />
              <span className="sr-only">Zoom</span>
              <input
                type="range"
                min={1}
                max={4}
                step={0.01}
                value={draft.zoom}
                disabled={uploading}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="w-full accent-[#1E3A5F]"
                data-testid="avatar-zoom"
              />
            </label>
            <p className="truncate text-[11px] text-slate-400">
              {draft.file.name} · {(draft.file.size / 1024).toFixed(0)} KB · {draft.w}×{draft.h}
            </p>
            {uploading && (
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200" aria-label="Upload progress">
                <div className="h-full rounded-full bg-[#1E3A5F] transition-all" style={{ width: `${progress}%` }} />
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={save}
                disabled={uploading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#16304F] disabled:opacity-60 transition"
                data-testid="avatar-save"
              >
                {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                {uploading ? `Uploading… ${progress}%` : 'Save Photo'}
              </button>
              <button
                type="button"
                onClick={cancelDraft}
                disabled={uploading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60 transition"
              >
                <X className="h-3.5 w-3.5" />
                Cancel
              </button>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={uploading}
                className="inline-flex items-center gap-1.5 rounded-xl px-2 py-2 text-xs font-semibold text-[#1E3A5F] hover:underline disabled:opacity-60"
              >
                Choose another
              </button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700" data-testid="avatar-error">
          {error}
        </p>
      )}

      <ConfirmModal
        open={confirmRemove}
        title="Remove profile picture?"
        description={`The picture for ${user.fullName || user.username} will be deleted. Their initials are shown instead.`}
        confirmLabel="Remove Photo"
        busy={removing}
        onConfirm={remove}
        onCancel={() => setConfirmRemove(false)}
      />
    </div>
  );
}
