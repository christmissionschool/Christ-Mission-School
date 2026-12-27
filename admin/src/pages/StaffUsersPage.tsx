import { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { usersApi } from '../services/api';
import type { AdminAccountStatus, AdminRole, AdminUser, PermissionDef, PermissionKey } from '../types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { TableSkeleton } from '../components/ui/Skeletons';
import { UserAvatar } from '../components/ui/UserAvatar';
import { AvatarUploader } from '../components/profile/AvatarUploader';
import { useEscapeKey } from '../lib/useEscapeKey';
import { copyText } from '../lib/clipboard';

const MAX_ADMINS = 3;

const DEFAULT_STAFF_PERMISSIONS: PermissionKey[] = [
  'admissions.view',
  'admissions.edit',
  'admissions.approve',
  'admissions.documents',
  'admissions.export',
  'content.edit',
];

function generateTempPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789@#';
  let out = 'CMS@';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function StaffUsersPage() {
  const { user: currentUser } = useAuth();
  const { notify } = useToast();

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | AdminRole>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AdminAccountStatus>('ALL');

  // Create / Edit Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<AdminRole>('admission_admin');
  const [status, setStatus] = useState<AdminAccountStatus>('Active');
  const [password, setPassword] = useState('');
  const [permissions, setPermissions] = useState<PermissionKey[]>(DEFAULT_STAFF_PERMISSIONS);
  const [catalog, setCatalog] = useState<PermissionDef[]>([]);
  const [showPass, setShowPass] = useState(false);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Invite snippet shown after creation / password reset
  const [inviteCard, setInviteCard] = useState<{
    fullName: string;
    username: string;
    email: string;
    password: string;
    role: AdminRole;
  } | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  // Reset Password Modal
  const [resetTarget, setResetTarget] = useState<AdminUser | null>(null);
  const [resetPass, setResetPass] = useState('');
  const [resetting, setResetting] = useState(false);

  // Profile picture modal
  const [photoTarget, setPhotoTarget] = useState<AdminUser | null>(null);
  useEscapeKey(Boolean(photoTarget), () => setPhotoTarget(null));

  // Delete Modal
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    usersApi
      .list()
      .then((list) => setUsers(list))
      .catch((err) => notify('Could not load staff accounts', err.message, 'error'))
      .finally(() => setLoading(false));
    usersApi
      .permissionCatalog()
      .then(setCatalog)
      .catch(() => setCatalog([]));
  }, [notify]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (statusFilter !== 'ALL' && u.status !== statusFilter) return false;
      if (q) {
        const hay = `${u.fullName} ${u.username} ${u.email} ${u.phone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, search, roleFilter, statusFilter]);

  const adminCount = users.filter((u) => u.role === 'admission_admin').length;
  const slotsFull = adminCount >= MAX_ADMINS;

  function openCreateModal() {
    if (slotsFull) return;
    setEditingUser(null);
    setFullName('');
    setUsername('');
    setEmail('');
    setPhone('');
    setRole('admission_admin');
    setStatus('Active');
    setPermissions(DEFAULT_STAFF_PERMISSIONS);
    setPassword(generateTempPassword());
    setShowPass(true);
    setFormError('');
    setFormOpen(true);
  }

  function openEditModal(u: AdminUser) {
    setEditingUser(u);
    setFullName(u.fullName);
    setUsername(u.username);
    setEmail(u.email);
    setPhone(u.phone || '');
    setRole(u.role);
    setStatus(u.status);
    setPermissions(u.permissions ?? DEFAULT_STAFF_PERMISSIONS);
    setPassword('');
    setShowPass(false);
    setFormError('');
    setFormOpen(true);
  }

  async function handleSaveUser(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    if (!fullName.trim() || !username.trim() || !email.trim()) {
      setFormError('Full name, username, and email are required.');
      return;
    }
    if (!editingUser && password.trim().length < 8) {
      setFormError('Initial password must be at least 8 characters.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingUser) {
        const updated = await usersApi.update(editingUser.id, {
          fullName: fullName.trim(),
          username: username.trim(),
          email: email.trim(),
          phone: phone.trim(),
          status,
          ...(role === 'admission_admin' ? { permissions } : {}),
        });
        setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
        notify('Account updated', `Saved details for ${updated.fullName}.`, 'success');
      } else {
        const created = await usersApi.create({
          fullName: fullName.trim(),
          username: username.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password: password.trim(),
          role: 'admission_admin',
          status,
          ...(role === 'admission_admin' ? { permissions } : {}),
        });
        setUsers((prev) => [...prev, created]);
        setInviteCard({
          fullName: created.fullName,
          username: created.username,
          email: created.email,
          password: password.trim(),
          role: created.role,
        });
        notify(
          'Staff account created',
          `${created.fullName} added as ${
            created.role === 'super_admin' ? 'Super Admin' : 'Admin'
          }.`,
          'success'
        );
      }
      setFormOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save staff account.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleStatus(u: AdminUser) {
    if (u.id === currentUser?.id) return;
    const nextStatus: AdminAccountStatus = u.status === 'Active' ? 'Suspended' : 'Active';
    try {
      const updated = await usersApi.update(u.id, { status: nextStatus });
      setUsers((prev) => prev.map((item) => (item.id === u.id ? updated : item)));
      notify(
        nextStatus === 'Active' ? 'Account reactivated' : 'Account suspended',
        `${u.fullName} is now ${nextStatus}.`,
        nextStatus === 'Active' ? 'success' : 'warning'
      );
    } catch (err) {
      notify('Action blocked', err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  }

  async function handleConfirmResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget || resetPass.trim().length < 8) {
      notify('Password too short', 'New password must be at least 8 characters.', 'warning');
      return;
    }
    setResetting(true);
    try {
      await usersApi.resetPassword(resetTarget.id, resetPass.trim());
      setInviteCard({
        fullName: resetTarget.fullName,
        username: resetTarget.username,
        email: resetTarget.email,
        password: resetPass.trim(),
        role: resetTarget.role,
      });
      notify('Password reset', `Updated credentials for ${resetTarget.fullName}.`, 'success');
      setResetTarget(null);
      setResetPass('');
    } catch (err) {
      notify('Reset failed', err instanceof Error ? err.message : 'Error resetting password.', 'error');
    } finally {
      setResetting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await usersApi.remove(deleteTarget.id);
      setUsers((prev) => prev.filter((u) => u.id !== deleteTarget.id));
      notify('Account deleted', `Removed ${deleteTarget.fullName} from staff access.`, 'info');
      setDeleteTarget(null);
    } catch (err) {
      notify('Cannot delete account', err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setDeleting(false);
    }
  }

  function copyInviteMessage() {
    if (!inviteCard) return;
    const loginUrl = `${window.location.origin}/admin/login`;
    const roleLabel = inviteCard.role === 'super_admin' ? 'Super Admin' : 'Admin';
    const text = `Christ Mission School — ${roleLabel} Access\nPortal: ${loginUrl}\nName: ${inviteCard.fullName}\nUsername / Email: ${inviteCard.username} (${inviteCard.email})\nPassword: ${inviteCard.password}`;
    void copyText(text);
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 2000);
  }

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto">
        <TableSkeleton rows={5} />
      </div>
    );
  }

  const superCount = users.filter((u) => u.role === 'super_admin').length;
  const admAdminCount = users.filter((u) => u.role === 'admission_admin').length;
  const activeCount = users.filter((u) => u.status === 'Active').length;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#1E3A5F]">
            Staff &amp; Admin Account Management
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            One Super Admin and up to {MAX_ADMINS} Admin accounts. No other accounts can be created.
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-3">
            <span
              data-testid="admin-slots"
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                slotsFull ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-slate-100 text-slate-700'
              }`}
            >
              Admins: {adminCount} / {MAX_ADMINS}
            </span>
            <button
              type="button"
              onClick={openCreateModal}
              disabled={slotsFull}
              className="inline-flex items-center gap-2 rounded-xl bg-[#1E3A5F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#142845] shadow-sm transition disabled:cursor-not-allowed disabled:opacity-50"
            >
              <UserPlus className="h-4 w-4 text-[#D4AF37]" />
              Create Admin
            </button>
          </div>
          {slotsFull && (
            <p className="text-[11px] text-rose-700">
              The maximum of {MAX_ADMINS} Admin accounts has been reached. Delete an Admin to free a slot.
            </p>
          )}
        </div>
      </div>

      {/* Onboarding Invite Banner (after creating account or resetting password) */}
      {inviteCard && (
        <section className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Credentials Ready for {inviteCard.fullName}
            </p>
            <p className="text-xs text-emerald-800">
              Login URL: <code className="bg-white px-1.5 py-0.5 rounded font-mono">{window.location.origin}/admin/login</code> ·
              Username: <strong className="font-mono">{inviteCard.username}</strong> · Password:{' '}
              <strong className="font-mono">{inviteCard.password}</strong>
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={copyInviteMessage}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              {copiedInvite ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedInvite ? 'Copied Invite!' : 'Copy Invite Link & Login'}
            </button>
            <button
              type="button"
              onClick={() => setInviteCard(null)}
              className="rounded-lg p-1.5 text-emerald-700 hover:bg-emerald-100"
              aria-label="Dismiss credentials banner"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Admin Accounts', val: users.length, icon: Users, tone: 'bg-[#1E3A5F]/10 text-[#1E3A5F]' },
          { label: 'Super Admins', val: superCount, icon: Shield, tone: 'bg-[#FDF8E7] text-[#997A18]' },
          { label: 'Admins', val: admAdminCount, icon: UserCheck, tone: 'bg-teal-50 text-teal-700' },
          { label: 'Active Accounts', val: activeCount, icon: ShieldCheck, tone: 'bg-emerald-50 text-emerald-700' },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <article key={card.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {card.label}
                </p>
                <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${card.tone}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2.5 text-2xl font-bold text-slate-900">{card.val}</p>
            </article>
          );
        })}
      </section>

      {/* Permission Matrix Info Card */}
      <section className="rounded-2xl border border-[#1E3A5F]/15 bg-white p-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl bg-[#1E3A5F]/5 p-3.5 border border-[#1E3A5F]/15">
          <p className="font-bold text-[#1E3A5F] flex items-center gap-1.5">
            <Shield className="h-4 w-4 text-[#D4AF37]" /> Super Admin Permissions
          </p>
          <p className="mt-1 text-slate-600 leading-relaxed">
            The single owner account: full control over every module, site settings, payment gateway and Admin accounts. It cannot be deleted, suspended or demoted, and a second one cannot be created.
          </p>
        </div>
        <div className="rounded-xl bg-teal-50/70 p-3.5 border border-teal-200">
          <p className="font-bold text-teal-900 flex items-center gap-1.5">
            <UserCheck className="h-4 w-4 text-teal-600" /> Admin Permissions (up to 3 accounts)
          </p>
          <p className="mt-1 text-teal-900/80 leading-relaxed">
            Works on admissions and, if allowed, News and Life at CMS. Each Admin can be given only the actions they need (approve, verify documents, export, delete) when you create or edit the account.
          </p>
        </div>
      </section>

      {/* Search, Filters & Table */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, username, email, phone…"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-10 pr-3 text-xs focus:border-[#1E3A5F] focus:bg-white focus:outline-none"
            />
          </div>
          <div className="md:col-span-3">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as typeof roleFilter)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              <option value="ALL">All Roles</option>
              <option value="super_admin">Super Admin</option>
              <option value="admission_admin">Admin</option>
            </select>
          </div>
          <div className="md:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
            >
              <option value="ALL">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Suspended">Suspended</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Staff Member</th>
                <th className="px-4 py-3">Email &amp; Phone</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Last Login</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((u) => {
                const isSelf = u.id === currentUser?.id;
                return (
                  <tr key={u.id} className="hover:bg-slate-50/75 transition">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setPhotoTarget(u)}
                          className="group relative shrink-0 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
                          title={`Profile picture — ${u.fullName}`}
                          aria-label={`Change profile picture for ${u.fullName}`}
                          data-testid={`row-avatar-${u.username}`}
                        >
                          <UserAvatar name={u.fullName || u.username} avatarUrl={u.avatarUrl} size={36} />
                          <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-white bg-[#D4AF37] text-[#1E3A5F] opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                            <Camera className="h-2.5 w-2.5" />
                          </span>
                        </button>
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-semibold text-slate-900">{u.fullName}</p>
                            {isSelf && (
                              <span className="rounded-full bg-[#1E3A5F]/10 px-2 py-0.5 text-[10px] font-bold text-[#1E3A5F]">
                                You
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] font-mono text-slate-500">@{u.username}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-slate-800">{u.email}</p>
                      <p className="text-[11px] text-slate-500">{u.phone || '—'}</p>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {u.role === 'super_admin' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#1E3A5F] px-2.5 py-1 text-[11px] font-semibold text-[#F6DF8F]">
                          <Shield className="h-3 w-3" /> Super Admin
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 border border-teal-200 px-2.5 py-1 text-[11px] font-semibold text-teal-800">
                          <UserCheck className="h-3 w-3" /> Admin
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          u.status === 'Active'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            u.status === 'Active' ? 'bg-emerald-500' : 'bg-rose-500'
                          }`}
                        />
                        {u.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-slate-600">
                      {u.lastLoginAt
                        ? new Date(u.lastLoginAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : 'Never signed in'}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPhotoTarget(u)}
                          className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#1E3A5F]"
                          title="Profile picture"
                          data-testid={`row-photo-${u.username}`}
                        >
                          <Camera className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-[#1E3A5F]"
                          title="Edit account"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(u);
                            setResetPass(generateTempPassword());
                          }}
                          className="rounded-lg p-1.5 text-slate-600 hover:bg-amber-50 hover:text-amber-700"
                          title="Reset password"
                        >
                          <KeyRound className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={isSelf || u.role === 'super_admin'}
                          onClick={() => handleToggleStatus(u)}
                          className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                          title={
                            u.role === 'super_admin'
                              ? 'The Super Admin account cannot be suspended'
                              : u.status === 'Active'
                                ? 'Suspend account'
                                : 'Reactivate account'
                          }
                        >
                          {u.status === 'Active' ? (
                            <UserX className="h-4 w-4 text-amber-600" />
                          ) : (
                            <UserCheck className="h-4 w-4 text-emerald-600" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={isSelf || u.role === 'super_admin'}
                          onClick={() => setDeleteTarget(u)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                          title={u.role === 'super_admin' ? 'The Super Admin account cannot be deleted' : 'Delete account'}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Create / Edit Staff Account Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-[1px]">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 bg-[#1E3A5F] text-white">
              <h3 className="text-sm font-semibold">
                {editingUser ? `Edit Account — ${editingUser.fullName}` : 'Create Admin Account'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-1 text-white/80 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Mrs. Sunita Verma"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Username *</label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value.replace(/\s+/g, '').toLowerCase())}
                    placeholder="e.g. sunita.adm"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email *</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="staff@christmissionschool.com"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Role</label>
                  <p className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-700">
                    {role === 'super_admin' ? 'Super Admin (full access)' : 'Admin (admissions)'}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">Roles are fixed and cannot be changed.</p>
                </div>
              </div>

              {role === 'admission_admin' && (
                <fieldset className="rounded-xl border border-slate-200 p-3">
                  <legend className="px-1 font-semibold text-slate-700">What this person may do</legend>
                  {catalog.length === 0 ? (
                    <p className="text-slate-500">Permission list could not be loaded. The current access will be kept.</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {catalog.map((p) => (
                        <label key={p.key} className="flex items-start gap-2 text-slate-700">
                          <input
                            type="checkbox"
                            className="mt-0.5 h-4 w-4 rounded accent-[#1E3A5F]"
                            checked={permissions.includes(p.key)}
                            onChange={(e) =>
                              setPermissions((prev) =>
                                e.target.checked ? [...prev.filter((k) => k !== p.key), p.key] : prev.filter((k) => k !== p.key)
                              )
                            }
                          />
                          {p.label}
                        </label>
                      ))}
                    </div>
                  )}
                  <p className="mt-2 text-[11px] text-slate-500">Changing access signs this person out once so the new access applies.</p>
                </fieldset>
              )}

              {!editingUser && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold text-slate-700">Initial Password *</label>
                    <button
                      type="button"
                      onClick={() => setPassword(generateTempPassword())}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E3A5F] hover:underline"
                    >
                      <RefreshCw className="h-3 w-3" /> Generate Password
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 pr-9 font-mono focus:border-[#1E3A5F] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((s) => !s)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      aria-label={showPass ? 'Hide password' : 'Show password'}
                      title={showPass ? 'Hide password' : 'Show password'}
                    >
                      {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              )}

              <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={editingUser?.role === 'super_admin'}
                  checked={status === 'Active'}
                  onChange={(e) => setStatus(e.target.checked ? 'Active' : 'Suspended')}
                  className="h-4 w-4 rounded accent-emerald-600"
                />
                Account Active (allow portal sign-in)
              </label>

              {editingUser?.role === 'super_admin' && (
                <p className="flex items-center gap-1.5 text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  The Super Admin account always stays active with full access.
                </p>
              )}

              {formError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-medium text-rose-700">
                  {formError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-[#1E3A5F] px-5 py-2 font-semibold text-white hover:bg-[#142845] disabled:opacity-50"
                >
                  {submitting ? 'Saving…' : editingUser ? 'Save Changes' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-slate-900/55">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 bg-[#1E3A5F] text-white">
              <h3 className="text-sm font-semibold">Reset Password — {resetTarget.fullName}</h3>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="rounded-lg p-1 text-white/80 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmResetPassword} className="p-5 space-y-4 text-xs">
              <p className="text-slate-600">
                Set a new password for <strong className="text-slate-900">@{resetTarget.username}</strong> ({resetTarget.email}).
              </p>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700">New Password *</label>
                  <button
                    type="button"
                    onClick={() => setResetPass(generateTempPassword())}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E3A5F] hover:underline"
                  >
                    <RefreshCw className="h-3 w-3" /> Regenerate
                  </button>
                </div>
                <input
                  type="text"
                  required
                  minLength={8}
                  value={resetPass}
                  onChange={(e) => setResetPass(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono font-semibold focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetting}
                  className="rounded-xl bg-[#1E3A5F] px-4 py-2 font-semibold text-white hover:bg-[#142845]"
                >
                  {resetting ? 'Updating…' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Profile Picture Modal */}
      {photoTarget && (
        <div
          className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label={`Profile picture — ${photoTarget.fullName}`}
          data-testid="photo-modal"
        >
          <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 bg-[#1E3A5F] text-white">
              <h3 className="text-sm font-semibold">Profile Picture — {photoTarget.fullName}</h3>
              <button
                type="button"
                onClick={() => setPhotoTarget(null)}
                className="rounded-lg p-1 hover:bg-white/10"
                aria-label="Close"
                data-testid="photo-modal-close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5">
              <AvatarUploader
                user={photoTarget}
                size={104}
                onUpdated={(updated) => {
                  setUsers((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
                  setPhotoTarget(updated);
                }}
              />
              <p className="mt-3 text-[11px] text-slate-500">
                Only the Super Admin can change profile pictures. The picture shows in the admin header, sidebar and this list.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Delete Account Confirmation */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete Staff Account "${deleteTarget?.fullName}"?`}
        description="This permanently revokes portal access for this staff member. Past audit log entries authored by this user will remain preserved for institutional traceability."
        confirmLabel="Delete Account"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
