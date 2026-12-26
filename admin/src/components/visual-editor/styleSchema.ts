/**
 * Styling Studio — style data model.
 *
 * Styles are NOT stored as free CSS. Each styled element carries a stable `data-cms-id`, and the page keeps a
 * map  id -> { desktop, tablet, mobile }  of whitelisted properties. The map is validated (here and again on
 * the server, see server/page-styles.js — keep the two in step) and compiled into one <style> block:
 *
 *   desktop  -> base rules
 *   tablet   -> @media (max-width: 1024px)
 *   mobile   -> @media (max-width: 640px)
 *   hidden   -> per screen size only (exact ranges), never inherited
 *
 * Every declaration is !important so it wins over the site stylesheet; later breakpoints override earlier ones.
 */

export type Device = 'desktop' | 'tablet' | 'mobile';
export const DEVICES: Device[] = ['desktop', 'tablet', 'mobile'];
export const MEDIA: Record<Device, string | null> = { desktop: null, tablet: '(max-width: 1024px)', mobile: '(max-width: 640px)' };
/** "hidden" is per screen size (not inherited): hiding on Mobile never hides on Desktop, and the reverse. */
export const EXACT_MEDIA: Record<Device, string> = {
  desktop: '(min-width: 1025px)',
  tablet: '(min-width: 641px) and (max-width: 1024px)',
  mobile: '(max-width: 640px)',
};

export type StyleProps = Partial<Record<StyleKey, string>>;
export type NodeStyle = Partial<Record<Device, StyleProps>>;
export type PageStyles = Record<string, NodeStyle>;

