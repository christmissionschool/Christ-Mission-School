import React, { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BellRing,
  Briefcase,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  ExternalLink,
  FileSliders,
  GraduationCap,
  IndianRupee,
  UserCheck,
  UserCircle2,
  UserPlus,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Newspaper,
  Paintbrush,
  Phone,
  ScrollText,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { admissionsApi } from '../../services/api';
import type { AdminRole, Admission, PermissionKey } from '../../types';
import { isCallbackDue, isCallbackOverdue } from '../admissions/SmartDeskPanel';
import { UserAvatar } from '../ui/UserAvatar';
import { GlobalSearchModal } from './GlobalSearchModal';

interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: AdminRole[];
  permission?: PermissionKey;
  end?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard Overview', shortLabel: 'Overview', icon: LayoutDashboard, roles: ['super_admin'], end: true },
  { to: '/admissions', label: 'Admission Monitoring', shortLabel: 'Admissions', icon: GraduationCap, roles: ['super_admin', 'admission_admin'], permission: 'admissions.view', end: true },
  { to: '/confirmed-students', label: 'Confirmed Enrollments', shortLabel: 'Confirmed', icon: UserCheck, roles: ['super_admin', 'admission_admin'], permission: 'admissions.view' },
  { to: '/admissions/entry', label: 'Admission Entry', shortLabel: 'New Entry', icon: UserPlus, roles: ['super_admin', 'admission_admin'], permission: 'admissions.edit' },
  { to: '/admissions/form-editor', label: 'Admission Form Editor', shortLabel: 'Form Editor', icon: FileSliders, roles: ['super_admin'] },
  { to: '/careers', label: 'Job Applications', shortLabel: 'Careers', icon: Briefcase, roles: ['super_admin'] },
  { to: '/payments', label: 'Payments & Donations', shortLabel: 'Payments', icon: IndianRupee, roles: ['super_admin'] },
  { to: '/payment-gateway', label: 'Payment Gateways', shortLabel: 'Gateways', icon: CreditCard, roles: ['super_admin'] },
  { to: '/web-control', label: 'Visual Page Editor', shortLabel: 'Page Editor', icon: Paintbrush, roles: ['super_admin'] },
  { to: '/website-messages', label: 'Website Messages', shortLabel: 'Messages', icon: MessageSquare, roles: ['super_admin', 'admission_admin'] },
  { to: '/media', label: 'Media Manager', shortLabel: 'Media', icon: ImageIcon, roles: ['super_admin'] },
  { to: '/news', label: 'News & Announcements', shortLabel: 'News', icon: Newspaper, roles: ['super_admin', 'admission_admin'], permission: 'content.edit' },
  { to: '/life-at-cms', label: 'Life at CMS', shortLabel: 'Life at CMS', icon: Camera, roles: ['super_admin', 'admission_admin'], permission: 'content.edit' },
  { to: '/social-links', label: 'Social Media & Integrations', shortLabel: 'Social Links', icon: Share2, roles: ['super_admin'] },
  { to: '/users', label: 'Staff & Admin Accounts', shortLabel: 'Staff Roles', icon: Users, roles: ['super_admin'] },
  { to: '/audit-log', label: 'Audit Logs', shortLabel: 'Audit Log', icon: ScrollText, roles: ['super_admin'] },
  { to: '/settings', label: 'Site Settings', shortLabel: 'Settings', icon: Settings, roles: ['super_admin'] },
];

const ROUTE_TITLES: Record<string, { title: string; crumb: string }> = {
  '/': { title: 'Dashboard Overview', crumb: 'Overview' },
  '/admissions': { title: 'Admission Monitoring', crumb: 'Admissions' },
  '/confirmed-students': { title: 'Confirmed Enrollments', crumb: 'Confirmed Enrollments' },
  '/admissions/entry': { title: 'Admission Entry', crumb: 'Admissions / Admission Entry' },
  '/admissions/form-editor': { title: 'Admission Form Editor & Session Settings', crumb: 'Admissions / Form Editor' },
  '/careers': { title: 'Job Applications & Careers', crumb: 'Careers' },
  '/payments': { title: 'Payments & Donations Ledger', crumb: 'Payments' },
  '/payment-gateway': { title: 'Payment Gateway Integrations', crumb: 'Payment Gateways' },
  '/web-control': { title: 'Visual Page Editor', crumb: 'Visual Page Editor' },
  '/website-messages': { title: 'Website Messages', crumb: 'Website Messages' },
  '/media': { title: 'Media Manager', crumb: 'Media Library' },
  '/news': { title: 'News & Announcements', crumb: 'News & Events' },
  '/life-at-cms': { title: 'Life at CMS Gallery', crumb: 'Life at CMS' },
  '/social-links': { title: 'Social Media & Integrations', crumb: 'Social & Channels' },
  '/users': { title: 'Staff & Admin Account Management', crumb: 'Staff Accounts' },
  '/audit-log': { title: 'Security & Activity Audit Log', crumb: 'Audit Logs' },
  '/settings': { title: 'Site Settings & Maintenance', crumb: 'Site Settings' },
  '/profile': { title: 'My Profile & Password', crumb: 'My Profile' },
};

