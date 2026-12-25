import React, { useState } from 'react';
import { Info, KeyRound, Loader2, Mail, Phone, ShieldCheck, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { authApi } from '../services/api';
import { AvatarUploader } from '../components/profile/AvatarUploader';
import { UserAvatar } from '../components/ui/UserAvatar';

function formatDate(iso?: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

/** "My Profile": everyone sees their own details; only the Super Admin can change the picture. */
export function ProfilePage() {
  const { user, isSuperAdmin } = useAuth();
  if (!user) return null;
  const roleLabel = isSuperAdmin ? 'Super Admin' : 'Admin';

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-semibold text-[#1E3A5F]">My Profile</h1>
        <p className="mt-1 text-sm text-slate-500">Your account details and profile picture.</p>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-sm font-semibold text-slate-800">Profile picture</h2>
        {isSuperAdmin ? (
          <AvatarUploader user={user} size={112} />
        ) : (
          <div className="flex flex-col items-center gap-4 sm:flex-row" data-testid="avatar-readonly">
            <UserAvatar name={user.fullName || user.displayName} avatarUrl={user.avatarUrl} size={112} />
            <p className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
              Contact Super Admin to update your profile picture.
            </p>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-sm font-semibold text-slate-800">Account</h2>
        <dl className="grid gap-4 sm:grid-cols-2">
          <div className="flex items-start gap-3">
            <UserRound className="mt-0.5 h-4 w-4 text-slate-400" />
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Name</dt>
              <dd className="text-sm text-slate-800">{user.fullName || user.displayName}</dd>
              <dd className="text-xs text-slate-500">@{user.username}</dd>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-4 w-4 text-slate-400" />
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Role</dt>
              <dd className="text-sm text-slate-800">{roleLabel}</dd>
              <dd className="text-xs text-slate-500">Last sign-in: {formatDate(user.lastLoginAt)}</dd>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Mail className="mt-0.5 h-4 w-4 text-slate-400" />
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Email</dt>
              <dd className="break-all text-sm text-slate-800">{user.email || '—'}</dd>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Phone className="mt-0.5 h-4 w-4 text-slate-400" />
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Phone</dt>
              <dd className="text-sm text-slate-800">{user.phone || '—'}</dd>
            </div>
          </div>
        </dl>
        {!isSuperAdmin && (
          <p className="mt-4 text-xs text-slate-500">To change your name, email or phone, please ask the Super Admin.</p>
        )}
      </section>

      <ChangePasswordSection />
    </div>
  );
}

/** Every staff member can change their own password; other computers signed in to the account are signed out. */
function ChangePasswordSection() {
  const { notify } = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (next.trim().length < 8) return setError('New password must be at least 8 characters.');
    if (next !== confirm) return setError('The two new passwords do not match.');
    if (next === current) return setError('New password must be different from the current one.');
    setSaving(true);
    try {
      const message = await authApi.changePassword(current, next.trim());
      setCurrent('');
      setNext('');
      setConfirm('');
      notify('Password changed', message, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change the password.');
    } finally {
      setSaving(false);
    }
  }

  const input =
    'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#1E3A5F] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/15';

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold text-slate-800">
        <KeyRound className="h-4 w-4 text-slate-400" /> Change password
      </h2>
      <p className="mb-4 text-xs text-slate-500">
        At least 8 characters. Any other computer signed in to your account will be signed out.
      </p>
      <form onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-3" data-testid="change-password-form">
        <label className="text-xs font-medium text-slate-600">
          Current password
          <input type="password" autoComplete="current-password" required value={current}
            onChange={(e) => setCurrent(e.target.value)} className={`${input} mt-1`} />
        </label>
        <label className="text-xs font-medium text-slate-600">
          New password
          <input type="password" autoComplete="new-password" required minLength={8} value={next}
            onChange={(e) => setNext(e.target.value)} className={`${input} mt-1`} />
        </label>
        <label className="text-xs font-medium text-slate-600">
          Confirm new password
          <input type="password" autoComplete="new-password" required minLength={8} value={confirm}
            onChange={(e) => setConfirm(e.target.value)} className={`${input} mt-1`} />
        </label>
        {error && <p className="sm:col-span-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700" role="alert">{error}</p>}
        <div className="sm:col-span-3">
          <button type="submit" disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-bold text-white hover:bg-[#142845] disabled:opacity-60">
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Change password
          </button>
        </div>
      </form>
    </section>
  );
}
