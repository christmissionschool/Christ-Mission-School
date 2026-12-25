import React, { useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  GripVertical,
  Mail,
  MapPin,
  Phone,
  Quote,
  Trash2,
} from 'lucide-react';
import type { NewsPost, PageBlock, ViewportDevice } from '../../types';
import { safeUrl, safeVideoEmbedUrl } from '../../lib/sanitize';

interface EditableTextProps {
  value: string;
  onChange: (next: string) => void;
  className?: string;
  as?: 'h1' | 'h2' | 'h3' | 'p' | 'span';
  multiline?: boolean;
}

function EditableText({ value, onChange, className = '', as = 'p', multiline = false }: EditableTextProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  const commit = () => {
    setEditing(false);
    if (draft !== value) onChange(draft);
  };

  if (editing) {
    return multiline ? (
      <textarea
        autoFocus
        rows={3}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onClick={(e) => e.stopPropagation()}
        className={`w-full rounded-lg border-2 border-blue-500 bg-white/95 px-2 py-1 text-slate-900 focus:outline-none ${className}`}
      />
    ) : (
      <input
        autoFocus
        type="text"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          if (e.key === 'Escape') {
            setDraft(value);
            setEditing(false);
          }
        }}
        onClick={(e) => e.stopPropagation()}
        className={`w-full rounded-lg border-2 border-blue-500 bg-white/95 px-2 py-0.5 text-slate-900 focus:outline-none ${className}`}
      />
    );
  }

  const Tag = as;
  return (
    <Tag
      onDoubleClick={(e) => {
        e.stopPropagation();
        setDraft(value);
        setEditing(true);
      }}
      title="Double-click to edit inline"
      className={`cursor-text rounded hover:outline hover:outline-1 hover:outline-dashed hover:outline-blue-400/80 ${className}`}
    >
      {value || 'Double-click to edit…'}
    </Tag>
  );
}

interface CanvasBlockRendererProps {
  block: PageBlock;
  index: number;
  total: number;
  selected: boolean;
  device: ViewportDevice;
  liveNews: NewsPost[];
  onSelect: () => void;
  onUpdateContent: (patch: Record<string, unknown>) => void;
  onMove: (direction: 'up' | 'down') => void;
  onDuplicate: () => void;
  onToggleHidden: () => void;
  onDelete: () => void;
}

const SHADOW_MAP: Record<PageBlock['style']['shadow'], string> = {
  none: 'none',
  sm: '0 2px 10px rgba(15, 23, 42, 0.06)',
  md: '0 10px 28px rgba(15, 23, 42, 0.11)',
  lg: '0 18px 42px rgba(15, 23, 42, 0.16)',
};