interface AdminSidebarProps {
  mobile?: boolean;
  collapsed: boolean;
  isSuperAdmin: boolean;
  roleLabel: string;
  visibleNavItems: NavItem[];
  isAdmissionsReportRoute: boolean;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
}

function AdminSidebar({
  mobile = false,
  collapsed,
  isSuperAdmin,
  roleLabel,
  visibleNavItems,
  isAdmissionsReportRoute,
  onToggleCollapse,
  onCloseMobile,
}: AdminSidebarProps) {
  return (
    <div className="flex h-full flex-col bg-[#1E3A5F] text-white select-none">
      {/* Brand header */}
      <div className="flex h-16 items-center justify-between px-4 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white p-1 shadow-sm ring-2 ring-[#D4AF37]/40">
            <img
              src="/assets/cms-logo.png"
              alt="Christ Mission School crest"
              className="h-full w-full object-contain"
            />
          </div>
          {(!collapsed || mobile) && (
            <div className="min-w-0">
              <p className="font-display text-base font-bold leading-tight tracking-wide text-white truncate">
                CHRIST MISSION
              </p>
              <p className="text-[11px] font-medium text-[#D4AF37] tracking-wider uppercase truncate">
                Admin Console
              </p>
            </div>
          )}
        </div>
        {mobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden lg:flex h-7 w-7 items-center justify-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white transition"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Admin navigation">
        {(!collapsed || mobile) && (
          <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-widest text-white/45">
            {isSuperAdmin ? 'Management Modules' : 'Admissions Workspace'}
          </p>
        )}
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          const forceActive = item.to === '/admissions' && isAdmissionsReportRoute;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              title={collapsed && !mobile ? item.label : undefined}
              className={({ isActive }) => {
                const active = isActive || forceActive;
                return `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                  active
                    ? 'bg-white/14 text-white shadow-xs'
                    : 'text-white/75 hover:bg-white/8 hover:text-white'
                }`;
              }}
            >
              {({ isActive }) => {
                const active = isActive || forceActive;
                return (
                  <>
                    {active && (
                      <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#D4AF37]" />
                    )}
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-[#D4AF37]' : 'text-white/70 group-hover:text-white'
                      }`}
                    />
                    {(!collapsed || mobile) && <span className="truncate">{item.label}</span>}
                  </>
                );
              }}
            </NavLink>
          );
        })}
      </nav>

      {/* Footer campus & role badge */}
      <div className="border-t border-white/10 p-3 shrink-0">
        {!collapsed || mobile ? (
          <div className="rounded-xl bg-white/8 p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#D4AF37]">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>{isSuperAdmin ? 'Super Admin Access' : 'Admissions Officer'}</span>
            </div>
            <p className="mt-1 text-[11px] text-white/65 leading-relaxed">
              {isSuperAdmin
                ? 'Full Institutional Control · Purnea CMS'
                : 'Scoped to Admissions & Enquiries Only'}
            </p>
          </div>
        ) : (
          <div className="flex justify-center py-1" title={roleLabel}>
            <ShieldCheck className="h-5 w-5 text-[#D4AF37]" />
          </div>
        )}
      </div>
    </div>
  );
}

export function AdminLayout() {
  const { user, isSuperAdmin, can, logout } = useAuth();
  const { notify } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (!user?.role || !item.roles.includes(user.role)) return false;
    if (item.permission && !can(item.permission)) return false;
    return true;
  });
  const roleLabel = isSuperAdmin ? 'Super Admin' : 'Admin';

  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [dueCount, setDueCount] = useState(0);
  const [dueFollowUps, setDueFollowUps] = useState<Admission[]>([]);
  const profileRef = useRef<HTMLDivElement | null>(null);
  const alertsRef = useRef<HTMLDivElement | null>(null);

  const isAdmissionsReportRoute =
    location.pathname.startsWith('/admissions/') &&
    location.pathname !== '/admissions/entry' &&
    location.pathname !== '/admissions/form-editor';

  const meta = location.pathname.startsWith('/payment-gateway/')
    ? { title: 'Configure Payment Gateway', crumb: 'Payment Gateways / Configure Gateway' }
    : location.pathname.startsWith('/confirmed-students/')
      ? { title: 'Student Admission Profile', crumb: 'Confirmed Enrollments / Full Profile' }
      : isAdmissionsReportRoute
        ? { title: 'Student Admission Report', crumb: 'Admissions / Student Report' }
        : ROUTE_TITLES[location.pathname] || ROUTE_TITLES['/'];

  // Lightweight badge count fetch (never downloads the entire admissions dataset on every route click)
  const refreshDueCount = useCallback(() => {
    if (!can('admissions.view')) return;
    admissionsApi.dueCount().then(setDueCount).catch(() => {});
  }, [can]);

  const loadDueFollowUpList = useCallback(() => {
    if (!can('admissions.view')) return;
    admissionsApi
      .list()
      .then((list) => {
        const due = list
          .filter(isCallbackDue)
          .sort((a, b) => (a.followUpAt || '').localeCompare(b.followUpAt || ''));
        setDueFollowUps(due);
        setDueCount(due.length);
      })
      .catch(() => {});
  }, [can]);

  useEffect(() => {
    refreshDueCount();
    const handler = () => {
      refreshDueCount();
      if (alertsOpen) loadDueFollowUpList();
    };
    window.addEventListener('cms:admissions-updated', handler);
    return () => window.removeEventListener('cms:admissions-updated', handler);
  }, [refreshDueCount, alertsOpen, loadDueFollowUpList]);

  // Keyboard shortcut Ctrl+K / Cmd+K for global search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Close profile & follow-up alerts dropdowns on outside click
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
      if (alertsRef.current && !alertsRef.current.contains(e.target as Node)) {
        setAlertsOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  // Close mobile sidebar on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  async function handleLogout() {
    await logout();
    notify('Signed out', 'Your admin session has been closed.', 'info');
    navigate('/login');
  }

  const isFullBleed = location.pathname === '/web-control';

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#F8FAFC]">
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        <AdminSidebar
          collapsed={collapsed}
          isSuperAdmin={isSuperAdmin}
          roleLabel={roleLabel}
          visibleNavItems={visibleNavItems}
          isAdmissionsReportRoute={isAdmissionsReportRoute}
          onToggleCollapse={() => setCollapsed((c) => !c)}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />
      </aside>

      {/* Mobile / Tablet drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-68 max-w-[82vw] h-full shadow-2xl">
            <AdminSidebar
              mobile
              collapsed={collapsed}
              isSuperAdmin={isSuperAdmin}
              roleLabel={roleLabel}
              visibleNavItems={visibleNavItems}
              isAdmissionsReportRoute={isAdmissionsReportRoute}
              onToggleCollapse={() => setCollapsed((c) => !c)}
              onCloseMobile={() => setMobileMenuOpen(false)}
            />
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 lg:px-6 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open sidebar menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="min-w-0">
              <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500">
                <span>Admin</span>
                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                <span className="font-medium text-[#1E3A5F] truncate">{meta.crumb}</span>
              </nav>
              <h1 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
                {meta.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Global Search Trigger */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500 hover:border-slate-300 hover:bg-white transition w-10 sm:w-56 md:w-64 justify-center sm:justify-between"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span className="hidden sm:inline truncate">Search admissions, news, media…</span>
              </span>
              <kbd className="hidden md:inline-flex items-center rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
                Ctrl K
              </kbd>
            </button>

            {/* Live Follow-Up Reminders Notification Bell */}
            <div className="relative" ref={alertsRef}>
              <button
                type="button"
                onClick={() => {
                  const next = !alertsOpen;
                  setAlertsOpen(next);
                  if (next) loadDueFollowUpList();
                }}
                className={`relative flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                  dueCount > 0
                    ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
                title={
                  dueCount > 0
                    ? `${dueCount} parent follow-up callback${dueCount === 1 ? '' : 's'} due today or overdue`
                    : 'No follow-up callbacks due right now'
                }
                aria-label="Follow-up reminders"
                aria-expanded={alertsOpen}
              >
                <BellRing className="h-4 w-4" />
                {dueCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white shadow-xs">
                    {dueCount}
                  </span>
                )}
              </button>

              {alertsOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-2xl border border-slate-200 bg-white shadow-2xl z-40 overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 bg-[#1E3A5F] text-white">
                    <div>
                      <p className="text-xs font-bold">Follow-Up Callbacks Due</p>
                      <p className="text-[10.5px] text-white/75">
                        Today&apos;s reminders &amp; overdue parent callbacks
                      </p>
                    </div>
                    <span className="rounded-full bg-[#D4AF37]/25 px-2 py-0.5 text-[11px] font-bold text-[#F6DF8F]">
                      {dueFollowUps.length}
                    </span>
                  </div>

                  {dueFollowUps.length === 0 ? (
                    <div className="p-5 text-center text-xs text-slate-500">
                      All caught up! No parent callbacks are due today or overdue.
                    </div>
                  ) : (
                    <ul className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                      {dueFollowUps.slice(0, 8).map((adm) => {
                        const overdue = isCallbackOverdue(adm);
                        return (
                          <li key={adm.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setAlertsOpen(false);
                                navigate(
                                  `/admissions?queue=CALLBACKS_DUE&open=${encodeURIComponent(adm.id)}`
                                );
                              }}
                              className="w-full px-4 py-3 text-left hover:bg-slate-50 transition flex items-start justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-900 truncate">
                                  {adm.student.fullName}{' '}
                                  <span className="font-normal text-slate-500">
                                    · {adm.student.classApplying}
                                  </span>
                                </p>
                                <p className="text-[11px] text-slate-600 flex items-center gap-1 mt-0.5">
                                  <Phone className="h-3 w-3 text-slate-400" />
                                  {adm.parent.phone || '—'}
                                </p>
                                {adm.followUpNote && (
                                  <p className="text-[10.5px] text-slate-500 mt-0.5 line-clamp-1">
                                    {adm.followUpNote}
                                  </p>
                                )}
                              </div>
                              <span
                                className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold border ${
                                  overdue
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}
                              >
                                {overdue ? 'Overdue' : 'Today'}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  <div className="border-t border-slate-100 bg-slate-50 px-4 py-2.5 flex justify-between items-center text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setAlertsOpen(false);
                        navigate('/admissions?queue=CALLBACKS_DUE');
                      }}
                      className="font-bold text-[#1E3A5F] hover:underline"
                    >
                      Open Follow-Up Queue →
                    </button>
                    <button
                      type="button"
                      onClick={() => setAlertsOpen(false)}
                      className="text-slate-500 hover:text-slate-800"
                    >
                      Close
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* View Live Website Button */}
            <a
              href="/index.html"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E3A5F]/20 bg-[#1E3A5F]/5 px-3 py-2 text-xs font-semibold text-[#1E3A5F] hover:bg-[#1E3A5F] hover:text-white transition whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">View Live Website</span>
            </a>

            {/* Admin Profile Dropdown */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white py-1.5 pl-2 pr-2.5 hover:bg-slate-50 transition"
                aria-expanded={profileOpen}
              >
                <UserAvatar
                  name={user?.fullName || user?.displayName || 'Administrator'}
                  avatarUrl={user?.avatarUrl}
                  size={30}
                />
                <div className="hidden md:block text-left leading-tight">
                  <p className="text-xs font-semibold text-slate-800">{user?.fullName || user?.displayName || 'Administrator'}</p>
                  <p className="text-[10px] font-semibold text-[#1E3A5F]">{roleLabel}</p>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400 hidden md:block" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl z-40">
                  <div className="px-3 py-2 border-b border-slate-100">
                    <p className="text-xs font-semibold text-slate-900">
                      {user?.fullName || user?.displayName || 'Administrator'}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">{user?.email || user?.username}</p>
                    <span
                      className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        isSuperAdmin
                          ? 'bg-[#1E3A5F] text-[#F6DF8F]'
                          : 'bg-teal-50 text-teal-800 border border-teal-200'
                      }`}
                    >
                      {roleLabel}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/profile');
                    }}
                    className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <UserCircle2 className="h-3.5 w-3.5 text-slate-400" />
                    My Profile &amp; Password
                  </button>
                  <a
                    href="/index.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                    Open Public Website
                  </a>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 transition"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main scrollable viewport */}
        <main
          id="admin-main-scroll"
          className={`flex-1 overflow-y-auto ${
            isFullBleed ? 'p-0 overflow-hidden flex flex-col' : 'p-4 sm:p-6'
          }`}
        >
          <Outlet />
        </main>
      </div>

      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
