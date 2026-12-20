import { useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Layers,
  Monitor,
  Palette,
  Plus,
  Sliders,
  Smartphone,
  Tablet,
  Trash2,
  X,
} from 'lucide-react';
import type { MediaAsset, PageBlock, PageBlockStyle, PageBlockVisibility } from '../../types';

interface InspectorPanelProps {
  blocks: PageBlock[];
  selectedBlock: PageBlock | null;
  mediaAssets: MediaAsset[];
  onSelectBlock: (id: string) => void;
  onUpdateBlock: (id: string, patch: Partial<PageBlock>) => void;
  onUpdateContent: (id: string, contentPatch: Record<string, unknown>) => void;
  onUpdateStyle: (id: string, stylePatch: Partial<PageBlockStyle>) => void;
  onMoveBlock: (id: string, dir: 'up' | 'down') => void;
}

const BRAND_SWATCHES = ['#1E3A5F', '#142845', '#D4AF37', '#FDF8E7', '#FFFFFF', '#F8FAFC', '#0F172A'];
const GRADIENT_PRESETS = [
  { label: 'None', value: '' },
  { label: 'Navy Deep', value: 'linear-gradient(135deg, #1E3A5F 0%, #10233D 100%)' },
  { label: 'Royal Blue', value: 'linear-gradient(120deg, #1E3A5F 0%, #2B4F7E 100%)' },
  { label: 'Warm Cream', value: 'linear-gradient(135deg, #FFFDF7 0%, #F7ECC8 100%)' },
];

