import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useEscapeKey } from '../../lib/useEscapeKey';
import {
  FileText,
  GraduationCap,
  Image as ImageIcon,
  Layers,
  Search,
  Share2,
  X,
} from 'lucide-react';
import { admissionsApi, careersApi, mediaApi, newsApi } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import type { Admission, CareerApplication, MediaAsset, NewsPost, PermissionKey } from '../../types';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

const MODULE_LINKS: Array<{
  label: string;
  sub: string;
  to: string;
  icon: string;
  superOnly: boolean;
  permission?: PermissionKey;
}> = [
  { label: 'Dashboard Overview', sub: 'Quick stats and recent school activity', to: '/', icon: 'overview', superOnly: true },
  { label: 'Admission Monitoring', sub: 'Pipeline, KPIs, interviews & CSV export', to: '/admissions', icon: 'admissions', superOnly: false, permission: 'admissions.view' },
  { label: 'Confirmed Enrollments', sub: 'Protected directory of confirmed & approved students with printable profiles', to: '/confirmed-students', icon: 'admissions', superOnly: false, permission: 'admissions.view' },
  { label: 'Admission Form Editor & Sessions', sub: 'Academic year, grades, drag-and-drop fields & fees', to: '/admissions/form-editor', icon: 'admissions', superOnly: true },
  { label: 'Job Applications', sub: 'Teacher & staff applicants, smart fit scores, export', to: '/careers', icon: 'admissions', superOnly: true },
  { label: 'Payments & Donations', sub: 'Fees, donations, offline receipts & export', to: '/payments', icon: 'overview', superOnly: true },
  { label: 'Web Control (Page Builder)', sub: 'Canva-style visual drag-and-drop editor', to: '/web-control', icon: 'web', superOnly: true },
  { label: 'Media Manager', sub: 'School photos, videos & embeds', to: '/media', icon: 'media', superOnly: true },
  { label: 'News & Events', sub: 'Circulars, events & the public News page', to: '/news', icon: 'news', superOnly: false, permission: 'content.edit' },
  { label: 'Life at CMS', sub: 'Pictures, activities & events for the Life at CMS page', to: '/life-at-cms', icon: 'media', superOnly: false, permission: 'content.edit' },
  { label: 'Social Media & Integrations', sub: 'Instagram, WhatsApp widget, Facebook & more', to: '/social-links', icon: 'social', superOnly: true },
  { label: 'Staff & Admin Accounts', sub: 'Manage Super Admin & Admin roles', to: '/users', icon: 'overview', superOnly: true },
  { label: 'Activity Log', sub: 'Who changed what and when, with export', to: '/audit-log', icon: 'overview', superOnly: true },
  { label: 'Payment Gateway', sub: 'Set up online fee payments without code', to: '/payment-gateway', icon: 'overview', superOnly: true },
  { label: 'Site Settings', sub: 'Maintenance mode, admissions open/closed, contact details', to: '/settings', icon: 'overview', superOnly: true },
  { label: 'My Profile & Password', sub: 'Update your profile photo and change password', to: '/profile', icon: 'overview', superOnly: false },
];

