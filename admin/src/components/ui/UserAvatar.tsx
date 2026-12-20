import { useEffect, useState } from 'react';

interface UserAvatarProps {
  name?: string | null;
  avatarUrl?: string | null;
  /** Pixel size of the circle. */
  size?: number;
  className?: string;
  /** Darker style for the navy sidebar. */
  tone?: 'navy' | 'light';
}

/** Up to two initials from a name, e.g. "Rev. Thomas Mathew" → "TM". Titles like Mr./Mrs./Rev. are skipped. */
export function initialsOf(name?: string | null): string {
  const words = String(name || '')
    .replace(/[^\p{L}\p{N}\s.]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w && !/^(mr|mrs|ms|miss|dr|rev|fr|sr|br|prof)\.?$/i.test(w))
    .map((w) => w.replace(/\./g, ''))
    .filter(Boolean);
  if (!words.length) return 'A';
  const first = words[0].charAt(0);
  const last = words.length > 1 ? words[words.length - 1].charAt(0) : '';
  return (first + last).toUpperCase();
}

/** Round profile picture, or the person's initials when no picture is set (or it fails to load). */
export function UserAvatar({ name, avatarUrl, size = 32, className = '', tone = 'navy' }: UserAvatarProps) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [avatarUrl]);
  const dim = { width: size, height: size };
  const label = name ? `Profile picture of ${name}` : 'Profile picture';

  if (avatarUrl && !broken) {
    return (
      <img
        src={avatarUrl}
        alt={label}
        width={size}
        height={size}
        style={dim}
        onError={() => setBroken(true)}
        className={`shrink-0 rounded-full object-cover ring-1 ring-black/5 bg-slate-100 ${className}`}
        data-testid="user-avatar-img"
      />
    );
  }
  return (
    <span
      role="img"
      aria-label={label}
      style={{ ...dim, fontSize: Math.max(10, Math.round(size * 0.38)) }}
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-full font-bold ${
        tone === 'navy' ? 'bg-[#1E3A5F] text-[#D4AF37]' : 'bg-[#D4AF37] text-[#1E3A5F]'
      } ${className}`}
      data-testid="user-avatar-initials"
    >
      {initialsOf(name)}
    </span>
  );
}
