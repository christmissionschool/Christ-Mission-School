import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Facebook,
  Globe,
  Instagram,
  Linkedin,
  Mail,
  MapPin,
  MessageCircle,
  Plus,
  Save,
  Send,
  Smartphone,
  Trash2,
  Twitter,
  Youtube,
} from 'lucide-react';
import { socialApi } from '../services/api';
import type {
  CustomLinkIcon,
  CustomSocialLink,
  SocialLinkConfig,
  SocialPlacement,
} from '../types';
import { useToast } from '../context/ToastContext';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { TableSkeleton } from '../components/ui/Skeletons';

function isValidHttpUrl(value: string): boolean {
  if (!value.trim()) return false;
  try {
    const u = new URL(value.trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function isValidPhone(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

function buildWhatsAppHref(phone: string, greeting: string): string {
  const digits = phone.replace(/\D/g, '');
  const text = greeting.trim() ? `?text=${encodeURIComponent(greeting.trim())}` : '';
  return `https://wa.me/${digits}${text}`;
}

const CUSTOM_ICON_OPTIONS: Array<{ value: CustomLinkIcon; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { value: 'smartphone', label: 'Android / Play Store', icon: Smartphone },
  { value: 'send', label: 'Telegram / Channel', icon: Send },
  { value: 'globe', label: 'Website / Portal', icon: Globe },
  { value: 'book-open', label: 'Student LMS', icon: BookOpen },
  { value: 'mail', label: 'Newsletter / Email', icon: Mail },
  { value: 'map-pin', label: 'Google Maps', icon: MapPin },
];

function renderCustomIcon(icon: CustomLinkIcon, className = 'h-4 w-4') {
  const found = CUSTOM_ICON_OPTIONS.find((i) => i.value === icon);
  const IconComp = found ? found.icon : Globe;
  return <IconComp className={className} />;
}

export function SocialLinksPage() {
  const { notify } = useToast();
  const [config, setConfig] = useState<SocialLinkConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Custom link form
  const [newLabel, setNewLabel] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newIcon, setNewIcon] = useState<CustomLinkIcon>('send');
  const [customErr, setCustomErr] = useState('');
  const [deleteCustomTarget, setDeleteCustomTarget] = useState<CustomSocialLink | null>(null);

  useEffect(() => {
    socialApi
      .get()
      .then((c) => setConfig(c))
      .finally(() => setLoading(false));
  }, []);

  const validationErrors = useMemo(() => {
    if (!config) return {} as Record<string, string>;
    const errs: Record<string, string> = {};
    const p = config.platforms;

    if (p.instagram.enabled && !isValidHttpUrl(p.instagram.url)) {
      errs.instagram = 'Enter a valid https:// Instagram profile URL.';
    }
    if (p.whatsapp.enabled && !isValidPhone(p.whatsapp.phone)) {
      errs.whatsapp = 'Enter a valid WhatsApp phone number including country code (e.g. +918789382907).';
    }
    if (p.facebook.enabled && !isValidHttpUrl(p.facebook.url)) {
      errs.facebook = 'Enter a valid https:// Facebook page URL.';
    }
    if (p.youtube.enabled && !isValidHttpUrl(p.youtube.url)) {
      errs.youtube = 'Enter a valid https:// YouTube channel URL.';
    }
    if (p.twitter.enabled && !isValidHttpUrl(p.twitter.url)) {
      errs.twitter = 'Enter a valid https:// X (Twitter) profile URL.';
    }
    if (p.linkedin.enabled && !isValidHttpUrl(p.linkedin.url)) {
      errs.linkedin = 'Enter a valid https:// LinkedIn school URL.';
    }
    return errs;
  }, [config]);

  const hasErrors = Object.keys(validationErrors).length > 0;

  if (loading || !config) {
    return (
      <div className="max-w-7xl mx-auto">
        <TableSkeleton rows={6} />
      </div>
    );
  }

  const p = config.platforms;

  function updatePlatform<K extends keyof SocialLinkConfig['platforms']>(
    key: K,
    patch: Partial<SocialLinkConfig['platforms'][K]>
  ) {
    setConfig((prev) =>
      prev
        ? {
            ...prev,
            platforms: {
              ...prev.platforms,
              [key]: { ...prev.platforms[key], ...patch },
            },
          }
        : prev
    );
  }

  function updatePlacement<K extends keyof SocialLinkConfig['platforms']>(
    key: K,
    place: keyof SocialPlacement,
    checked: boolean
  ) {
    setConfig((prev) =>
      prev
        ? {
            ...prev,
            platforms: {
              ...prev.platforms,
              [key]: {
                ...prev.platforms[key],
                placements: { ...prev.platforms[key].placements, [place]: checked },
              },
            },
          }
        : prev
    );
  }

  function handleAddCustomLink(e: React.FormEvent) {
    e.preventDefault();
    setCustomErr('');
    if (!newLabel.trim()) {
      setCustomErr('Please enter a display label (e.g. Telegram Channel or School App).');
      return;
    }
    if (!isValidHttpUrl(newUrl)) {
      setCustomErr('Please enter a valid URL starting with https:// or http://');
      return;
    }
    const created: CustomSocialLink = {
      id: `custom-${Date.now()}`,
      label: newLabel.trim(),
      url: newUrl.trim(),
      icon: newIcon,
      enabled: true,
      placements: { header: false, footer: true, contact: true },
    };
    setConfig((prev) => (prev ? { ...prev, customLinks: [...prev.customLinks, created] } : prev));
    setNewLabel('');
    setNewUrl('');
    notify('Custom link added', `Added "${created.label}". Click Save & Update Website to publish.`, 'info');
  }

  function confirmDeleteCustomLink() {
    if (!deleteCustomTarget) return;
    setConfig((prev) =>
      prev
        ? { ...prev, customLinks: prev.customLinks.filter((c) => c.id !== deleteCustomTarget.id) }
        : prev
    );
    notify('Link removed', `Removed "${deleteCustomTarget.label}".`, 'info');
    setDeleteCustomTarget(null);
  }

  async function handleSaveAll() {
    if (!config) return;
    if (hasErrors) {
      notify('Validation error', 'Please fix the highlighted URL or phone errors before saving.', 'error');
      return;
    }
    setSaving(true);
    try {
      const saved = await socialApi.save(config);
      setConfig(saved);
      notify(
        'Website Social Channels Updated!',
        'Footer icons, placements, and the floating WhatsApp widget are now live on the website.',
        'success'
      );
    } finally {
      setSaving(false);
    }
  }

  // Active links grouped for the Live Preview Widget
  const previewFooterIcons: Array<{ key: string; label: string; href: string; icon: React.ReactNode }> = [];
  if (p.instagram.enabled && p.instagram.placements.footer) {
    previewFooterIcons.push({ key: 'ig', label: 'Instagram', href: p.instagram.url, icon: <Instagram className="h-4 w-4" /> });
  }
  if (p.facebook.enabled && p.facebook.placements.footer) {
    previewFooterIcons.push({ key: 'fb', label: 'Facebook', href: p.facebook.url, icon: <Facebook className="h-4 w-4" /> });
  }
  if (p.youtube.enabled && p.youtube.placements.footer) {
    previewFooterIcons.push({ key: 'yt', label: 'YouTube', href: p.youtube.url, icon: <Youtube className="h-4 w-4" /> });
  }
  if (p.whatsapp.enabled && p.whatsapp.placements.footer) {
    previewFooterIcons.push({
      key: 'wa',
      label: 'WhatsApp',
      href: buildWhatsAppHref(p.whatsapp.phone, p.whatsapp.greeting),
      icon: <MessageCircle className="h-4 w-4" />,
    });
  }
  if (p.twitter.enabled && p.twitter.placements.footer) {
    previewFooterIcons.push({ key: 'tw', label: 'X', href: p.twitter.url, icon: <Twitter className="h-4 w-4" /> });
  }
  if (p.linkedin.enabled && p.linkedin.placements.footer) {
    previewFooterIcons.push({ key: 'li', label: 'LinkedIn', href: p.linkedin.url, icon: <Linkedin className="h-4 w-4" /> });
  }
  config.customLinks
    .filter((c) => c.enabled && c.placements.footer)
    .forEach((c) => {
      previewFooterIcons.push({
        key: c.id,
        label: c.label,
        href: c.url,
        icon: renderCustomIcon(c.icon, 'h-4 w-4'),
      });
    });

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#1E3A5F]">
            Social Media &amp; Website Integrations
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Connect official Christ Mission School channels, control placement across header/footer/contact, and configure the floating WhatsApp chat widget.
          </p>
        </div>
        <button
          type="button"
          disabled={saving || hasErrors}
          onClick={handleSaveAll}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1E3A5F] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#142845] shadow-md disabled:opacity-50 transition"
        >
          <Save className="h-4 w-4 text-[#D4AF37]" />
          {saving ? 'Updating Website…' : 'Save & Update Website'}
        </button>
      </div>

      {/* Main Grid: Cards Left (8 cols) + Live Website Preview Right (4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-5">
          {/* 1. WHATSAPP CONNECTION CARD */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <MessageCircle className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">WhatsApp Admissions Chat</h3>
                  <p className="text-xs text-slate-500">Direct parent inquiry button &amp; floating website widget</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <a
                  href={buildWhatsAppHref(p.whatsapp.phone, p.whatsapp.greeting)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Test Link <ExternalLink className="h-3 w-3" />
                </a>
                <ToggleSwitch
                  checked={p.whatsapp.enabled}
                  onChange={(v) => updatePlatform('whatsapp', { enabled: v })}
                  label="Toggle WhatsApp"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  WhatsApp Number (with country code)
                </label>
                <input
                  type="tel"
                  value={p.whatsapp.phone}
                  onChange={(e) => updatePlatform('whatsapp', { phone: e.target.value })}
                  placeholder="+918789382907"
                  className={`w-full rounded-xl border px-3 py-2 text-xs focus:outline-none ${
                    validationErrors.whatsapp
                      ? 'border-rose-400 bg-rose-50/40'
                      : 'border-slate-200 focus:border-[#1E3A5F]'
                  }`}
                />
                {validationErrors.whatsapp && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-600">
                    <AlertCircle className="h-3 w-3" /> {validationErrors.whatsapp}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Floating Widget Corner Position
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ['bottom-left', 'Bottom-Left'],
                      ['bottom-right', 'Bottom-Right'],
                    ] as const
                  ).map(([pos, label]) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => updatePlatform('whatsapp', { floatingPosition: pos })}
                      className={`rounded-xl border py-2 text-xs font-semibold transition ${
                        p.whatsapp.floatingPosition === pos
                          ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Pre-filled Greeting Message
              </label>
              <input
                type="text"
                value={p.whatsapp.greeting}
                onChange={(e) => updatePlatform('whatsapp', { greeting: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={p.whatsapp.floatingEnabled}
                  onChange={(e) => updatePlatform('whatsapp', { floatingEnabled: e.target.checked })}
                  className="h-4 w-4 rounded accent-emerald-600"
                />
                Enable Floating WhatsApp Chat Button on Live Website
              </label>
              <PlacementRow
                placements={p.whatsapp.placements}
                onChange={(place, checked) => updatePlacement('whatsapp', place, checked)}
              />
            </div>
          </section>

          {/* 2. INSTAGRAM CONNECTION CARD */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-pink-50 text-pink-600">
                  <Instagram className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Instagram</h3>
                  <p className="text-xs text-slate-500">Campus reels, photos &amp; live feed embed</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <a
                  href={isValidHttpUrl(p.instagram.url) ? p.instagram.url : '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Test Link <ExternalLink className="h-3 w-3" />
                </a>
                <ToggleSwitch
                  checked={p.instagram.enabled}
                  onChange={(v) => updatePlatform('instagram', { enabled: v })}
                  label="Toggle Instagram"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Profile URL</label>
                <input
                  type="url"
                  value={p.instagram.url}
                  onChange={(e) => updatePlatform('instagram', { url: e.target.value })}
                  placeholder="https://www.instagram.com/christmissionschool"
                  className={`w-full rounded-xl border px-3 py-2 text-xs focus:outline-none ${
                    validationErrors.instagram
                      ? 'border-rose-400 bg-rose-50/40'
                      : 'border-slate-200 focus:border-[#1E3A5F]'
                  }`}
                />
                {validationErrors.instagram && (
                  <p className="mt-1 text-[11px] text-rose-600">{validationErrors.instagram}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Username</label>
                <input
                  type="text"
                  value={p.instagram.username}
                  onChange={(e) => updatePlatform('instagram', { username: e.target.value })}
                  placeholder="@christmissionschool"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={p.instagram.embedEnabled}
                  onChange={(e) => updatePlatform('instagram', { embedEnabled: e.target.checked })}
                  className="h-4 w-4 rounded accent-[#1E3A5F]"
                />
                Enable optional Instagram Live Feed embed widget
              </label>
              {p.instagram.embedEnabled && (
                <textarea
                  rows={2}
                  value={p.instagram.embedCode}
                  onChange={(e) => updatePlatform('instagram', { embedCode: e.target.value })}
                  placeholder="Paste Instagram embed snippet or Elfsight/Behold widget code…"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-[11px] focus:border-[#1E3A5F] focus:outline-none"
                />
              )}
            </div>

            <div className="pt-2 border-t border-slate-100">
              <PlacementRow
                placements={p.instagram.placements}
                onChange={(place, checked) => updatePlacement('instagram', place, checked)}
              />
            </div>
          </section>

          {/* 3. FACEBOOK CONNECTION CARD */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <Facebook className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Facebook</h3>
                  <p className="text-xs text-slate-500">Official school page &amp; optional Page Plugin embed</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <a
                  href={isValidHttpUrl(p.facebook.url) ? p.facebook.url : '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Test Link <ExternalLink className="h-3 w-3" />
                </a>
                <ToggleSwitch
                  checked={p.facebook.enabled}
                  onChange={(v) => updatePlatform('facebook', { enabled: v })}
                  label="Toggle Facebook"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Page URL</label>
                <input
                  type="url"
                  value={p.facebook.url}
                  onChange={(e) => updatePlatform('facebook', { url: e.target.value })}
                  className={`w-full rounded-xl border px-3 py-2 text-xs focus:outline-none ${
                    validationErrors.facebook
                      ? 'border-rose-400 bg-rose-50/40'
                      : 'border-slate-200 focus:border-[#1E3A5F]'
                  }`}
                />
                {validationErrors.facebook && (
                  <p className="mt-1 text-[11px] text-rose-600">{validationErrors.facebook}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Page Name</label>
                <input
                  type="text"
                  value={p.facebook.pageName}
                  onChange={(e) => updatePlatform('facebook', { pageName: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={p.facebook.embedEnabled}
                  onChange={(e) => updatePlatform('facebook', { embedEnabled: e.target.checked })}
                  className="h-4 w-4 rounded accent-[#1E3A5F]"
                />
                Enable Facebook Page Plugin embed
              </label>
              <PlacementRow
                placements={p.facebook.placements}
                onChange={(place, checked) => updatePlacement('facebook', place, checked)}
              />
            </div>
          </section>

          {/* 4, 5, 6: YOUTUBE, X (TWITTER), LINKEDIN */}
          {(
            [
              {
                key: 'youtube' as const,
                title: 'YouTube',
                sub: 'School channel, annual day videos & choir performances',
                icon: Youtube,
                iconCls: 'bg-red-50 text-red-600',
                placeholder: 'https://www.youtube.com/@christmission2488',
              },
              {
                key: 'twitter' as const,
                title: 'X (Twitter)',
                sub: 'Quick announcements & academic updates',
                icon: Twitter,
                iconCls: 'bg-slate-100 text-slate-800',
                placeholder: 'https://x.com/cms_purnea',
              },
              {
                key: 'linkedin' as const,
                title: 'LinkedIn',
                sub: 'Official school institution & faculty hiring page',
                icon: Linkedin,
                iconCls: 'bg-sky-50 text-sky-700',
                placeholder: 'https://www.linkedin.com/school/...',
              },
            ] as const
          ).map((ch) => {
            const Icon = ch.icon;
            const channel = p[ch.key];
            const err = validationErrors[ch.key];
            return (
              <section
                key={ch.key}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${ch.iconCls}`}>
                      <Icon className="h-5 w-5" />
                    </span>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{ch.title}</h3>
                      <p className="text-xs text-slate-500">{ch.sub}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <a
                      href={isValidHttpUrl(channel.url) ? channel.url : '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Test Link <ExternalLink className="h-3 w-3" />
                    </a>
                    <ToggleSwitch
                      checked={channel.enabled}
                      onChange={(v) => updatePlatform(ch.key, { enabled: v })}
                      label={`Toggle ${ch.title}`}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Channel / Profile URL
                  </label>
                  <input
                    type="url"
                    value={channel.url}
                    onChange={(e) => updatePlatform(ch.key, { url: e.target.value })}
                    placeholder={ch.placeholder}
                    className={`w-full rounded-xl border px-3 py-2 text-xs focus:outline-none ${
                      err ? 'border-rose-400 bg-rose-50/40' : 'border-slate-200 focus:border-[#1E3A5F]'
                    }`}
                  />
                  {err && <p className="mt-1 text-[11px] text-rose-600">{err}</p>}
                </div>

                <div className="pt-2 border-t border-slate-100">
                  <PlacementRow
                    placements={channel.placements}
                    onChange={(place, checked) => updatePlacement(ch.key, place, checked)}
                  />
                </div>
              </section>
            );
          })}

          {/* CUSTOM SOCIAL LINK ADDER */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Custom Links &amp; School Apps</h3>
              <p className="text-xs text-slate-500">
                Add extra links such as Telegram Channel, Parent App (Play Store / App Store), or Google Maps directions.
              </p>
            </div>

            {config.customLinks.length > 0 && (
              <div className="space-y-2.5">
                {config.customLinks.map((cl) => (
                  <div
                    key={cl.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1E3A5F] text-[#D4AF37] shrink-0">
                          {renderCustomIcon(cl.icon)}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">{cl.label}</p>
                          <p className="text-[11px] text-slate-500 truncate">{cl.url}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={cl.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:text-[#1E3A5F]"
                          title="Test custom link"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                        <ToggleSwitch
                          checked={cl.enabled}
                          onChange={(checked) =>
                            setConfig((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    customLinks: prev.customLinks.map((x) =>
                                      x.id === cl.id ? { ...x, enabled: checked } : x
                                    ),
                                  }
                                : prev
                            )
                          }
                          label={`Toggle ${cl.label}`}
                        />
                        <button
                          type="button"
                          onClick={() => setDeleteCustomTarget(cl)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Delete custom link"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <PlacementRow
                      placements={cl.placements}
                      onChange={(place, checked) =>
                        setConfig((prev) =>
                          prev
                            ? {
                                ...prev,
                                customLinks: prev.customLinks.map((x) =>
                                  x.id === cl.id
                                    ? { ...x, placements: { ...x.placements, [place]: checked } }
                                    : x
                                ),
                              }
                            : prev
                        )
                      }
                    />
                  </div>
                ))}
              </div>
            )}

            <form
              onSubmit={handleAddCustomLink}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-2 border-t border-slate-100"
            >
              <input
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="Label (e.g. Telegram Notices)"
                className="sm:col-span-4 rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
              />
              <input
                type="url"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="https://t.me/..."
                className="sm:col-span-4 rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
              />
              <select
                value={newIcon}
                onChange={(e) => setNewIcon(e.target.value as CustomLinkIcon)}
                className="sm:col-span-2 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs"
              >
                {CUSTOM_ICON_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-xl bg-[#1E3A5F] px-3 py-2 text-xs font-semibold text-white hover:bg-[#142845]"
              >
                <Plus className="h-3.5 w-3.5 text-[#D4AF37]" /> Add
              </button>
              {customErr && (
                <p className="sm:col-span-12 text-[11px] text-rose-600">{customErr}</p>
              )}
            </form>
          </section>
        </div>

        {/* STICKY RIGHT COLUMN: LIVE WEBSITE PREVIEW WIDGET */}
        <aside className="xl:col-span-4 xl:sticky xl:top-6 space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#1E3A5F] text-white">
              <div>
                <h3 className="text-sm font-semibold">Live Website Preview</h3>
                <p className="text-[11px] text-white/75">Footer social bar &amp; WhatsApp widget</p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                <CheckCircle2 className="h-3 w-3" /> Real-time
              </span>
            </div>

            <div className="p-4 space-y-4">
              {/* Simulated Website Viewport with Footer + Floating WhatsApp */}
              <div className="relative rounded-2xl border border-slate-200 bg-slate-100 overflow-hidden min-h-[340px] flex flex-col justify-between">
                {/* Mock Header Strip */}
                <div className="bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <img src="/assets/cms-logo.png" alt="" className="h-6 w-6 object-contain" />
                    <span className="font-display text-xs font-bold text-[#1E3A5F]">
                      CHRIST MISSION SCHOOL
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400">Header Preview</span>
                </div>

                {/* Middle Page Content Placeholder */}
                <div className="p-5 text-center space-y-1.5">
                  <p className="text-xs font-semibold text-slate-500">Live Public Page Content</p>
                  <p className="text-[11px] text-slate-400">
                    Floating WhatsApp position:{' '}
                    <strong className="text-slate-600">
                      {p.whatsapp.enabled && p.whatsapp.floatingEnabled
                        ? p.whatsapp.floatingPosition
                        : 'Disabled'}
                    </strong>
                  </p>
                </div>

                {/* Mock School Footer Social Bar */}
                <div className="bg-[#0B1B3E] px-4 py-5 text-white">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-[#D4AF37]">
                    FOLLOW US
                  </p>
                  {previewFooterIcons.length === 0 ? (
                    <p className="mt-2 text-[11px] text-white/50">
                      No social icons enabled for the footer.
                    </p>
                  ) : (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {previewFooterIcons.map((item) => (
                        <a
                          key={item.key}
                          href={item.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={item.label}
                          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white hover:bg-[#D4AF37] hover:text-[#0B1B3E] hover:border-[#D4AF37] transition"
                        >
                          {item.icon}
                        </a>
                      ))}
                    </div>
                  )}
                  <p className="mt-3 text-[10px] text-white/45">
                    © 2026 Christ Mission School · Purnea, Bihar
                  </p>
                </div>

                {/* Floating WhatsApp Preview Button */}
                {p.whatsapp.enabled && p.whatsapp.floatingEnabled && (
                  <div
                    className={`absolute bottom-16 ${
                      p.whatsapp.floatingPosition === 'bottom-left' ? 'left-3' : 'right-3'
                    } flex flex-col ${
                      p.whatsapp.floatingPosition === 'bottom-left' ? 'items-start' : 'items-end'
                    } gap-1.5 max-w-[215px]`}
                  >
                    <div className="rounded-xl bg-white px-3 py-2 text-[10px] text-slate-700 shadow-lg border border-slate-200 leading-snug">
                      &ldquo;{p.whatsapp.greeting || 'Hello! How can we help?'}&rdquo;
                    </div>
                    <a
                      href={buildWhatsAppHref(p.whatsapp.phone, p.whatsapp.greeting)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex h-11 w-11 items-center justify-center rounded-full bg-[#25D366] text-white shadow-xl hover:scale-105 transition"
                      title="WhatsApp Chat Preview"
                    >
                      <MessageCircle className="h-5 w-5" />
                    </a>
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={saving || hasErrors}
                onClick={handleSaveAll}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#D4AF37] py-2.5 text-xs font-bold text-[#142845] hover:bg-[#E2C04D] shadow-sm disabled:opacity-50 transition"
              >
                <Save className="h-4 w-4" />
                {saving ? 'Publishing…' : 'Save & Update Website'}
              </button>
              <p className="text-[11px] text-slate-400 text-center">
                Last updated{' '}
                {new Date(config.updatedAt).toLocaleString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </p>
            </div>
          </div>
        </aside>
      </div>

      <ConfirmModal
        open={Boolean(deleteCustomTarget)}
        title="Remove Custom Link?"
        description={
          deleteCustomTarget
            ? `Remove "${deleteCustomTarget.label}" from your school website links?`
            : ''
        }
        confirmLabel="Remove Link"
        onConfirm={confirmDeleteCustomLink}
        onCancel={() => setDeleteCustomTarget(null)}
      />
    </div>
  );
}

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
        checked ? 'bg-emerald-600' : 'bg-slate-300'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

function PlacementRow({
  placements,
  onChange,
}: {
  placements: SocialPlacement;
  onChange: (place: keyof SocialPlacement, checked: boolean) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
      <span className="font-semibold uppercase tracking-wider text-slate-400">Placements:</span>
      {(
        [
          ['header', 'Website Header'],
          ['footer', 'Website Footer'],
          ['contact', 'Contact Page'],
        ] as const
      ).map(([key, label]) => (
        <label key={key} className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
          <input
            type="checkbox"
            checked={placements[key]}
            onChange={(e) => onChange(key, e.target.checked)}
            className="h-3.5 w-3.5 rounded accent-[#1E3A5F]"
          />
          {label}
        </label>
      ))}
    </div>
  );
}
