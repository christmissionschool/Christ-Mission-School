/**
 * Styling Studio — right-hand Inspector. Shows the controls that fit the selected element. Style changes apply to
 * the screen size shown in the top bar: Desktop sets the base look, Tablet and Mobile set overrides.
 */
import { useEffect, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  ChevronRight,
  Copy,
  Crop,
  Eraser,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Italic,
  Lock,
  Monitor,
  MousePointerClick,
  Smartphone,
  Tablet,
  Trash2,
  X,
} from 'lucide-react';
import type { FrameSelection } from './editorFrame';
import {
  DEVICES,
  FONT_STACKS,
  SHADOWS,
  effective,
  isHiddenOn,
  isValid,
  normalizeLength,
  type Device,
  type NodeStyle,
  type StyleKey,
  type StyleProps,
} from './styleSchema';
import { ColorInput, Field, Group, Segmented, Select, Slider, SmartInput, ui } from './studioControls';

export type InspectorAction = 'parent' | 'up' | 'down' | 'dup' | 'del' | 'replaceImage' | 'cropImage' | 'pickBgImage' | 'bold' | 'italic' | 'removeFormat';

const SITE_PAGES = [
  { value: 'index.html', label: 'Home' },
  { value: 'about-us.html', label: 'About Us' },
  { value: 'our-mission.html', label: 'Our Mission' },
  { value: 'academics.html', label: 'Academics' },
  { value: 'admissions.html', label: 'Admissions' },
  { value: 'admission-status.html', label: 'Application status' },
  { value: 'life-at-cms.html', label: 'Life at CMS' },
  { value: 'news.html', label: 'News' },
  { value: 'contact.html', label: 'Contact Us' },
  { value: 'careers.html', label: 'Careers' },
];

const DEVICE_META: Record<Device, { label: string; Icon: typeof Monitor }> = {
  desktop: { label: 'Desktop', Icon: Monitor },
  tablet: { label: 'Tablet', Icon: Tablet },
  mobile: { label: 'Mobile', Icon: Smartphone },
};

interface Props {
  selection: FrameSelection | null;
  node: NodeStyle | undefined;
  device: Device;
  anchors: Array<{ id: string; label: string }>;
  onStyle: (patch: StyleProps, coalesceKey: string) => void;
  onAction: (a: InspectorAction) => void;
  onSelectPath: (path: string) => void;
  onSetAlt: (alt: string) => void;
  onSetLink: (href: string, newTab: boolean) => void;
  onSetAnchor: (id: string) => string | null;
  onToggleHidden: (device: Device, hidden: boolean) => void;
}

export function InspectorPanel(props: Props) {
  const { selection: sel } = props;
  if (!sel) return <EmptyInspector />;
  // Keyed by position only: an element gets its data-cms-id on the first style change, and remounting then
  // would drop focus from the field being typed in.
  return <ElementInspector key={sel.path} {...props} selection={sel} />;
}

function EmptyInspector() {
  return (
    <div className="space-y-4 p-4 text-[11.5px] leading-relaxed text-slate-400">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
        <MousePointerClick className="h-4 w-4 text-cyan-400" /> Select something to style it
      </div>
      <ul className="space-y-2">
        <li>
          <b className="text-slate-200">Click</b> any element on the page to select it. <b className="text-slate-200">Esc</b> selects its parent.
        </li>
        <li>
          <b className="text-slate-200">Double-click</b> text to type over it.
        </li>
        <li>
          <b className="text-slate-200">Drag</b> elements from the left onto the page.
        </li>
        <li>
          Switch to <b className="text-slate-200">Tablet</b> or <b className="text-slate-200">Mobile</b> to set styles just for that screen size.
        </li>
        <li>
          <b className="text-slate-200">Ctrl+Z / Ctrl+Y</b> undo and redo, <b className="text-slate-200">Ctrl+S</b> saves a draft, <b className="text-slate-200">Ctrl+D</b> duplicates.
        </li>
      </ul>
      <p className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5 text-[11px] text-slate-500">
        The header, menu and footer are shared by every page and are not edited here. News and gallery lists fill in automatically.
      </p>
    </div>
  );
}

