'use strict';
/**
 * Styling Studio — server copy of the style whitelist and compiler.
 * Mirrors admin/src/components/visual-editor/styleSchema.ts (keep the two in step). The server is the authority:
 * styles are cleaned here before saving, and the CSS visitors receive is compiled here.
 */

const DEVICES = ['desktop', 'tablet', 'mobile'];
const MEDIA = { desktop: null, tablet: '(max-width: 1024px)', mobile: '(max-width: 640px)' };
// "hidden" is per screen size only (never inherited)
const EXACT_MEDIA = { desktop: '(min-width: 1025px)', tablet: '(min-width: 641px) and (max-width: 1024px)', mobile: '(max-width: 640px)' };

const LENGTH = /^(\d{1,4}(\.\d{1,3})?(px|rem|em|%|vh|vw)|0|auto)$/;
const MARGIN = /^(-?\d{1,4}(\.\d{1,3})?(px|rem|em|%|vh|vw)|0|auto)$/;
const LENGTH_NO_AUTO = /^(\d{1,4}(\.\d{1,3})?(px|rem|em|%|vh|vw)|0)$/;
const COLOR = /^(#[0-9a-fA-F]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d{1,3})\s*)?\)|transparent)$/;
const URL_SAFE = /^(\/uploads\/|assets\/|https:\/\/)[A-Za-z0-9._~\-/%:?=&+]{1,400}$/;
const enumOf = (...v) => new RegExp(`^(${v.join('|')})$`);

const FONT_STACKS = {
  serif: `"Cormorant Garamond", "Playfair Display", Georgia, serif`,
  sans: `"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`,
  georgia: `Georgia, "Times New Roman", serif`,
  system: `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`,
  mono: `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`,
};

const SHADOWS = {
  none: 'none',
  sm: '0 1px 3px rgba(15,23,42,.12), 0 1px 2px rgba(15,23,42,.08)',
  md: '0 8px 24px rgba(15,23,42,.12)',
  lg: '0 18px 48px rgba(15,23,42,.18)',
  glow: '0 0 0 1px rgba(212,175,55,.35), 0 10px 30px rgba(212,175,55,.25)',
};

const STYLE_RULES = {
  display: enumOf('block', 'flex', 'grid', 'inline-block', 'inline-flex'),
  'flex-direction': enumOf('row', 'column', 'row-reverse', 'column-reverse'),
  'flex-wrap': enumOf('nowrap', 'wrap'),
  'justify-content': enumOf('flex-start', 'center', 'flex-end', 'space-between', 'space-around', 'space-evenly'),
  'align-items': enumOf('stretch', 'flex-start', 'center', 'flex-end', 'baseline'),
  gap: LENGTH_NO_AUTO,
  'grid-columns': /^[1-6]$/,
  width: LENGTH,
  'max-width': LENGTH_NO_AUTO,
  height: LENGTH,
  'min-height': LENGTH_NO_AUTO,
  'padding-top': LENGTH_NO_AUTO,
  'padding-right': LENGTH_NO_AUTO,
  'padding-bottom': LENGTH_NO_AUTO,
  'padding-left': LENGTH_NO_AUTO,
  'margin-top': MARGIN,
  'margin-right': MARGIN,
  'margin-bottom': MARGIN,
  'margin-left': MARGIN,
  'font-family': new RegExp(`^(${Object.keys(FONT_STACKS).join('|')})$`),
  'font-size': LENGTH_NO_AUTO,
  'font-weight': enumOf('300', '400', '500', '600', '700', '800'),
  'font-style': enumOf('normal', 'italic'),
  'line-height': /^(\d(\.\d{1,2})?|\d{1,3}(px|rem|em|%))$/,
  'letter-spacing': /^(-?\d{1,2}(\.\d{1,3})?(px|em|rem)|0|normal)$/,
  color: COLOR,
  'text-align': enumOf('left', 'center', 'right', 'justify'),
  'text-transform': enumOf('none', 'uppercase', 'lowercase', 'capitalize'),
  'background-color': COLOR,
  'bg-gradient': /^\d{1,3}\|(#[0-9a-fA-F]{3,8}|rgba?\([\d\s.,]+\))\|(#[0-9a-fA-F]{3,8}|rgba?\([\d\s.,]+\))$/,
  'bg-image': URL_SAFE,
  'bg-overlay': COLOR,
  'background-size': enumOf('cover', 'contain', 'auto'),
  'background-position': enumOf('center', 'top', 'bottom', 'left', 'right'),
  'border-width': LENGTH_NO_AUTO,
  'border-style': enumOf('none', 'solid', 'dashed', 'dotted', 'double'),
  'border-color': COLOR,
  'border-radius': LENGTH_NO_AUTO,
  shadow: new RegExp(`^(${Object.keys(SHADOWS).join('|')})$`),
  opacity: /^(0|1|0?\.\d{1,2})$/,
  blur: /^\d{1,2}$/,
  hidden: /^1$/,
};

const CMS_ID = /^[a-z][a-z0-9-]{1,23}$/;
const MAX_NODES = 3000;
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

function isValid(key, value) {
  return has(STYLE_RULES, key) && typeof value === 'string' && STYLE_RULES[key].test(value.trim());
}

function cleanStyles(input) {
  const out = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  let n = 0;
  for (const [id, node] of Object.entries(input)) {
    if (n >= MAX_NODES || !CMS_ID.test(id) || !node || typeof node !== 'object') continue;
    const clean = {};
    for (const d of DEVICES) {
      const props = node[d];
      if (!props || typeof props !== 'object') continue;
      const p = {};
      for (const [k, v] of Object.entries(props)) if (typeof v === 'string' && isValid(k, v)) p[k] = v.trim();
      if (Object.keys(p).length) clean[d] = p;
    }
    if (Object.keys(clean).length) {
      out[id] = clean;
      n++;
    }
  }
  return out;
}

function declarations(p) {
  const out = [];
  const add = (prop, value) => out.push(`${prop}:${value} !important`);
  for (const [k, v] of Object.entries(p)) {
    switch (k) {
      case 'grid-columns':
        add('grid-template-columns', `repeat(${v},minmax(0,1fr))`);
        break;
      case 'font-family':
        add('font-family', FONT_STACKS[v]);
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
        break;
      case 'shadow':
        add('box-shadow', SHADOWS[v]);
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

function compileCss(styles) {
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
    const ids = Object.entries(clean).filter(([, node]) => node[d] && node[d].hidden === '1').map(([id]) => `[data-cms-id="${id}"]`);
    if (!ids.length) continue;
    css += `@media ${EXACT_MEDIA[d]}{\n${ids.join(',')}{display:none !important}\n}\n`;
  }
  return css;
}

/** Keep only styles of elements that exist in the region. */
function pruneStyles(styles, region) {
  const used = new Set(Array.from(String(region || '').matchAll(/data-cms-id="([a-z][a-z0-9-]{1,23})"/g), (m) => m[1]));
  const out = {};
  for (const [id, node] of Object.entries(styles || {})) if (used.has(id)) out[id] = node;
  return out;
}

module.exports = { cleanStyles, compileCss, pruneStyles, isValid, STYLE_RULES, DEVICES };