export function GlobalSearchModal({ open, onClose }: GlobalSearchModalProps) {
  const { isSuperAdmin, can } = useAuth();
  const navigate = useNavigate();
  useEscapeKey(open, onClose);
  const [query, setQuery] = useState('');
  const [admissions, setAdmissions] = useState<Admission[]>([]);
  const [news, setNews] = useState<NewsPost[]>([]);
  const [media, setMedia] = useState<MediaAsset[]>([]);
  const [careers, setCareers] = useState<CareerApplication[]>([]);

  const canViewAdmissions = isSuperAdmin || can('admissions.view');
  const canEditContent = isSuperAdmin || can('content.edit');

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setQuery('');
    if (canViewAdmissions) {
      admissionsApi.list().then((d) => { if (!cancelled) setAdmissions(d); }).catch(() => {});
    } else {
      setAdmissions([]);
    }
    if (canEditContent) {
      newsApi.list().then((d) => { if (!cancelled) setNews(d); }).catch(() => {});
    } else {
      setNews([]);
    }
    if (isSuperAdmin) {
      careersApi.list().then((d) => { if (!cancelled) setCareers(d); }).catch(() => {});
      mediaApi.list().then((d) => { if (!cancelled) setMedia(d); }).catch(() => {});
    } else {
      setMedia([]);
      setCareers([]);
    }
    return () => {
      cancelled = true;
    };
  }, [open, isSuperAdmin, canViewAdmissions, canEditContent]);

  const q = query.trim().toLowerCase();

  const matchedModules = useMemo(
    () =>
      MODULE_LINKS.filter(
        (m) =>
          (isSuperAdmin || (!m.superOnly && (!m.permission || can(m.permission)))) &&
          (!q || m.label.toLowerCase().includes(q) || m.sub.toLowerCase().includes(q))
      ),
    [q, isSuperAdmin, can]
  );

  const matchedAdmissions = useMemo(() => {
    if (!q) return admissions.slice(0, 3);
    return admissions
      .filter((a) =>
        `${a.id} ${a.student.fullName} ${a.parent.fatherName} ${a.parent.phone} ${a.student.classApplying}`
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 4);
  }, [admissions, q]);

  const matchedCareers = useMemo(() => {
    if (!q) return [];
    return careers
      .filter((c) =>
        `${c.id} ${c.personal.name} ${c.personal.mobile} ${c.personal.email} ${c.position.role} ${c.position.subject}`
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 4);
  }, [careers, q]);

  const matchedNews = useMemo(() => {
    if (!q) return news.slice(0, 2);
    return news
      .filter((n) => `${n.title} ${n.category} ${n.excerpt}`.toLowerCase().includes(q))
      .slice(0, 3);
  }, [news, q]);

  const matchedMedia = useMemo(() => {
    if (!q) return [];
    return media
      .filter((m) => `${m.title} ${m.category} ${m.altText}`.toLowerCase().includes(q))
      .slice(0, 3);
  }, [media, q]);

  function go(to: string) {
    onClose();
    navigate(to);
  }

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[95] flex items-start justify-center pt-16 px-4"
          role="dialog"
          aria-modal="true"
          aria-label="Search the admin console"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className="relative z-10 w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
          >
            <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3.5">
              <Search className="h-5 w-5 text-slate-400 shrink-0" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search students, application IDs, news posts, media, or admin modules…"
                className="w-full text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Close search"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[65vh] overflow-y-auto p-3 space-y-4">
              {matchedModules.length > 0 && (
                <div>
                  <p className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Modules
                  </p>
                  <div className="space-y-1">
                    {matchedModules.map((m) => (
                      <button
                        key={m.to}
                        type="button"
                        onClick={() => go(m.to)}
                        className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-slate-50 transition"
                      >
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1E3A5F]/10 text-[#1E3A5F]">
                          {m.icon === 'admissions' && <GraduationCap className="h-4 w-4" />}
                          {m.icon === 'web' && <Layers className="h-4 w-4" />}
                          {m.icon === 'media' && <ImageIcon className="h-4 w-4" />}
                          {m.icon === 'news' && <FileText className="h-4 w-4" />}
                          {m.icon === 'social' && <Share2 className="h-4 w-4" />}
                          {m.icon === 'overview' && <Search className="h-4 w-4" />}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900">{m.label}</p>
                          <p className="text-xs text-slate-500 truncate">{m.sub}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchedAdmissions.length > 0 && (
                <div>
                  <p className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Admission Applications
                  </p>
                  <div className="space-y-1">
                    {matchedAdmissions.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => go(`/admissions/${encodeURIComponent(a.id)}`)}
                        className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left hover:bg-slate-50 transition"
                      >
                        <div>
                          <p className="text-sm font-medium text-slate-900">{a.student.fullName}</p>
                          <p className="text-xs text-slate-500">
                            {a.id} · {a.student.classApplying} · {a.parent.fatherName}
                          </p>
                        </div>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                          {a.status}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchedCareers.length > 0 && (
                <div>
                  <p className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Job Applications
                  </p>
                  <div className="space-y-1">
                    {matchedCareers.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => go(`/careers?q=${encodeURIComponent(c.id)}`)}
                        className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left hover:bg-slate-50 transition"
                      >
                        <div>
                          <p className="text-sm font-medium text-slate-900">{c.personal.name}</p>
                          <p className="text-xs text-slate-500">
                            {c.id} · {c.position.role} {c.position.subject ? `· ${c.position.subject}` : ''}
                          </p>
                        </div>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                          {c.status}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchedNews.length > 0 && (
                <div>
                  <p className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    News & Announcements
                  </p>
                  <div className="space-y-1">
                    {matchedNews.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => go('/news')}
                        className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left hover:bg-slate-50 transition"
                      >
                        <p className="text-sm font-medium text-slate-900 truncate">{n.title}</p>
                        <span className="text-xs text-slate-500 shrink-0">{n.category}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchedMedia.length > 0 && (
                <div>
                  <p className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Media Library
                  </p>
                  <div className="space-y-1">
                    {matchedMedia.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => go('/media')}
                        className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-slate-50 transition"
                      >
                        <img
                          src={m.thumbnailUrl}
                          alt=""
                          className="h-8 w-10 rounded-md object-cover border border-slate-200"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">{m.title}</p>
                          <p className="text-xs text-slate-500">
                            {m.category} · {m.type.toUpperCase()}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
