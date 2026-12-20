import { Info, Mail, Phone, ShieldCheck, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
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
  const roleLabel = isSuperAdmin ? 'Super Admin' : 'Admission Admin';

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
    </div>
  );
}