export function InspectorPanel({
  blocks,
  selectedBlock,
  mediaAssets,
  onSelectBlock,
  onUpdateBlock,
  onUpdateContent,
  onUpdateStyle,
  onMoveBlock,
}: InspectorPanelProps) {
  const [tab, setTab] = useState<'content' | 'style' | 'layers'>('content');
  const [mediaPickerTarget, setMediaPickerTarget] = useState<{
    onPick: (asset: MediaAsset) => void;
    type?: 'image' | 'video' | 'all';
  } | null>(null);

  const openMediaPicker = (
    onPick: (asset: MediaAsset) => void,
    type: 'image' | 'video' | 'all' = 'image'
  ) => {
    setMediaPickerTarget({ onPick, type });
  };

  return (
    <aside className="flex h-full flex-col border-l border-slate-200 bg-white w-80 xl:w-88 shrink-0">
      {/* 3 Inspector Tabs */}
      <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50 p-1.5 gap-1 shrink-0">
        {[
          { id: 'content', label: 'Content', icon: Sliders },
          { id: 'style', label: 'Style', icon: Palette },
          { id: 'layers', label: 'Layers', icon: Layers },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                active
                  ? 'bg-white text-[#1E3A5F] shadow-xs border border-slate-200'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Panel Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {tab === 'layers' && (
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Page Sections ({blocks.length})
            </p>
            {blocks.length === 0 && (
              <p className="text-xs text-slate-500 py-6 text-center">
                No sections on this page yet.
              </p>
            )}
            {blocks.map((blk, idx) => {
              const isSel = selectedBlock?.id === blk.id;
              return (
                <div
                  key={blk.id}
                  onClick={() => onSelectBlock(blk.id)}
                  className={`rounded-xl border p-2.5 cursor-pointer transition ${
                    isSel
                      ? 'border-blue-500 bg-blue-50/50 shadow-2xs'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">{blk.name}</p>
                      <p className="text-[10px] uppercase tracking-wider text-slate-400">{blk.type}</p>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onMoveBlock(blk.id, 'up')}
                        className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                        title="Move up"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === blocks.length - 1}
                        onClick={() => onMoveBlock(blk.id, 'down')}
                        className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                        title="Move down"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateBlock(blk.id, { hidden: !blk.hidden })}
                        className="rounded p-1 text-slate-500 hover:bg-slate-100"
                        title={blk.hidden ? 'Show section' : 'Hide section'}
                      >
                        {blk.hidden ? (
                          <EyeOff className="h-3.5 w-3.5 text-amber-600" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Per-device visibility toggles */}
                  <div
                    className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="text-[10px] font-medium text-slate-400">Visible on:</span>
                    <div className="flex items-center gap-1">
                      {(
                        [
                          ['desktop', Monitor, 'Desktop'],
                          ['tablet', Tablet, 'Tablet'],
                          ['mobile', Smartphone, 'Mobile'],
                        ] as const
                      ).map(([key, Icon, label]) => {
                        const visible = blk.visibility[key];
                        return (
                          <button
                            key={key}
                            type="button"
                            title={`${visible ? 'Hide' : 'Show'} on ${label}`}
                            onClick={() => {
                              const nextVis: PageBlockVisibility = {
                                ...blk.visibility,
                                [key]: !visible,
                              };
                              onUpdateBlock(blk.id, { visibility: nextVis });
                            }}
                            className={`rounded-md p-1 transition ${
                              visible
                                ? 'bg-[#1E3A5F]/10 text-[#1E3A5F]'
                                : 'bg-slate-100 text-slate-300'
                            }`}
                          >
                            <Icon className="h-3 w-3" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab !== 'layers' && !selectedBlock && (
          <div className="py-12 text-center">
            <Sliders className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-slate-700">No Section Selected</p>
            <p className="mt-1 text-xs text-slate-500">
              Click any block on the canvas to edit its content, typography, colors, and spacing.
            </p>
          </div>
        )}

        {/* CONTENT TAB */}
        {tab === 'content' && selectedBlock && (
          <div className="space-y-4">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Section Layer Name
              </label>
              <input
                type="text"
                value={selectedBlock.name}
                onChange={(e) => onUpdateBlock(selectedBlock.id, { name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800 focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>

            {'eyebrow' in selectedBlock.content && (
              <FieldInput
                label="Eyebrow / Tagline"
                value={String(selectedBlock.content.eyebrow || '')}
                onChange={(v) => onUpdateContent(selectedBlock.id, { eyebrow: v })}
              />
            )}

            {'heading' in selectedBlock.content && (
              <FieldInput
                label="Heading"
                value={String(selectedBlock.content.heading || '')}
                onChange={(v) => onUpdateContent(selectedBlock.id, { heading: v })}
              />
            )}

            {'subheading' in selectedBlock.content && (
              <FieldTextArea
                label="Subheading"
                value={String(selectedBlock.content.subheading || '')}
                onChange={(v) => onUpdateContent(selectedBlock.id, { subheading: v })}
              />
            )}

            {'body' in selectedBlock.content && (
              <FieldTextArea
                label="Body Copy"
                rows={4}
                value={String(selectedBlock.content.body || '')}
                onChange={(v) => onUpdateContent(selectedBlock.id, { body: v })}
              />
            )}

            {'authorName' in selectedBlock.content && (
              <div className="grid grid-cols-1 gap-3">
                <FieldInput
                  label="Author Name"
                  value={String(selectedBlock.content.authorName || '')}
                  onChange={(v) => onUpdateContent(selectedBlock.id, { authorName: v })}
                />
                <FieldInput
                  label="Author Role"
                  value={String(selectedBlock.content.authorRole || '')}
                  onChange={(v) => onUpdateContent(selectedBlock.id, { authorRole: v })}
                />
              </div>
            )}

            {'ctaLabel' in selectedBlock.content && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Primary Button
                </p>
                <FieldInput
                  label="Button Label"
                  value={String(selectedBlock.content.ctaLabel || '')}
                  onChange={(v) => onUpdateContent(selectedBlock.id, { ctaLabel: v })}
                />
                <FieldInput
                  label="Button Link URL"
                  value={String(selectedBlock.content.ctaHref || '')}
                  onChange={(v) => onUpdateContent(selectedBlock.id, { ctaHref: v })}
                />
              </div>
            )}

            {'secondaryCtaLabel' in selectedBlock.content && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Secondary Button
                </p>
                <FieldInput
                  label="Button Label"
                  value={String(selectedBlock.content.secondaryCtaLabel || '')}
                  onChange={(v) => onUpdateContent(selectedBlock.id, { secondaryCtaLabel: v })}
                />
                <FieldInput
                  label="Button Link URL"
                  value={String(selectedBlock.content.secondaryCtaHref || '')}
                  onChange={(v) => onUpdateContent(selectedBlock.id, { secondaryCtaHref: v })}
                />
              </div>
            )}

            {'imageUrl' in selectedBlock.content && (
              <div className="rounded-xl border border-slate-200 p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Section Image
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      openMediaPicker(
                        (asset) =>
                          onUpdateContent(selectedBlock.id, {
                            imageUrl: asset.type === 'video' ? asset.thumbnailUrl : asset.url,
                            ...(asset.type === 'video' && 'videoUrl' in selectedBlock.content
                              ? { videoUrl: asset.embedUrl || asset.url }
                              : {}),
                          }),
                        'all'
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-[#1E3A5F] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#142845]"
                  >
                    <ImageIcon className="h-3 w-3 text-[#D4AF37]" /> Media Library
                  </button>
                </div>
                {Boolean(selectedBlock.content.imageUrl) && (
                  <img
                    src={String(selectedBlock.content.imageUrl)}
                    alt="Selected preview"
                    className="h-24 w-full rounded-lg object-cover border border-slate-200"
                  />
                )}
                <FieldInput
                  label="Image URL"
                  value={String(selectedBlock.content.imageUrl || '')}
                  onChange={(v) => onUpdateContent(selectedBlock.id, { imageUrl: v })}
                />
              </div>
            )}

            {'videoUrl' in selectedBlock.content && (
              <FieldInput
                label="Optional Video Embed URL (YouTube / Vimeo)"
                value={String(selectedBlock.content.videoUrl || '')}
                onChange={(v) => onUpdateContent(selectedBlock.id, { videoUrl: v })}
              />
            )}

            {'imagePosition' in selectedBlock.content && (
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Media Column Side
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['left', 'right'] as const).map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => onUpdateContent(selectedBlock.id, { imagePosition: pos })}
                      className={`rounded-xl border py-1.5 text-xs font-semibold capitalize ${
                        selectedBlock.content.imagePosition === pos
                          ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      Image {pos}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Stats items editor */}
            {selectedBlock.type === 'stats' && Array.isArray(selectedBlock.content.items) && (
              <div className="space-y-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Metric Counters
                </p>
                {(selectedBlock.content.items as Array<{ value: string; label: string }>).map(
                  (stat, i, arr) => (
                    <div key={i} className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={stat.value}
                        onChange={(e) => {
                          const next = arr.map((x, idx) =>
                            idx === i ? { ...x, value: e.target.value } : x
                          );
                          onUpdateContent(selectedBlock.id, { items: next });
                        }}
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold"
                        placeholder="650+"
                      />
                      <input
                        type="text"
                        value={stat.label}
                        onChange={(e) => {
                          const next = arr.map((x, idx) =>
                            idx === i ? { ...x, label: e.target.value } : x
                          );
                          onUpdateContent(selectedBlock.id, { items: next });
                        }}
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                        placeholder="Label"
                      />
                    </div>
                  )
                )}
              </div>
            )}

            {/* Gallery images editor */}
            {selectedBlock.type === 'gallery' && Array.isArray(selectedBlock.content.images) && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Gallery Photos
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      openMediaPicker((asset) => {
                        const cur =
                          (selectedBlock.content.images as Array<{ url: string; caption: string }>) ||
                          [];
                        onUpdateContent(selectedBlock.id, {
                          images: [...cur, { url: asset.url, caption: asset.title }],
                        });
                      }, 'image')
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-[#1E3A5F] px-2 py-1 text-[11px] font-semibold text-white"
                  >
                    <Plus className="h-3 w-3" /> Add Photo
                  </button>
                </div>
                {(selectedBlock.content.images as Array<{ url: string; caption: string }>).map(
                  (img, i, arr) => (
                    <div
                      key={i}
                      className="flex items-center gap-2 rounded-xl border border-slate-200 p-2"
                    >
                      <img src={img.url} alt="" className="h-10 w-12 rounded object-cover shrink-0" />
                      <input
                        type="text"
                        value={img.caption}
                        onChange={(e) => {
                          const next = arr.map((x, idx) =>
                            idx === i ? { ...x, caption: e.target.value } : x
                          );
                          onUpdateContent(selectedBlock.id, { images: next });
                        }}
                        className="min-w-0 flex-1 rounded border border-slate-200 px-2 py-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateContent(selectedBlock.id, {
                            images: arr.filter((_, idx) => idx !== i),
                          })
                        }
                        className="p-1 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )
                )}
              </div>
            )}

            {/* Contact block fields */}
            {selectedBlock.type === 'contact' && (
              <div className="space-y-3">
                <FieldInput
                  label="Campus Address"
                  value={String(selectedBlock.content.address || '')}
                  onChange={(v) => onUpdateContent(selectedBlock.id, { address: v })}
                />
                <FieldInput
                  label="Phone Numbers"
                  value={String(selectedBlock.content.phone || '')}
                  onChange={(v) => onUpdateContent(selectedBlock.id, { phone: v })}
                />
                <FieldInput
                  label="Email"
                  value={String(selectedBlock.content.email || '')}
                  onChange={(v) => onUpdateContent(selectedBlock.id, { email: v })}
                />
                <FieldInput
                  label="Office Hours"
                  value={String(selectedBlock.content.hours || '')}
                  onChange={(v) => onUpdateContent(selectedBlock.id, { hours: v })}
                />
              </div>
            )}

            {/* Spacer block fields */}
            {selectedBlock.type === 'spacer' && (
              <div className="space-y-3">
                <div>
                  <label className="flex justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                    <span>Height</span>
                    <span>{Number(selectedBlock.content.height || 36)}px</span>
                  </label>
                  <input
                    type="range"
                    min={12}
                    max={120}
                    value={Number(selectedBlock.content.height || 36)}
                    onChange={(e) =>
                      onUpdateContent(selectedBlock.id, { height: Number(e.target.value) })
                    }
                    className="w-full accent-[#1E3A5F]"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={Boolean(selectedBlock.content.showDivider)}
                    onChange={(e) =>
                      onUpdateContent(selectedBlock.id, { showDivider: e.target.checked })
                    }
                    className="rounded accent-[#1E3A5F]"
                  />
                  Show horizontal divider line
                </label>
              </div>
            )}
          </div>
        )}

        {/* STYLE TAB */}
        {tab === 'style' && selectedBlock && (
          <div className="space-y-4">
            {/* Typography */}
            <div className="space-y-3 rounded-xl border border-slate-200 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Typography
              </p>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Font Family</label>
                <select
                  value={selectedBlock.style.fontFamily}
                  onChange={(e) =>
                    onUpdateStyle(selectedBlock.id, {
                      fontFamily: e.target.value as PageBlockStyle['fontFamily'],
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                >
                  <option value="Inter">Inter (Modern Sans)</option>
                  <option value="Cormorant Garamond">Cormorant Garamond (Academic Serif)</option>
                  <option value="Georgia">Georgia</option>
                  <option value="System UI">System UI</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Weight</label>
                  <select
                    value={selectedBlock.style.fontWeight}
                    onChange={(e) =>
                      onUpdateStyle(selectedBlock.id, {
                        fontWeight: e.target.value as PageBlockStyle['fontWeight'],
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                  >
                    <option value="400">Regular (400)</option>
                    <option value="500">Medium (500)</option>
                    <option value="600">Semibold (600)</option>
                    <option value="700">Bold (700)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Alignment</label>
                  <div className="grid grid-cols-3 rounded-lg border border-slate-200 p-0.5">
                    {(
                      [
                        ['left', AlignLeft],
                        ['center', AlignCenter],
                        ['right', AlignRight],
                      ] as const
                    ).map(([align, Icon]) => (
                      <button
                        key={align}
                        type="button"
                        onClick={() => onUpdateStyle(selectedBlock.id, { alignment: align })}
                        className={`flex justify-center rounded py-1 ${
                          selectedBlock.style.alignment === align
                            ? 'bg-[#1E3A5F] text-white'
                            : 'text-slate-500 hover:bg-slate-100'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Colors & Background */}
            <div className="space-y-3 rounded-xl border border-slate-200 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Colors &amp; Background
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Text Color</label>
                  <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-2 py-1">
                    <input
                      type="color"
                      value={selectedBlock.style.textColor}
                      onChange={(e) =>
                        onUpdateStyle(selectedBlock.id, { textColor: e.target.value })
                      }
                      className="h-5 w-6 cursor-pointer border-0 bg-transparent"
                    />
                    <span className="font-mono text-[11px] text-slate-600">
                      {selectedBlock.style.textColor}
                    </span>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Background</label>
                  <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-2 py-1">
                    <input
                      type="color"
                      value={
                        selectedBlock.style.backgroundColor.startsWith('#')
                          ? selectedBlock.style.backgroundColor
                          : '#FFFFFF'
                      }
                      onChange={(e) =>
                        onUpdateStyle(selectedBlock.id, {
                          backgroundColor: e.target.value,
                          backgroundGradient: '',
                        })
                      }
                      className="h-5 w-6 cursor-pointer border-0 bg-transparent"
                    />
                    <span className="font-mono text-[11px] text-slate-600 truncate">
                      {selectedBlock.style.backgroundColor}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <p className="text-[10px] text-slate-400 mb-1.5">School Palette Swatches</p>
                <div className="flex flex-wrap gap-1.5">
                  {BRAND_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() =>
                        onUpdateStyle(selectedBlock.id, {
                          backgroundColor: hex,
                          backgroundGradient: '',
                          textColor: ['#1E3A5F', '#142845', '#0F172A'].includes(hex)
                            ? '#FFFFFF'
                            : '#1E293B',
                        })
                      }
                      style={{ backgroundColor: hex }}
                      title={hex}
                      className="h-6 w-6 rounded-full border border-slate-300 shadow-2xs hover:scale-110 transition"
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Gradient Overlay</label>
                <select
                  value={selectedBlock.style.backgroundGradient || ''}
                  onChange={(e) =>
                    onUpdateStyle(selectedBlock.id, { backgroundGradient: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                >
                  {GRADIENT_PRESETS.map((g) => (
                    <option key={g.label} value={g.value}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Spacing, Radius & Shadow */}
            <div className="space-y-3 rounded-xl border border-slate-200 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Spacing &amp; Elevation
              </p>
              <RangeSlider
                label="Vertical Padding"
                value={selectedBlock.style.paddingY}
                min={0}
                max={96}
                onChange={(v) => onUpdateStyle(selectedBlock.id, { paddingY: v })}
              />
              <RangeSlider
                label="Horizontal Padding"
                value={selectedBlock.style.paddingX}
                min={0}
                max={72}
                onChange={(v) => onUpdateStyle(selectedBlock.id, { paddingX: v })}
              />
              <RangeSlider
                label="Vertical Margin"
                value={selectedBlock.style.marginY}
                min={0}
                max={48}
                onChange={(v) => onUpdateStyle(selectedBlock.id, { marginY: v })}
              />
              <RangeSlider
                label="Border Radius"
                value={selectedBlock.style.borderRadius}
                min={0}
                max={32}
                onChange={(v) => onUpdateStyle(selectedBlock.id, { borderRadius: v })}
              />
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Shadow</label>
                <div className="grid grid-cols-4 gap-1">
                  {(['none', 'sm', 'md', 'lg'] as const).map((sh) => (
                    <button
                      key={sh}
                      type="button"
                      onClick={() => onUpdateStyle(selectedBlock.id, { shadow: sh })}
                      className={`rounded-lg border py-1 text-[11px] font-semibold uppercase ${
                        selectedBlock.style.shadow === sh
                          ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      {sh}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Embedded Media Manager Picker Modal */}
      {mediaPickerTarget && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px]">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-[#1E3A5F] text-white">
              <h4 className="text-sm font-semibold">Pick Media from Media Manager</h4>
              <button
                type="button"
                onClick={() => setMediaPickerTarget(null)}
                className="rounded-lg p-1 text-white/80 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-5 max-h-[60vh] overflow-y-auto">
              {mediaAssets
                .filter(
                  (a) => mediaPickerTarget.type === 'all' || a.type === mediaPickerTarget.type
                )
                .map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => {
                      mediaPickerTarget.onPick(asset);
                      setMediaPickerTarget(null);
                    }}
                    className="group rounded-xl border border-slate-200 overflow-hidden text-left hover:border-[#1E3A5F] hover:ring-2 hover:ring-[#1E3A5F]/20 transition"
                  >
                    <img
                      src={asset.thumbnailUrl}
                      alt={asset.altText}
                      className="h-24 w-full object-cover group-hover:scale-105 transition"
                    />
                    <div className="p-2">
                      <p className="text-xs font-semibold text-slate-800 truncate">{asset.title}</p>
                      <p className="text-[10px] text-slate-500">
                        {asset.category} · {asset.type.toUpperCase()}
                      </p>
                    </div>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}

function FieldInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label className="block text-[11px] font-medium text-slate-600 mb-1">{label}</label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-800 focus:border-[#1E3A5F] focus:outline-none"
      />
    </div>
  );
}

function FieldTextArea({
  label,
  value,
  onChange,
  rows = 3,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
}) {
  return (
    <div>
      <label className="block text-[11px] font-medium text-slate-600 mb-1">{label}</label>
      <textarea
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-800 focus:border-[#1E3A5F] focus:outline-none"
      />
    </div>
  );
}

function RangeSlider({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex justify-between text-[11px] text-slate-600 mb-1">
        <span>{label}</span>
        <span className="font-mono font-semibold text-slate-800">{value}px</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#1E3A5F]"
      />
    </div>
  );
}