const LENGTH = /^(\d{1,4}(\.\d{1,3})?(px|rem|em|%|vh|vw)|0|auto)$/;
const MARGIN = /^(-?\d{1,4}(\.\d{1,3})?(px|rem|em|%|vh|vw)|0|auto)$/;
const LENGTH_NO_AUTO = /^(\d{1,4}(\.\d{1,3})?(px|rem|em|%|vh|vw)|0)$/;
const COLOR = /^(#[0-9a-fA-F]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d{1,3})\s*)?\)|transparent)$/;
const URL_SAFE = /^(\/uploads\/|assets\/|https:\/\/)[A-Za-z0-9._~\-/%:?=&+]{1,400}$/;
const enumOf = (...v: string[]) => new RegExp(`^(${v.join('|')})$`);

export const FONT_STACKS: Record<string, { label: string; css: string }> = {
  serif: { label: 'Cormorant Garamond (site headings)', css: `"Cormorant Garamond", "Playfair Display", Georgia, serif` },
  sans: { label: 'Inter (site text)', css: `"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif` },
  georgia: { label: 'Georgia', css: `Georgia, "Times New Roman", serif` },
  system: { label: 'System UI', css: `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` },
  mono: { label: 'Monospace', css: `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` },
};

export const SHADOWS: Record<string, { label: string; css: string }> = {
  none: { label: 'None', css: 'none' },
  sm: { label: 'Soft', css: '0 1px 3px rgba(15,23,42,.12), 0 1px 2px rgba(15,23,42,.08)' },
  md: { label: 'Medium', css: '0 8px 24px rgba(15,23,42,.12)' },
  lg: { label: 'Large', css: '0 18px 48px rgba(15,23,42,.18)' },
  glow: { label: 'Gold glow', css: '0 0 0 1px rgba(212,175,55,.35), 0 10px 30px rgba(212,175,55,.25)' },
};

/** Whitelist: property -> validator. Keys that are not real CSS properties are compiled specially. */
export const STYLE_RULES = {
  // layout
  display: enumOf('block', 'flex', 'grid', 'inline-block', 'inline-flex'),
  'flex-direction': enumOf('row', 'column', 'row-reverse', 'column-reverse'),
  'flex-wrap': enumOf('nowrap', 'wrap'),
  'justify-content': enumOf('flex-start', 'center', 'flex-end', 'space-between', 'space-around', 'space-evenly'),
  'align-items': enumOf('stretch', 'flex-start', 'center', 'flex-end', 'baseline'),
  gap: LENGTH_NO_AUTO,
  'grid-columns': /^[1-6]$/, // virtual: grid-template-columns: repeat(n, minmax(0,1fr))
  // size
  width: LENGTH,
  'max-width': LENGTH_NO_AUTO,
  height: LENGTH,
  'min-height': LENGTH_NO_AUTO,
  // spacing
  'padding-top': LENGTH_NO_AUTO,
  'padding-right': LENGTH_NO_AUTO,
  'padding-bottom': LENGTH_NO_AUTO,
  'padding-left': LENGTH_NO_AUTO,
  'margin-top': MARGIN,
  'margin-right': MARGIN,
  'margin-bottom': MARGIN,
  'margin-left': MARGIN,
  // typography
  'font-family': new RegExp(`^(${Object.keys(FONT_STACKS).join('|')})$`), // virtual: named stacks only
  'font-size': LENGTH_NO_AUTO,
  'font-weight': enumOf('300', '400', '500', '600', '700', '800'),
  'font-style': enumOf('normal', 'italic'),
  'line-height': /^(\d(\.\d{1,2})?|\d{1,3}(px|rem|em|%))$/,
  'letter-spacing': /^(-?\d{1,2}(\.\d{1,3})?(px|em|rem)|0|normal)$/,
  color: COLOR,
  'text-align': enumOf('left', 'center', 'right', 'justify'),
  'text-transform': enumOf('none', 'uppercase', 'lowercase', 'capitalize'),
  // background
  'background-color': COLOR,
  'bg-gradient': /^\d{1,3}\|(#[0-9a-fA-F]{3,8}|rgba?\([\d\s.,]+\))\|(#[0-9a-fA-F]{3,8}|rgba?\([\d\s.,]+\))$/, // virtual: "angle|from|to"
  'bg-image': URL_SAFE, // virtual
  'bg-overlay': COLOR, // virtual (with bg-image)
  'background-size': enumOf('cover', 'contain', 'auto'),
  'background-position': enumOf('center', 'top', 'bottom', 'left', 'right'),
  // border
  'border-width': LENGTH_NO_AUTO,
  'border-style': enumOf('none', 'solid', 'dashed', 'dotted', 'double'),
  'border-color': COLOR,
  'border-radius': LENGTH_NO_AUTO,
  // effects
  shadow: new RegExp(`^(${Object.keys(SHADOWS).join('|')})$`), // virtual
  opacity: /^(0|1|0?\.\d{1,2})$/,
  blur: /^\d{1,2}$/, // virtual: backdrop-filter: blur(Npx)
  // visibility
  hidden: /^1$/, // virtual: display:none
} as const;

export type StyleKey = keyof typeof STYLE_RULES;
export const CMS_ID = /^[a-z][a-z0-9-]{1,23}$/;
const MAX_NODES = 3000;

export function isValid(key: string, value: string): boolean {
  const rule = (STYLE_RULES as Record<string, RegExp>)[key];
  return Boolean(rule && typeof value === 'string' && rule.test(value.trim()));
}

/** Drop anything not on the whitelist. */
export function cleanStyles(input: unknown): PageStyles {
  const out: PageStyles = {};
  if (!input || typeof input !== 'object') return out;
  let n = 0;
  for (const [id, node] of Object.entries(input as Record<string, unknown>)) {
    if (n >= MAX_NODES || !CMS_ID.test(id) || !node || typeof node !== 'object') continue;
    const clean: NodeStyle = {};
    for (const d of DEVICES) {
      const props = (node as Record<string, unknown>)[d];
      if (!props || typeof props !== 'object') continue;
      const p: StyleProps = {};
      for (const [k, v] of Object.entries(props as Record<string, unknown>)) {
        if (typeof v === 'string' && isValid(k, v)) p[k as StyleKey] = v.trim();
      }
      if (Object.keys(p).length) clean[d] = p;
    }
    if (Object.keys(clean).length) {
      out[id] = clean;
      n++;
    }
  }
  return out;
}

function declarations(p: StyleProps): string[] {
  const out: string[] = [];
  const add = (prop: string, value: string) => out.push(`${prop}:${value} !important`);
  for (const [k, raw] of Object.entries(p) as Array<[StyleKey, string]>) {
    const v = raw;
    switch (k) {
      case 'grid-columns':
        add('grid-template-columns', `repeat(${v},minmax(0,1fr))`);
        break;
      case 'font-family':
        add('font-family', FONT_STACKS[v].css);
        break;
      case 'bg-gradient': {
        const [angle, from, to] = v.split('|');
        add('background-image', `linear-gradient(${angle}deg,${from},${to})`);
        break;
      }
      case 'bg-image': {
        const overlay = p['bg-overlay'];
        add('background-image', overlay ? `linear-gradient(${overlay},${overlay}),url("${v}")` : `url("${v}")`);
        if (!p['background-size']) add('background-size', 'cover');
        if (!p['background-position']) add('background-position', 'center');
        break;
      }
      case 'bg-overlay':
        break; // used with bg-image
      case 'shadow':
        add('box-shadow', SHADOWS[v].css);
        break;
      case 'blur':
        add('-webkit-backdrop-filter', `blur(${v}px)`);
        add('backdrop-filter', `blur(${v}px)`);
        break;
      case 'hidden':
        break; // compiled separately, per screen size
      default:
        add(k, v);
    }
  }
  return out;
}

/**
 * Compile styles to CSS. `editor` shows hidden elements faded instead of removing them, so they stay selectable.
 * Order: all desktop rules, then tablet, then mobile, so smaller screens override larger ones.
 */
export function compileCss(styles: PageStyles, editor = false): string {
  const clean = cleanStyles(styles);
  let css = '';
  for (const d of DEVICES) {
    let block = '';
    for (const [id, node] of Object.entries(clean)) {
      const p = node[d];
      if (!p) continue;
      const decl = declarations(p);
      if (decl.length) block += `[data-cms-id="${id}"]{${decl.join(';')}}\n`;
    }
    if (!block) continue;
    css += MEDIA[d] ? `@media ${MEDIA[d]}{\n${block}}\n` : block;
  }
  for (const d of DEVICES) {
    const ids = Object.entries(clean).filter(([, node]) => node[d]?.hidden === '1').map(([id]) => `[data-cms-id="${id}"]`);
    if (!ids.length) continue;
    const decl = editor ? 'opacity:.28 !important;outline:2px dashed #f472b6 !important' : 'display:none !important';
    css += `@media ${EXACT_MEDIA[d]}{\n${ids.join(',')}{${decl}}\n}\n`;
  }
  return css;
}

/** Hidden on exactly this screen size. */
export function isHiddenOn(node: NodeStyle | undefined, device: Device): boolean {
  return node?.[device]?.hidden === '1';
}

/** The value in effect on a device: mobile falls back to tablet, then desktop. */
export function effective(node: NodeStyle | undefined, device: Device, key: StyleKey): { value: string | undefined; from: Device | null } {
  if (!node) return { value: undefined, from: null };
  const order: Device[] = device === 'mobile' ? ['mobile', 'tablet', 'desktop'] : device === 'tablet' ? ['tablet', 'desktop'] : ['desktop'];
  for (const d of order) {
    const v = node[d]?.[key];
    if (v !== undefined) return { value: v, from: d };
  }
  return { value: undefined, from: null };
}

/** "24" -> "24px"; keeps units, "auto" and "0". Returns null when the input is not a valid length. */
export function normalizeLength(input: string, allowAuto = true): string | null {
  const s = input.trim().toLowerCase();
  if (!s) return '';
  if (/^-?\d{1,4}(\.\d{1,3})?$/.test(s)) return s === '0' ? '0' : `${s}px`;
  if (s === 'auto') return allowAuto ? 'auto' : null;
  return MARGIN.test(s) ? s : null; // the property's own rule decides whether negatives are allowed
}

/** Apply a patch to one device; empty strings remove a property. Returns a new map. */
export function patchStyles(styles: PageStyles, id: string, device: Device, patch: StyleProps): PageStyles {
  const node: NodeStyle = { ...(styles[id] || {}) };
  const props: StyleProps = { ...(node[device] || {}) };
  for (const [k, v] of Object.entries(patch) as Array<[StyleKey, string | undefined]>) {
    if (v === undefined || v === '') delete props[k];
    else props[k] = v;
  }
  if (Object.keys(props).length) node[device] = props;
  else delete node[device];
  const next = { ...styles };
  if (Object.keys(node).length) next[id] = node;
  else delete next[id];
  return next;
}

/** Remove styles of elements that are no longer on the page. */
export function pruneStyles(styles: PageStyles, region: string): PageStyles {
  const used = new Set(Array.from(region.matchAll(/data-cms-id="([a-z][a-z0-9-]{1,23})"/g), (m) => m[1]));
  const out: PageStyles = {};
  for (const [id, node] of Object.entries(styles)) if (used.has(id)) out[id] = node;
  return out;
}

export function newCmsId(): string {
  const a = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let s = 'c';
  const bytes = crypto.getRandomValues(new Uint8Array(7));
  for (const b of bytes) s += a[b % a.length];
  return s;
}