function ElementInspector({ selection: sel, node, device, anchors, onStyle, onAction, onSelectPath, onSetAlt, onSetLink, onSetAnchor, onToggleHidden }: Props & { selection: FrameSelection }) {
  const own = (k: StyleKey) => node?.[device]?.[k] ?? '';
  const inherited = (k: StyleKey) => {
    if (device === 'desktop') return '';
    const up: Device = device === 'mobile' ? 'tablet' : 'desktop';
    return effective(node, up, k).value || '';
  };
  const ph = (k: StyleKey, computedKey?: string) => inherited(k) || (computedKey ? sel.computed[computedKey] || '' : '');
  const set = (k: StyleKey, v: string) => {
    if (v !== '' && !isValid(k, v)) return;
    onStyle({ [k]: v }, `${sel.cmsId || sel.path}:${device}:${k}`);
  };
  const reset = (k: StyleKey) => () => set(k, '');
  const lengthField = (k: StyleKey, label: string, computedKey?: string, allowAuto = true) => (
    <Field label={label} overridden={own(k) !== ''} onReset={reset(k)}>
      <SmartInput
        value={own(k)}
        placeholder={ph(k, computedKey)}
        ariaLabel={label}
        parse={(raw) => {
          const v = normalizeLength(raw, allowAuto);
          return v === null || (v !== '' && !isValid(k, v)) ? null : v;
        }}
        onCommit={(v) => set(k, v)}
      />
    </Field>
  );

  const display = (own('display') || inherited('display') || sel.computed.display || 'block') as string;
  const isFlex = display.includes('flex');
  const isGrid = display.includes('grid');
  const textual = !sel.isImage && !['hr', 'img', 'svg', 'iframe', 'video'].includes(sel.tag);
  const bgType = own('bg-image') || inherited('bg-image') ? 'image' : own('bg-gradient') || inherited('bg-gradient') ? 'gradient' : 'color';
  const [bgMode, setBgMode] = useState<'color' | 'gradient' | 'image'>(bgType);
  const DIcon = DEVICE_META[device].Icon;

  return (
    <div className="pb-10">
      {/* header */}
      <div className="sticky top-0 z-10 space-y-2 border-b border-white/[0.06] bg-[#0B1220]/95 px-3.5 py-3 backdrop-blur">
        <nav className="flex flex-wrap items-center gap-0.5 text-[10px] text-slate-500" aria-label="Element path">
          {sel.breadcrumb.map((c, i) => (
            <span key={c.path} className="flex items-center gap-0.5">
              {i > 0 && <ChevronRight className="h-3 w-3" />}
              <button type="button" onClick={() => onSelectPath(c.path)} className={`rounded px-1 hover:bg-white/10 hover:text-slate-200 ${c.path === sel.path ? 'text-cyan-300' : ''}`}>
                {c.label}
              </button>
            </span>
          ))}
        </nav>
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 truncate text-[13px] font-semibold text-slate-100" title={sel.label}>
            {sel.label}
          </p>
          {sel.locked && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/5 px-2 py-0.5 text-[10px] text-slate-400">
              <Lock className="h-3 w-3" /> Auto-filled
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {(
            [
              ['parent', 'Select parent', ChevronRight, false],
              ['up', 'Move up', ArrowUp, !sel.canMoveUp],
              ['down', 'Move down', ArrowDown, !sel.canMoveDown],
              ['dup', 'Duplicate (Ctrl+D)', Copy, false],
            ] as const
          ).map(([a, label, Icon, disabled]) => (
            <button key={a} type="button" title={label} aria-label={label} disabled={disabled || (a === 'parent' && sel.breadcrumb.length < 2)} onClick={() => onAction(a)} className={`${ui.btn} px-2`}>
              <Icon className={`h-3.5 w-3.5 ${a === 'parent' ? '-rotate-90' : ''}`} />
            </button>
          ))}
          <button type="button" title="Delete (Del)" aria-label="Delete" onClick={() => onAction('del')} className={`${ui.btn} ml-auto px-2 hover:border-rose-400/60 hover:bg-rose-500/15 hover:text-rose-200`}>
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[10.5px] ${device === 'desktop' ? 'bg-white/[0.04] text-slate-400' : 'bg-violet-500/15 text-violet-200'}`}>
          <DIcon className="h-3.5 w-3.5 shrink-0" />
          {device === 'desktop' ? 'Styling for all screens (Desktop is the base).' : `Styling for ${DEVICE_META[device].label} only. Other sizes keep their look.`}
        </div>
      </div>

      {/* content */}
      {sel.isText && (
        <Group title="Text">
          <p className="text-[10.5px] text-slate-500">{sel.editing ? 'Select words, then:' : 'Double-click the text on the page to type.'}</p>
          <div className="flex gap-1.5">
            {(
              [
                ['bold', Bold, 'Bold'],
                ['italic', Italic, 'Italic'],
                ['removeFormat', Eraser, 'Clear formatting'],
              ] as const
            ).map(([a, Icon, label]) => (
              <button key={a} type="button" title={label} aria-label={label} disabled={!sel.editing} onMouseDown={(e) => e.preventDefault()} onClick={() => onAction(a)} className={`${ui.btn} px-2.5`}>
                <Icon className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>
        </Group>
      )}

      {sel.isImage && (
        <Group title="Image">
          <div className="overflow-hidden rounded-lg border border-white/10 bg-black/30">
            <img src={sel.src} alt="" className="max-h-36 w-full object-contain" />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button type="button" onClick={() => onAction('replaceImage')} className={`${ui.btn} border-cyan-400/40 bg-cyan-400/15 text-cyan-200`}>
              <ImageIcon className="h-3.5 w-3.5" /> Replace
            </button>
            <button type="button" onClick={() => onAction('cropImage')} className={ui.btn}>
              <Crop className="h-3.5 w-3.5" /> Crop
            </button>
          </div>
          <Field label="Description (screen readers & Google)">
            <SmartInput value={sel.alt || ''} placeholder="e.g. Students in the science lab" parse={(r) => r.slice(0, 200)} onCommit={onSetAlt} ariaLabel="Image description" />
          </Field>
        </Group>
      )}

      {sel.href !== null && <LinkGroup href={sel.href} newTab={sel.newTab} anchors={anchors} onSetLink={onSetLink} />}

      {/* layout */}
      {!sel.isImage && sel.tag !== 'hr' && (
        <Group title="Layout">
          <Field label="Display" overridden={own('display') !== ''} onReset={reset('display')}>
            <Segmented
              value={(own('display') || undefined) as 'block' | 'flex' | 'grid' | undefined}
              ariaLabel="Display"
              onChange={(v) => set('display', v)}
              options={[
                { value: 'block', label: 'Block' },
                { value: 'flex', label: 'Flex' },
                { value: 'grid', label: 'Grid' },
              ]}
            />
          </Field>
          {isFlex && (
            <>
              <Field label="Direction" overridden={own('flex-direction') !== ''} onReset={reset('flex-direction')}>
                <Segmented
                  value={(own('flex-direction') || undefined) as 'row' | 'column' | undefined}
                  onChange={(v) => set('flex-direction', v)}
                  options={[
                    { value: 'row', label: 'Row →' },
                    { value: 'column', label: 'Column ↓' },
                  ]}
                />
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Justify" overridden={own('justify-content') !== ''} onReset={reset('justify-content')}>
                  <Select
                    value={own('justify-content')}
                    onChange={(v) => set('justify-content', v)}
                    options={['flex-start', 'center', 'flex-end', 'space-between', 'space-around', 'space-evenly'].map((v) => ({ value: v, label: v.replace('flex-', '') }))}
                  />
                </Field>
                <Field label="Align" overridden={own('align-items') !== ''} onReset={reset('align-items')}>
                  <Select
                    value={own('align-items')}
                    onChange={(v) => set('align-items', v)}
                    options={['stretch', 'flex-start', 'center', 'flex-end', 'baseline'].map((v) => ({ value: v, label: v.replace('flex-', '') }))}
                  />
                </Field>
              </div>
              <Field label="Wrap" overridden={own('flex-wrap') !== ''} onReset={reset('flex-wrap')}>
                <Segmented value={(own('flex-wrap') || undefined) as 'nowrap' | 'wrap' | undefined} onChange={(v) => set('flex-wrap', v)} options={[{ value: 'nowrap', label: 'One line' }, { value: 'wrap', label: 'Wrap' }]} />
              </Field>
            </>
          )}
          {isGrid && (
            <Field label="Columns" overridden={own('grid-columns') !== ''} onReset={reset('grid-columns')}>
              <Segmented
                value={(own('grid-columns') || undefined) as string | undefined}
                onChange={(v) => set('grid-columns', v)}
                options={['1', '2', '3', '4', '5', '6'].map((n) => ({ value: n, label: n }))}
              />
            </Field>
          )}
          {(isFlex || isGrid) && lengthField('gap', 'Gap between items', 'gap', false)}
        </Group>
      )}

      <Group title="Size">
        <div className="grid grid-cols-2 gap-2">
          {lengthField('width', 'Width', 'width')}
          {lengthField('max-width', 'Max width', undefined, false)}
          {lengthField('height', 'Height', 'height')}
          {lengthField('min-height', 'Min height', undefined, false)}
        </div>
      </Group>

      <Group title="Spacing">
        <BoxModel own={own} ph={ph} set={set} tag={sel.tag} />
      </Group>

      {textual && (
        <Group title="Typography">
          <Field label="Font" overridden={own('font-family') !== ''} onReset={reset('font-family')}>
            <Select value={own('font-family')} onChange={(v) => set('font-family', v)} placeholder="Site default" options={Object.entries(FONT_STACKS).map(([value, f]) => ({ value, label: f.label }))} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            {lengthField('font-size', 'Size', 'font-size', false)}
            <Field label="Weight" overridden={own('font-weight') !== ''} onReset={reset('font-weight')}>
              <Select
                value={own('font-weight')}
                onChange={(v) => set('font-weight', v)}
                placeholder={sel.computed['font-weight'] || 'Default'}
                options={[
                  ['300', 'Light'],
                  ['400', 'Regular'],
                  ['500', 'Medium'],
                  ['600', 'Semibold'],
                  ['700', 'Bold'],
                  ['800', 'Extra bold'],
                ].map(([value, label]) => ({ value, label: `${value} · ${label}` }))}
              />
            </Field>
            <Field label="Line height" overridden={own('line-height') !== ''} onReset={reset('line-height')}>
              <SmartInput value={own('line-height')} placeholder={ph('line-height', 'line-height')} parse={(r) => (r.trim() === '' ? '' : isValid('line-height', r.trim()) ? r.trim() : null)} onCommit={(v) => set('line-height', v)} ariaLabel="Line height" />
            </Field>
            <Field label="Letter spacing" overridden={own('letter-spacing') !== ''} onReset={reset('letter-spacing')}>
              <SmartInput
                value={own('letter-spacing')}
                placeholder={ph('letter-spacing', 'letter-spacing')}
                parse={(r) => {
                  const s = r.trim();
                  if (!s) return '';
                  const v = /^-?\d+(\.\d+)?$/.test(s) ? `${s}px` : s;
                  return isValid('letter-spacing', v) ? v : null;
                }}
                onCommit={(v) => set('letter-spacing', v)}
                ariaLabel="Letter spacing"
              />
            </Field>
          </div>
          <Field label="Text colour" overridden={own('color') !== ''} onReset={reset('color')}>
            <ColorInput value={own('color')} placeholder={ph('color', 'color')} onChange={(v) => set('color', v)} ariaLabel="Text colour" />
          </Field>
          <Field label="Align" overridden={own('text-align') !== ''} onReset={reset('text-align')}>
            <Segmented
              value={(own('text-align') || undefined) as 'left' | 'center' | 'right' | 'justify' | undefined}
              onChange={(v) => set('text-align', v)}
              options={[
                { value: 'left', label: <AlignLeft className="h-3.5 w-3.5" />, title: 'Left' },
                { value: 'center', label: <AlignCenter className="h-3.5 w-3.5" />, title: 'Centre' },
                { value: 'right', label: <AlignRight className="h-3.5 w-3.5" />, title: 'Right' },
                { value: 'justify', label: <AlignJustify className="h-3.5 w-3.5" />, title: 'Justify' },
              ]}
            />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Case" overridden={own('text-transform') !== ''} onReset={reset('text-transform')}>
              <Select value={own('text-transform')} onChange={(v) => set('text-transform', v)} options={[{ value: 'none', label: 'As typed' }, { value: 'uppercase', label: 'UPPERCASE' }, { value: 'lowercase', label: 'lowercase' }, { value: 'capitalize', label: 'Capitalised' }]} />
            </Field>
            <Field label="Style" overridden={own('font-style') !== ''} onReset={reset('font-style')}>
              <Select value={own('font-style')} onChange={(v) => set('font-style', v)} options={[{ value: 'normal', label: 'Normal' }, { value: 'italic', label: 'Italic' }]} />
            </Field>
          </div>
        </Group>
      )}

      <Group title="Background" defaultOpen={!sel.isImage}>
        <Segmented
          value={bgMode}
          onChange={(v) => setBgMode(v)}
          options={[
            { value: 'color', label: 'Colour' },
            { value: 'gradient', label: 'Gradient' },
            { value: 'image', label: 'Image' },
          ]}
        />
        {bgMode === 'color' && (
          <Field label="Background colour" overridden={own('background-color') !== ''} onReset={reset('background-color')}>
            <ColorInput value={own('background-color')} placeholder={ph('background-color', 'background-color')} onChange={(v) => set('background-color', v)} ariaLabel="Background colour" />
          </Field>
        )}
        {bgMode === 'gradient' && <GradientEditor value={own('bg-gradient') || inherited('bg-gradient')} overridden={own('bg-gradient') !== ''} onChange={(v) => onStyle({ 'bg-gradient': v, 'bg-image': '' }, `${sel.cmsId}:${device}:grad`)} />}
        {bgMode === 'image' && (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div
                className="h-12 w-16 shrink-0 rounded-md border border-white/10 bg-black/30 bg-cover bg-center"
                style={own('bg-image') || inherited('bg-image') ? { backgroundImage: `url("${(own('bg-image') || inherited('bg-image')).replace(/^assets\//, '/assets/')}")` } : undefined}
              />
              <div className="flex flex-1 flex-col gap-1">
                <button type="button" onClick={() => onAction('pickBgImage')} className={ui.btn}>
                  <ImageIcon className="h-3.5 w-3.5" /> {own('bg-image') ? 'Change image' : 'Choose image'}
                </button>
                {own('bg-image') && (
                  <button type="button" onClick={() => onStyle({ 'bg-image': '', 'bg-overlay': '' }, `${sel.cmsId}:${device}:bgimg`)} className="text-[10.5px] text-slate-500 hover:text-rose-300">
                    Remove image
                  </button>
                )}
              </div>
            </div>
            <Field label="Colour overlay (makes text readable)" overridden={own('bg-overlay') !== ''} onReset={reset('bg-overlay')}>
              <ColorInput value={own('bg-overlay')} placeholder="rgba(15,35,65,.55)" onChange={(v) => set('bg-overlay', v)} ariaLabel="Overlay colour" />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Fit" overridden={own('background-size') !== ''} onReset={reset('background-size')}>
                <Select value={own('background-size')} onChange={(v) => set('background-size', v)} placeholder="Cover" options={[{ value: 'cover', label: 'Cover' }, { value: 'contain', label: 'Contain' }, { value: 'auto', label: 'Actual size' }]} />
              </Field>
              <Field label="Focus" overridden={own('background-position') !== ''} onReset={reset('background-position')}>
                <Select value={own('background-position')} onChange={(v) => set('background-position', v)} placeholder="Centre" options={['center', 'top', 'bottom', 'left', 'right'].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }))} />
              </Field>
            </div>
          </div>
        )}
      </Group>

      <Group title="Border" defaultOpen={false}>
        <div className="grid grid-cols-2 gap-2">
          {lengthField('border-width', 'Width', 'border-width', false)}
          <Field label="Style" overridden={own('border-style') !== ''} onReset={reset('border-style')}>
            <Select value={own('border-style')} onChange={(v) => set('border-style', v)} options={['none', 'solid', 'dashed', 'dotted', 'double'].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }))} />
          </Field>
        </div>
        <Field label="Colour" overridden={own('border-color') !== ''} onReset={reset('border-color')}>
          <ColorInput value={own('border-color')} placeholder={inherited('border-color')} onChange={(v) => set('border-color', v)} ariaLabel="Border colour" />
        </Field>
        {lengthField('border-radius', 'Corner radius', 'border-radius', false)}
      </Group>

      <Group title="Effects" defaultOpen={false}>
        <Field label="Shadow" overridden={own('shadow') !== ''} onReset={reset('shadow')}>
          <Segmented value={(own('shadow') || undefined) as string | undefined} onChange={(v) => set('shadow', v)} options={Object.entries(SHADOWS).map(([value, s]) => ({ value, label: s.label }))} />
        </Field>
        <Field label="Opacity" overridden={own('opacity') !== ''} onReset={reset('opacity')}>
          <Slider
            value={Number(own('opacity') || inherited('opacity') || sel.computed.opacity || 1)}
            min={0}
            max={1}
            step={0.05}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => set('opacity', v >= 1 ? '1' : v <= 0 ? '0' : String(Math.round(v * 100) / 100))}
            ariaLabel="Opacity"
          />
        </Field>
        <Field label="Glass blur" overridden={own('blur') !== ''} onReset={reset('blur')} hint="Blurs what is behind the element. Use with a see-through background colour.">
          <Slider value={Number(own('blur') || inherited('blur') || 0)} min={0} max={40} step={1} format={(v) => `${v}px`} onChange={(v) => set('blur', v ? String(v) : '')} ariaLabel="Glass blur" />
        </Field>
      </Group>

      <Group title="Visibility">
        <p className="text-[10.5px] text-slate-500">Hide this element on some screen sizes. Hidden elements show faded here.</p>
        <div className="grid grid-cols-3 gap-1.5">
          {DEVICES.map((d) => {
            const hidden = isHiddenOn(node, d);
            const { Icon, label } = DEVICE_META[d];
            return (
              <button
                key={d}
                type="button"
                onClick={() => onToggleHidden(d, !hidden)}
                aria-pressed={!hidden}
                className={`flex flex-col items-center gap-1 rounded-lg border px-1 py-2 text-[10px] font-semibold ${
                  hidden ? 'border-pink-400/40 bg-pink-500/10 text-pink-200' : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-cyan-400/40'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
                <span className="flex items-center gap-0.5 font-normal">{hidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}{hidden ? 'Hidden' : 'Shown'}</span>
              </button>
            );
          })}
        </div>
      </Group>

      <AnchorGroup elementId={sel.elementId} editable={sel.idEditable} onSetAnchor={onSetAnchor} />
    </div>
  );
}