export function CanvasBlockRenderer({
  block,
  index,
  total,
  selected,
  device,
  liveNews,
  onSelect,
  onUpdateContent,
  onMove,
  onDuplicate,
  onToggleHidden,
  onDelete,
}: CanvasBlockRendererProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: block.id,
  });

  const isDeviceHidden = !block.visibility[device];
  const isMobile = device === 'mobile';
  const c = block.content;
  const s = block.style;

  const wrapperStyle: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    marginTop: s.marginY,
    marginBottom: s.marginY,
  };

  const cleanBgImage = safeUrl(s.backgroundImage);
  const innerStyle: React.CSSProperties = {
    fontFamily: s.fontFamily === 'Cormorant Garamond' ? '"Cormorant Garamond", Georgia, serif' : s.fontFamily,
    color: s.textColor,
    backgroundColor: s.backgroundColor,
    backgroundImage: cleanBgImage
      ? `linear-gradient(rgba(15,23,42,0.55), rgba(15,23,42,0.55)), url("${cleanBgImage}")`
      : s.backgroundGradient || undefined,
    backgroundSize: cleanBgImage ? 'cover' : undefined,
    backgroundPosition: cleanBgImage ? 'center' : undefined,
    padding: `${Math.max(8, isMobile ? Math.round(s.paddingY * 0.65) : s.paddingY)}px ${Math.max(
      12,
      isMobile ? Math.round(s.paddingX * 0.55) : s.paddingX
    )}px`,
    borderRadius: s.borderRadius,
    boxShadow: SHADOW_MAP[s.shadow] || 'none',
    textAlign: s.alignment,
  };

  const str = (key: string, fallback = '') => String(c[key] ?? fallback);

  return (
    <div
      ref={setNodeRef}
      style={wrapperStyle}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      className={`group relative transition-all ${isDragging ? 'opacity-50 z-40' : ''} ${
        selected
          ? 'ring-2 ring-blue-500 ring-offset-2 rounded-2xl'
          : 'hover:ring-1 hover:ring-blue-300 rounded-2xl'
      } ${block.hidden || isDeviceHidden ? 'opacity-40' : ''}`}
    >
      {/* Selected Block Badge & Canva-Style Floating Toolbar */}
      <div
        className={`absolute -top-9 left-0 right-0 z-30 flex items-center justify-between pointer-events-none transition-opacity ${
          selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
        }`}
      >
        <div className="pointer-events-auto flex items-center gap-1 rounded-lg bg-blue-600 px-2 py-1 text-[11px] font-semibold text-white shadow-md">
          <button
            type="button"
            {...attributes}
            {...listeners}
            className="cursor-grab active:cursor-grabbing p-0.5 hover:bg-blue-500 rounded"
            title="Drag to reorder"
          >
            <GripVertical className="h-3.5 w-3.5" />
          </button>
          <span>{block.name}</span>
          {(block.hidden || isDeviceHidden) && (
            <span className="ml-1 rounded bg-white/20 px-1.5 text-[10px]">
              {block.hidden ? 'Hidden' : `Hidden on ${device}`}
            </span>
          )}
        </div>

        <div
          onClick={(e) => e.stopPropagation()}
          className="pointer-events-auto flex items-center gap-0.5 rounded-lg bg-slate-900 p-1 text-white shadow-lg"
        >
          <button
            type="button"
            disabled={index === 0}
            onClick={() => onMove('up')}
            className="rounded p-1 hover:bg-white/15 disabled:opacity-35"
            title="Move up"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={index === total - 1}
            onClick={() => onMove('down')}
            className="rounded p-1 hover:bg-white/15 disabled:opacity-35"
            title="Move down"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onDuplicate}
            className="rounded p-1 hover:bg-white/15"
            title="Duplicate section"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleHidden}
            className="rounded p-1 hover:bg-white/15"
            title={block.hidden ? 'Show section' : 'Hide section'}
          >
            {block.hidden ? <Eye className="h-3.5 w-3.5 text-amber-300" /> : <EyeOff className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="rounded p-1 text-rose-300 hover:bg-rose-500/25 hover:text-rose-200"
            title="Delete section"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Rendered WYSIWYG Block Body */}
      <div style={innerStyle} className="overflow-hidden">
        {block.type === 'hero' && (
          <div className={`grid gap-8 items-center ${isMobile ? 'grid-cols-1' : 'grid-cols-12'}`}>
            <div className={isMobile ? '' : 'col-span-7 space-y-4'}>
              <EditableText
                as="span"
                value={str('eyebrow')}
                onChange={(v) => onUpdateContent({ eyebrow: v })}
                className="inline-block text-[11px] font-semibold uppercase tracking-[0.18em] text-[#D4AF37]"
              />
              <div style={{ fontSize: s.fontSize }}>
                <EditableText
                  as="h1"
                  value={str('heading')}
                  onChange={(v) => onUpdateContent({ heading: v })}
                  className="font-bold leading-tight mt-2"
                />
              </div>
              <EditableText
                as="p"
                multiline
                value={str('subheading')}
                onChange={(v) => onUpdateContent({ subheading: v })}
                className="text-sm opacity-90 leading-relaxed max-w-xl"
              />
              <div className="flex flex-wrap gap-3 pt-2">
                <span className="inline-flex items-center rounded-xl bg-[#D4AF37] px-5 py-2.5 text-xs font-bold text-[#142845] shadow">
                  {str('ctaLabel', 'Apply Now')}
                </span>
                {str('secondaryCtaLabel') && (
                  <span className="inline-flex items-center rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white">
                    {str('secondaryCtaLabel')}
                  </span>
                )}
              </div>
            </div>
            <div className={isMobile ? '' : 'col-span-5'}>
              <img
                src={str('imageUrl', '/assets/cms-students-hero.png')}
                alt="Hero visual"
                className="w-full h-56 object-cover rounded-2xl shadow-lg border border-white/15"
              />
            </div>
          </div>
        )}

        {block.type === 'about' && (
          <div className="space-y-3">
            <EditableText
              as="span"
              value={str('eyebrow')}
              onChange={(v) => onUpdateContent({ eyebrow: v })}
              className="text-[11px] font-bold uppercase tracking-widest text-[#B59224]"
            />
            <EditableText
              as="h2"
              value={str('heading')}
              onChange={(v) => onUpdateContent({ heading: v })}
              className="font-display text-2xl sm:text-3xl font-bold text-[#1E3A5F]"
            />
            <EditableText
              as="p"
              multiline
              value={str('body')}
              onChange={(v) => onUpdateContent({ body: v })}
              className="text-sm leading-relaxed opacity-85 max-w-3xl"
            />
            {Array.isArray(c.highlights) && (
              <ul className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
                {(c.highlights as string[]).map((hl, i) => (
                  <li
                    key={i}
                    className="rounded-xl border border-[#D4AF37]/30 bg-white px-3.5 py-2.5 text-xs font-semibold text-[#1E3A5F]"
                  >
                    ✦ {hl}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {block.type === 'image-text' && (
          <div className={`grid gap-6 items-center ${isMobile ? 'grid-cols-1' : 'grid-cols-2'}`}>
            <div className={str('imagePosition') === 'left' && !isMobile ? 'order-2 space-y-3' : 'space-y-3'}>
              <EditableText
                as="span"
                value={str('eyebrow')}
                onChange={(v) => onUpdateContent({ eyebrow: v })}
                className="text-[11px] font-bold uppercase tracking-widest text-[#B59224]"
              />
              <EditableText
                as="h2"
                value={str('heading')}
                onChange={(v) => onUpdateContent({ heading: v })}
                className="font-display text-2xl font-bold text-[#1E3A5F]"
              />
              <EditableText
                as="p"
                multiline
                value={str('body')}
                onChange={(v) => onUpdateContent({ body: v })}
                className="text-sm leading-relaxed opacity-85"
              />
              {str('ctaLabel') && (
                <span className="inline-flex items-center rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white">
                  {str('ctaLabel')}
                </span>
              )}
            </div>
            <div className={str('imagePosition') === 'left' && !isMobile ? 'order-1' : ''}>
              {safeVideoEmbedUrl(str('videoUrl')) ? (
                <iframe
                  src={safeVideoEmbedUrl(str('videoUrl'))}
                  title={str('heading')}
                  className="w-full h-56 rounded-2xl border border-slate-200"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                />
              ) : (
                <img
                  src={safeUrl(str('imageUrl')) || '/assets/cms-admission-classroom.png'}
                  alt={str('heading')}
                  className="w-full h-56 object-cover rounded-2xl border border-slate-200 shadow-xs"
                />
              )}
            </div>
          </div>
        )}

        {block.type === 'principal' && (
          <div className={`grid gap-6 items-center ${isMobile ? 'grid-cols-1' : 'grid-cols-12'}`}>
            <div className={isMobile ? '' : 'col-span-4'}>
              <img
                src={str('imageUrl', '/assets/about-us-principal.png')}
                alt={str('authorName')}
                className="w-full h-56 object-cover rounded-2xl border-2 border-[#D4AF37]/40 shadow-sm"
              />
            </div>
            <div className={isMobile ? 'space-y-3' : 'col-span-8 space-y-3'}>
              <EditableText
                as="span"
                value={str('eyebrow')}
                onChange={(v) => onUpdateContent({ eyebrow: v })}
                className="text-[11px] font-bold uppercase tracking-widest text-[#B59224]"
              />
              <EditableText
                as="h2"
                value={str('heading')}
                onChange={(v) => onUpdateContent({ heading: v })}
                className="font-display text-2xl font-bold text-[#1E3A5F]"
              />
              <EditableText
                as="p"
                multiline
                value={str('body')}
                onChange={(v) => onUpdateContent({ body: v })}
                className="text-sm leading-relaxed italic opacity-90"
              />
              <div className="pt-1">
                <EditableText
                  as="p"
                  value={str('authorName')}
                  onChange={(v) => onUpdateContent({ authorName: v })}
                  className="text-sm font-bold text-[#1E3A5F]"
                />
                <EditableText
                  as="p"
                  value={str('authorRole')}
                  onChange={(v) => onUpdateContent({ authorRole: v })}
                  className="text-xs opacity-70"
                />
              </div>
            </div>
          </div>
        )}

        {block.type === 'stats' && (
          <div className="space-y-5">
            <EditableText
              as="h2"
              value={str('heading')}
              onChange={(v) => onUpdateContent({ heading: v })}
              className="font-display text-2xl font-bold"
            />
            <div className={`grid gap-4 ${isMobile ? 'grid-cols-2' : 'grid-cols-4'}`}>
              {((c.items as Array<{ value: string; label: string }>) || []).map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-center"
                >
                  <p className="font-display text-3xl font-bold text-[#1E3A5F]">{item.value}</p>
                  <p className="mt-1 text-xs font-medium text-slate-600">{item.label}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {block.type === 'news-feed' && (
          <div className="space-y-4">
            <div>
              <EditableText
                as="h2"
                value={str('heading')}
                onChange={(v) => onUpdateContent({ heading: v })}
                className="font-display text-2xl font-bold text-[#1E3A5F]"
              />
              <EditableText
                as="p"
                value={str('subheading')}
                onChange={(v) => onUpdateContent({ subheading: v })}
                className="text-xs opacity-75 mt-1"
              />
            </div>
            <div className={`grid gap-4 ${isMobile ? 'grid-cols-1' : 'grid-cols-3'}`}>
              {liveNews
                .filter((n) => n.status === 'Published')
                .slice(0, Number(c.maxItems || 3))
                .map((post) => (
                  <article
                    key={post.id}
                    className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs"
                  >
                    <img
                      src={post.coverImage}
                      alt={post.title}
                      className="h-28 w-full object-cover"
                    />
                    <div className="p-3 space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#B59224]">
                        {post.category} · {post.publishDate}
                      </span>
                      <h4 className="text-xs font-bold text-slate-900 line-clamp-2">{post.title}</h4>
                      <p className="text-[11px] text-slate-500 line-clamp-2">{post.excerpt}</p>
                    </div>
                  </article>
                ))}
            </div>
          </div>
        )}

        {block.type === 'gallery' && (
          <div className="space-y-4">
            <div>
              <EditableText
                as="h2"
                value={str('heading')}
                onChange={(v) => onUpdateContent({ heading: v })}
                className="font-display text-2xl font-bold text-[#1E3A5F]"
              />
              <EditableText
                as="p"
                value={str('subheading')}
                onChange={(v) => onUpdateContent({ subheading: v })}
                className="text-xs opacity-75 mt-1"
              />
            </div>
            <div
              className={`grid gap-3 ${
                isMobile ? 'grid-cols-1' : Number(c.columns) === 2 ? 'grid-cols-2' : 'grid-cols-3'
              }`}
            >
              {((c.images as Array<{ url: string; caption: string }>) || []).map((img, i) => (
                <figure key={i} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <img src={img.url} alt={img.caption} className="h-36 w-full object-cover" />
                  {img.caption && (
                    <figcaption className="px-2.5 py-2 text-[11px] font-medium text-slate-600">
                      {img.caption}
                    </figcaption>
                  )}
                </figure>
              ))}
            </div>
          </div>
        )}

        {block.type === 'faculty' && (
          <div className="space-y-5">
            <EditableText
              as="h2"
              value={str('heading')}
              onChange={(v) => onUpdateContent({ heading: v })}
              className="font-display text-2xl font-bold text-[#1E3A5F]"
            />
            <div className={`grid gap-4 ${isMobile ? 'grid-cols-1' : 'grid-cols-3'}`}>
              {(
                (c.members as Array<{
                  name: string;
                  role: string;
                  qualification: string;
                  imageUrl: string;
                }>) || []
              ).map((m, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-slate-200 bg-white p-4 text-center shadow-2xs"
                >
                  <img
                    src={m.imageUrl}
                    alt={m.name}
                    className="mx-auto h-16 w-16 rounded-full object-cover border-2 border-[#D4AF37]"
                  />
                  <h4 className="mt-2.5 text-sm font-bold text-[#1E3A5F]">{m.name}</h4>
                  <p className="text-xs font-medium text-[#B59224]">{m.role}</p>
                  <p className="mt-1 text-[11px] text-slate-500">{m.qualification}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {block.type === 'testimonials' && (
          <div className="space-y-4">
            <EditableText
              as="h2"
              value={str('heading')}
              onChange={(v) => onUpdateContent({ heading: v })}
              className="font-display text-2xl font-bold text-[#1E3A5F]"
            />
            <div className={`grid gap-4 ${isMobile ? 'grid-cols-1' : 'grid-cols-2'}`}>
              {(
                (c.items as Array<{ quote: string; author: string; role: string }>) || []
              ).map((t, i) => (
                <blockquote
                  key={i}
                  className="rounded-xl border border-[#D4AF37]/30 bg-[#FDF8E7]/60 p-4 space-y-2"
                >
                  <Quote className="h-5 w-5 text-[#D4AF37]" />
                  <p className="text-xs leading-relaxed text-slate-700">&ldquo;{t.quote}&rdquo;</p>
                  <footer className="text-xs font-bold text-[#1E3A5F]">
                    {t.author} <span className="font-normal text-slate-500">· {t.role}</span>
                  </footer>
                </blockquote>
              ))}
            </div>
          </div>
        )}

        {block.type === 'cta' && (
          <div className="space-y-3 py-2">
            <EditableText
              as="h2"
              value={str('heading')}
              onChange={(v) => onUpdateContent({ heading: v })}
              className="font-display text-2xl sm:text-3xl font-bold"
            />
            <EditableText
              as="p"
              value={str('subheading')}
              onChange={(v) => onUpdateContent({ subheading: v })}
              className="text-sm opacity-90 max-w-2xl mx-auto"
            />
            <div className="pt-2">
              <span className="inline-flex items-center rounded-xl bg-[#D4AF37] px-6 py-2.5 text-xs font-bold text-[#142845] shadow">
                {str('ctaLabel', 'Enroll Now')}
              </span>
            </div>
          </div>
        )}

        {block.type === 'spacer' && (
          <div
            style={{ height: Number(c.height || 32) }}
            className="flex items-center justify-center"
          >
            {Boolean(c.showDivider) && (
              <div
                className="w-full h-0.5 rounded-full"
                style={{ backgroundColor: str('dividerColor', '#D4AF37') }}
              />
            )}
          </div>
        )}

        {block.type === 'contact' && (
          <div className={`grid gap-6 ${isMobile ? 'grid-cols-1' : 'grid-cols-2'}`}>
            <div className="space-y-3">
              <EditableText
                as="h2"
                value={str('heading')}
                onChange={(v) => onUpdateContent({ heading: v })}
                className="font-display text-2xl font-bold text-[#1E3A5F]"
              />
              <div className="space-y-2 text-xs text-slate-700">
                <p className="flex items-start gap-2">
                  <MapPin className="h-4 w-4 text-[#D4AF37] shrink-0 mt-0.5" />
                  <span>{str('address')}</span>
                </p>
                <p className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-[#D4AF37] shrink-0" />
                  <span>{str('phone')}</span>
                </p>
                <p className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-[#D4AF37] shrink-0" />
                  <span>{str('email')}</span>
                </p>
                <p className="text-[11px] text-slate-500 pt-1">{str('hours')}</p>
              </div>
            </div>
            {Boolean(c.showForm) && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                <p className="text-xs font-semibold text-[#1E3A5F]">Quick Campus Inquiry</p>
                <div className="h-8 rounded-lg bg-white border border-slate-200 px-3 flex items-center text-[11px] text-slate-400">
                  Parent Full Name
                </div>
                <div className="h-8 rounded-lg bg-white border border-slate-200 px-3 flex items-center text-[11px] text-slate-400">
                  Mobile Number / Email
                </div>
                <div className="h-14 rounded-lg bg-white border border-slate-200 p-2 text-[11px] text-slate-400">
                  Your message…
                </div>
                <span className="inline-flex rounded-lg bg-[#1E3A5F] px-4 py-1.5 text-[11px] font-semibold text-white">
                  Send Inquiry
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