function BoxModel({ own, ph, set, tag }: { own: (k: StyleKey) => string; ph: (k: StyleKey, c?: string) => string; set: (k: StyleKey, v: string) => void; tag: string }) {
  const box = (k: StyleKey, allowAuto: boolean) => (
    <SmartInput
      value={own(k)}
      placeholder={(ph(k, k) || '').replace(/px$/, '')}
      ariaLabel={k.replace('-', ' ')}
      parse={(raw) => {
        const v = normalizeLength(raw, allowAuto);
        return v === null || (v !== '' && !isValid(k, v)) ? null : v;
      }}
      onCommit={(v) => set(k, v)}
      className={`!w-14 !px-1 text-center ${own(k) ? '!border-cyan-400/50 !text-cyan-100' : ''}`}
    />
  );
  return (
    <div className="space-y-1">
      <div className="relative rounded-xl border border-dashed border-amber-400/40 bg-amber-400/[0.04] p-2">
        <span className="absolute left-2 top-1 text-[9px] font-semibold uppercase tracking-wider text-amber-300/80">Margin</span>
        <div className="flex justify-center">{box('margin-top', true)}</div>
        <div className="my-1 flex items-center gap-1">
          {box('margin-left', true)}
          <div className="relative flex-1 rounded-lg border border-emerald-400/40 bg-emerald-400/[0.05] p-1.5">
            <span className="absolute left-1.5 top-0.5 text-[9px] font-semibold uppercase tracking-wider text-emerald-300/80">Padding</span>
            <div className="flex justify-center pt-2">{box('padding-top', false)}</div>
            <div className="my-1 flex items-center justify-between gap-1">
              {box('padding-left', false)}
              <span className="rounded bg-white/5 px-1.5 py-1 text-[9.5px] font-mono text-slate-400">{tag}</span>
              {box('padding-right', false)}
            </div>
            <div className="flex justify-center">{box('padding-bottom', false)}</div>
          </div>
          {box('margin-right', true)}
        </div>
        <div className="flex justify-center">{box('margin-bottom', true)}</div>
      </div>
      <p className="text-[10px] text-slate-500">Numbers are pixels. You can also type rem, %, or auto (margins).</p>
    </div>
  );
}

function GradientEditor({ value, overridden, onChange }: { value: string; overridden: boolean; onChange: (v: string) => void }) {
  const [angle, from, to] = value ? value.split('|') : ['135', '#1E3A5F', '#0F2341'];
  const emit = (a: string, f: string, t: string) => {
    const v = `${a}|${f}|${t}`;
    if (isValid('bg-gradient', v)) onChange(v);
  };
  return (
    <div className="space-y-2">
      <div className="h-10 rounded-lg border border-white/10" style={{ backgroundImage: `linear-gradient(${angle}deg, ${from}, ${to})` }} />
      <div className="grid grid-cols-2 gap-2">
        <Field label="From">
          <ColorInput value={from} onChange={(v) => v && v !== 'transparent' && emit(angle, v, to)} ariaLabel="Gradient start" />
        </Field>
        <Field label="To">
          <ColorInput value={to} onChange={(v) => v && v !== 'transparent' && emit(angle, from, v)} ariaLabel="Gradient end" />
        </Field>
      </div>
      <Field label="Angle">
        <Slider value={Number(angle)} min={0} max={360} step={5} format={(v) => `${v}°`} onChange={(v) => emit(String(v), from, to)} ariaLabel="Gradient angle" />
      </Field>
      {overridden && (
        <button type="button" onClick={() => onChange('')} className="text-[10.5px] text-slate-500 hover:text-rose-300">
          Remove gradient
        </button>
      )}
    </div>
  );
}

function linkMode(href: string): 'page' | 'section' | 'url' | 'phone' | 'email' {
  if (href.startsWith('#')) return 'section';
  if (href.startsWith('tel:')) return 'phone';
  if (href.startsWith('mailto:')) return 'email';
  if (/^https?:\/\//i.test(href)) return 'url';
  return 'page';
}

function LinkGroup({ href, newTab, anchors, onSetLink }: { href: string; newTab: boolean; anchors: Array<{ id: string; label: string }>; onSetLink: (href: string, newTab: boolean) => void }) {
  const [mode, setMode] = useState(linkMode(href));
  useEffect(() => setMode(linkMode(href)), [href]);
  const strip = (h: string) => h.replace(/^(tel:|mailto:|#)/, '');
  return (
    <Group title="Link / action">
      <Segmented
        value={mode}
        onChange={setMode}
        options={[
          { value: 'page', label: 'Page' },
          { value: 'section', label: 'Scroll' },
          { value: 'url', label: 'Web' },
          { value: 'phone', label: 'Call' },
          { value: 'email', label: 'Email' },
        ]}
      />
      {mode === 'page' && (
        <Select
          value={SITE_PAGES.some((p) => p.value === href.split('#')[0]) ? href.split('#')[0] : ''}
          onChange={(v) => v && onSetLink(v, newTab)}
          placeholder="Choose a page…"
          options={SITE_PAGES}
          ariaLabel="Page"
        />
      )}
      {mode === 'section' && (
        <>
          <Select value={href.startsWith('#') ? href.slice(1) : ''} onChange={(v) => v && onSetLink(`#${v}`, false)} placeholder="Choose a part of this page…" options={anchors.map((a) => ({ value: a.id, label: `${a.label} (#${a.id})` }))} ariaLabel="Section" />
          <p className="text-[10px] text-slate-500">To add a target, select a section and give it a name under “Anchor name”. The page scrolls smoothly to it.</p>
        </>
      )}
      {(mode === 'url' || mode === 'phone' || mode === 'email') && (
        <SmartInput
          value={linkMode(href) === mode ? strip(href) : ''}
          placeholder={mode === 'url' ? 'https://…' : mode === 'phone' ? '+91 77829 54214' : 'office@example.com'}
          ariaLabel="Link address"
          parse={(raw) => {
            const s = raw.trim();
            if (!s) return null;
            if (mode === 'url') return /^https?:\/\/[^\s"'<>]+$/i.test(s) ? s : null;
            if (mode === 'phone') return /^[+\d][\d\s-]{5,20}$/.test(s) ? `tel:${s.replace(/[\s-]/g, '')}` : null;
            return /^[^\s@"'<>]+@[^\s@"'<>]+\.[a-z]{2,}$/i.test(s) ? `mailto:${s}` : null;
          }}
          onCommit={(v) => onSetLink(v, mode === 'url' ? newTab : false)}
        />
      )}
      {(mode === 'page' || mode === 'url') && (
        <label className="flex items-center gap-2 text-[11px] text-slate-300">
          <input type="checkbox" checked={newTab} onChange={(e) => onSetLink(href, e.target.checked)} className="h-3.5 w-3.5 rounded accent-cyan-400" />
          Open in a new tab
        </label>
      )}
      <p className="truncate rounded bg-black/30 px-2 py-1 font-mono text-[10px] text-slate-500" title={href}>
        {href || '(no link)'}
      </p>
    </Group>
  );
}

function AnchorGroup({ elementId, editable, onSetAnchor }: { elementId: string | null; editable: boolean; onSetAnchor: (id: string) => string | null }) {
  const [error, setError] = useState('');
  return (
    <Group title="Anchor name" defaultOpen={false}>
      {editable ? (
        <>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-slate-500">#</span>
            <SmartInput
              value={elementId || ''}
              placeholder="e.g. facilities"
              ariaLabel="Anchor name"
              parse={(r) => r}
              onCommit={(v) => setError(onSetAnchor(v) || '')}
            />
            {elementId && (
              <button type="button" onClick={() => setError(onSetAnchor('') || '')} aria-label="Remove anchor name" className="rounded p-1 text-slate-500 hover:bg-white/10 hover:text-slate-200">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          {error ? <p className="text-[10.5px] text-rose-300">{error}</p> : <p className="text-[10px] text-slate-500">Buttons and links can then scroll to this element.</p>}
        </>
      ) : (
        <p className="text-[10.5px] text-slate-500">
          This element is named <span className="font-mono text-slate-300">#{elementId}</span> by the site, so links can already scroll to it. The name cannot be changed here.
        </p>
      )}
    </Group>
  );
}
