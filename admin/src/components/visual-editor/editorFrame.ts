/**
 * Styling Studio — the engine that runs inside the editing <iframe>.
 *
 * The iframe shows the real public page (same CSS, same markup). Only the "region" between the site header and
 * the footer can be edited; it is delimited by two HTML comments so no wrapper element changes the page layout.
 * Page scripts are removed in the editor, so runtime content (news lists, tickers) never leaks into a saved page.
 *
 * Interaction model (Wix/Canva style):
 *   hover        -> cyan outline on the element under the pointer
 *   click        -> select that element (floating toolbar: parent, move up/down, duplicate, delete)
 *   double-click -> edit text in place (Enter finishes, Esc cancels, paste is plain text)
 *   drag a block from the catalog -> drop before/after an element, or inside a container / column
 *
 * Editor-only markers (data-vpe-*, vpe-* classes, .vpe-mock nodes) are stripped when the region is serialized,
 * and stripped again by the server sanitizer.
 */
import { newCmsId, type PageStyles } from './styleSchema';
import { wrapForTopLevel } from './templates';

export const REGION_START = 'vpe:region-start';
export const REGION_END = 'vpe:region-end';
export const TEMPLATE_MIME = 'application/x-vpe-template';

/** Containers that script.js fills from the database (news, gallery). Their content is edited elsewhere. */
const LOCKED_SELECTOR = '#homeNewsList, #newsList, #newsFilters, #newsArticle, #lifeFilters, #lifeGalleryGrid';
const TEXT_BLOCKS = 'h1,h2,h3,h4,h5,h6,p,li,blockquote,figcaption,td,th,dt,dd,a,button,label,span,small,strong,em,b,i,cite,q,address';
const INLINE_FMT = new Set(['B', 'STRONG', 'EM', 'I', 'U', 'S', 'SMALL', 'MARK', 'SUP', 'SUB', 'BR', 'ABBR', 'TIME', 'CITE', 'Q']);
const SINGLE_LINE = new Set(['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'A', 'BUTTON', 'LABEL', 'TH', 'DT', 'SPAN', 'SMALL']);
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'SOURCE', 'BR']);
const LEAF_TAGS = new Set(['IMG', 'SVG', 'HR', 'IFRAME', 'VIDEO', 'PICTURE', 'INPUT', 'TEXTAREA', 'SELECT']);
const COMPUTED_PROPS = [
  'display', 'width', 'height', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'color', 'text-align',
  'background-color', 'border-radius', 'border-width', 'gap', 'opacity',
  'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
];

const CYAN = '#22D3EE';
const EDITOR_CSS = `
html { scroll-behavior: auto !important; }
.vpe-hover { outline: 1px solid ${CYAN} !important; outline-offset: -1px; }
.vpe-sel { outline: 2px solid ${CYAN} !important; outline-offset: -2px; }
.vpe-drop-inside { outline: 2px dashed ${CYAN} !important; outline-offset: -4px; background-color: rgba(34,211,238,.06) !important; }
[contenteditable="true"] { outline: 2px solid #a78bfa !important; outline-offset: 2px; cursor: text !important; caret-color: #7c3aed; background-color: rgba(167,139,250,.06); }
.vpe-locked-hover { outline: 2px dashed #94a3b8 !important; cursor: not-allowed !important; }
[data-vpe-path][hidden] { display: block !important; opacity: .5; }
[data-cms-spacer] { background-image: repeating-linear-gradient(45deg, rgba(34,211,238,.12) 0 6px, transparent 6px 12px) !important; min-height: 8px; }
[data-cms-box]:empty { min-height: 64px; outline: 1px dashed rgba(34,211,238,.6); }
a, button { cursor: default; }
.vpe-mock { pointer-events: none; display: grid; gap: 10px; margin-top: 14px; }
.vpe-mock div { height: 40px; border: 1px solid #cbd5e1; border-radius: 10px; background: #fff; font: 13px/40px Inter, system-ui, sans-serif; color: #94a3b8; padding: 0 12px; }
.vpe-mock div.vpe-mock-area { height: 90px; line-height: 20px; padding-top: 10px; }
.vpe-mock div.vpe-mock-btn { width: max-content; background: #1E3A5F; color: #fff; border: 0; padding: 0 22px; font-weight: 600; }
#vpe-toolbar { position: absolute; z-index: 2147483646; display: none; align-items: center; gap: 2px; padding: 3px; border-radius: 10px;
  background: #0b1220; border: 1px solid rgba(34,211,238,.45); box-shadow: 0 8px 24px rgba(2,6,23,.45); font: 600 11px/1 Inter, system-ui, sans-serif; }
#vpe-toolbar .vpe-tb-name { color: ${CYAN}; padding: 0 8px; max-width: 200px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
#vpe-toolbar button { all: unset; cursor: pointer; color: #e2e8f0; width: 26px; height: 24px; display: inline-flex; align-items: center;
  justify-content: center; border-radius: 7px; font-size: 13px; }
#vpe-toolbar button:hover { background: rgba(34,211,238,.16); color: #fff; }
#vpe-toolbar button[disabled] { opacity: .3; pointer-events: none; }
#vpe-toolbar button.vpe-danger:hover { background: #e11d48; }
#vpe-drop { position: absolute; z-index: 2147483646; height: 4px; border-radius: 4px; background: ${CYAN}; pointer-events: none; display: none;
  box-shadow: 0 0 0 3px rgba(34,211,238,.25); }
`;

export interface LayerNode {
  path: string;
  label: string;
  tag: string;
  cmsId: string | null;
  hiddenAttr: boolean;
  locked: boolean;
  isSection: boolean;
  children: LayerNode[];
}

export interface FrameSelection {
  path: string;
  tag: string;
  label: string;
  cmsId: string | null;
  isSection: boolean;
  isText: boolean;
  isImage: boolean;
  isBox: boolean;
  locked: boolean;
  editing: boolean;
  /** element is a link, or inside one */
  href: string | null;
  newTab: boolean;
  src?: string;
  alt?: string;
  /** the element's id attribute, and whether the studio may change it */
  elementId: string | null;
  idEditable: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  breadcrumb: Array<{ path: string; label: string }>;
  computed: Record<string, string>;
}

export interface ResolvedBlock {
  html: string;
  styles: PageStyles;
  kind: 'section' | 'element';
  /** wrap in a padded section when placed directly in <body> */
  wrap: boolean;
}

export interface FrameCallbacks {
  onChange: () => void;
  onSelect: (sel: FrameSelection | null) => void;
  onLayers: (nodes: LayerNode[]) => void;
  /** a dropped catalog block (the frame inserts it) */
  resolveBlock: (templateId: string) => ResolvedBlock | null;
  /** styles to add before the change is committed (inserted blocks, duplicated elements) */
  addStyles: (styles: PageStyles) => void;
  /** copy styles from old ids to new ids (duplicate) */
  cloneStyles: (pairs: Array<[string, string]>) => void;
  onShortcut: (key: 'undo' | 'redo' | 'save') => void;
  onNotice: (message: string) => void;
}

type DropTarget = { el: HTMLElement | null; mode: 'before' | 'after' | 'inside' };

/** Build the iframe document: real page, scripts removed, editor styles added, region marked. */
export function buildSrcDoc(before: string, region: string, after: string): string {
  const noScripts = (h: string) => h.replace(/<script\b[\s\S]*?<\/script>/gi, '').replace(/<noscript\b[\s\S]*?<\/noscript>/gi, '');
  const head = noScripts(before).replace(/<head([^>]*)>/i, `<head$1><base href="/"><style id="vpe-style">${EDITOR_CSS}</style>`);
  return `${head}<!--${REGION_START}-->${region}<!--${REGION_END}-->${noScripts(after)}`;
}

function escapeText(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function cleanClone(el: Element): Element {
  const clone = el.cloneNode(true) as Element;
  clone.querySelectorAll('.vpe-mock').forEach((m) => m.remove());
  const all = [clone, ...Array.from(clone.querySelectorAll('*'))];
  for (const n of all) {
    n.removeAttribute('contenteditable');
    n.removeAttribute('spellcheck');
    for (const a of Array.from(n.attributes)) if (a.name.startsWith('data-vpe')) n.removeAttribute(a.name);
    if (n.classList.length) {
      for (const c of Array.from(n.classList)) if (c.startsWith('vpe-')) n.classList.remove(c);
      if (!n.classList.length) n.removeAttribute('class');
    }
  }
  return clone;
}

const FRIENDLY: Record<string, string> = {
  SECTION: 'Section', ARTICLE: 'Card', ASIDE: 'Aside', HEADER: 'Header', NAV: 'Navigation', MAIN: 'Main', DIV: 'Container',
  H1: 'Heading 1', H2: 'Heading 2', H3: 'Heading 3', H4: 'Heading 4', H5: 'Heading 5', H6: 'Heading 6', P: 'Text',
  A: 'Link', BUTTON: 'Button', IMG: 'Image', PICTURE: 'Image', FIGURE: 'Figure', FIGCAPTION: 'Caption', UL: 'List',
  OL: 'Numbered list', LI: 'List item', BLOCKQUOTE: 'Quote', HR: 'Divider', SPAN: 'Label', TABLE: 'Table', IFRAME: 'Embed',
  VIDEO: 'Video', SVG: 'Icon', SMALL: 'Small text', ADDRESS: 'Address', DETAILS: 'Expandable', SUMMARY: 'Summary',
};

export class EditorFrame {
  private doc: Document;
  private win: Window;
  private cb: FrameCallbacks;
  private start!: Comment;
  private end!: Comment;
  private sections: HTMLElement[] = [];
  private selected: HTMLElement | null = null;
  private editing: HTMLElement | null = null;
  private editStartHtml = '';
  private hoverEl: HTMLElement | null = null;
  private toolbar!: HTMLDivElement;
  private dropLine!: HTMLDivElement;
  private dropInside: HTMLElement | null = null;
  private dropTarget: DropTarget | null = null;
  private dragKind: 'section' | 'element' = 'element';
  private pageCss!: HTMLStyleElement;
  private disposers: Array<() => void> = [];

  constructor(iframe: HTMLIFrameElement, callbacks: FrameCallbacks) {
    const doc = iframe.contentDocument;
    const win = iframe.contentWindow;
    if (!doc || !win) throw new Error('Editor frame is not ready.');
    this.doc = doc;
    this.win = win;
    this.cb = callbacks;
    this.findMarkers();
    this.buildChrome();
    this.annotate();
    this.bind();
  }

  /* ------------------------------------------------------------ region, sections, layers */

  private findMarkers() {
    const walker = this.doc.createTreeWalker(this.doc.body, NodeFilter.SHOW_COMMENT);
    let n: Node | null;
    while ((n = walker.nextNode())) {
      const v = (n as Comment).data.trim();
      if (v === REGION_START) this.start = n as Comment;
      if (v === REGION_END) this.end = n as Comment;
    }
    if (!this.start || !this.end) throw new Error('Editable area markers not found.');
  }

  private regionNodes(): Node[] {
    const out: Node[] = [];
    let n = this.start.nextSibling;
    while (n && n !== this.end) {
      out.push(n);
      n = n.nextSibling;
    }
    return out;
  }

  private inRegion(el: Element | null): boolean {
    return Boolean(el && el.closest('[data-vpe-top]'));
  }

  private pathChildren(el: Element): HTMLElement[] {
    if (LEAF_TAGS.has(el.tagName.toUpperCase()) || el.matches(LOCKED_SELECTOR)) return [];
    return (Array.from(el.children) as HTMLElement[]).filter(
      (c) => !SKIP_TAGS.has(c.tagName) && !INLINE_FMT.has(c.tagName) && !c.classList.contains('vpe-mock')
    );
  }

  private annotate() {
    this.doc.querySelectorAll('[data-vpe-top],[data-vpe-sec],[data-vpe-path]').forEach((e) => {
      e.removeAttribute('data-vpe-top');
      e.removeAttribute('data-vpe-sec');
      e.removeAttribute('data-vpe-path');
    });
    const sections: HTMLElement[] = [];
    for (const node of this.regionNodes()) {
      if (node.nodeType !== 1) continue;
      const el = node as HTMLElement;
      el.setAttribute('data-vpe-top', '');
      if (el.tagName === 'MAIN') {
        for (const child of Array.from(el.children) as HTMLElement[]) {
          if (child.tagName === 'DIV' && child.classList.contains('container')) sections.push(...(Array.from(child.children) as HTMLElement[]));
          else sections.push(child);
        }
      } else sections.push(el);
    }
    this.sections = sections.filter((s) => !SKIP_TAGS.has(s.tagName));
    const mark = (el: HTMLElement, path: string) => {
      el.setAttribute('data-vpe-path', path);
      this.pathChildren(el).forEach((c, j) => mark(c, `${path}.${j}`));
    };
    this.sections.forEach((s, i) => {
      s.setAttribute('data-vpe-sec', '');
      mark(s, String(i));
    });
    // Enquiry forms: show sample fields in the editor (the real form is added by the site script)
    this.doc.querySelectorAll('[data-vpe-top] [data-cms-form="enquiry"], [data-vpe-top][data-cms-form="enquiry"]').forEach((f) => {
      if (f.querySelector(':scope > .vpe-mock')) return;
      const m = this.doc.createElement('div');
      m.className = 'vpe-mock';
      m.innerHTML = '<div>Your name</div><div>Phone number</div><div>Email (optional)</div><div class="vpe-mock-area">Your message</div><div class="vpe-mock-btn">Send message</div>';
      f.appendChild(m);
    });
    this.cb.onLayers(this.sections.map((s) => this.layer(s, true)));
  }

  private layer(el: HTMLElement, isSection = false): LayerNode {
    const locked = el.matches(LOCKED_SELECTOR);
    const textOnly = el.matches('h1,h2,h3,h4,h5,h6,p,a,button,li,figcaption,blockquote,span,small,label') && !el.querySelector('img,div,section,ul,ol,figure,article');
    const kids = textOnly || locked ? [] : this.pathChildren(el).slice(0, 80);
    return {
      path: el.getAttribute('data-vpe-path') || '',
      label: this.labelFor(el, isSection),
      tag: el.tagName.toLowerCase(),
      cmsId: el.getAttribute('data-cms-id'),
      hiddenAttr: el.hasAttribute('hidden'),
      locked: Boolean(el.closest(LOCKED_SELECTOR)),
      isSection,
      children: kids.map((k) => this.layer(k)),
    };
  }

  labelFor(el: HTMLElement, isSection = el.hasAttribute('data-vpe-sec')): string {
    const tag = el.tagName.toUpperCase();
    const clip = (t: string, n = 38) => {
      const s = t.replace(/\s+/g, ' ').trim();
      return s.length > n ? `${s.slice(0, n - 1)}…` : s;
    };
    if (el.matches(LOCKED_SELECTOR)) return 'Automatic list';
    if (el.getAttribute('data-cms-form')) return 'Enquiry form';
    if (el.hasAttribute('data-cms-spacer')) return 'Spacer';
    if (tag === 'A' && /\bbtn\b/.test(el.className)) return `Button · ${clip(el.textContent || '', 24)}`;
    if (tag === 'IMG') return `Image${el.getAttribute('alt') ? ` · ${clip(el.getAttribute('alt') || '', 24)}` : ''}`;
    if (isSection) {
      const h = el.querySelector('h1,h2,h3');
      const text = clip(h?.textContent || el.querySelector('p,figcaption')?.textContent || '', 40);
      if (text) return text;
      if (el.querySelector('img')) return 'Image section';
    }
    const base = FRIENDLY[tag] || tag.toLowerCase();
    if (/^(H[1-6]|P|A|BUTTON|LI|FIGCAPTION|BLOCKQUOTE|SPAN|SMALL|LABEL)$/.test(tag)) {
      const t = clip(el.textContent || '', 30);
      return t ? `${base} · ${t}` : base;
    }
    const cls = (el.getAttribute('class') || '').split(/\s+/).find((c) => c && !c.startsWith('vpe-') && c !== 'container');
    if (cls && (tag === 'DIV' || tag === 'SECTION' || tag === 'ARTICLE')) return `${base} · ${cls.replace(/__/g, ' ').replace(/[-_]+/g, ' ')}`;
    if (el.hasAttribute('data-cms-box') && tag === 'DIV') return el.parentElement && this.win.getComputedStyle(el.parentElement).display.includes('grid') ? 'Column' : 'Container';
    return base;
  }

  /** Clean HTML of the editable region (what gets saved). */
  serialize(): string {
    this.finishEdit();
    let html = '';
    for (const n of this.regionNodes()) {
      if (n.nodeType === 1) html += (cleanClone(n as Element) as HTMLElement).outerHTML;
      else if (n.nodeType === 3) html += escapeText((n as Text).data);
    }
    return html;
  }

  /** Replace the editable region (undo/redo, restore a version). Keeps the selection when the element still exists. */
  setRegion(html: string) {
    const keepId = this.selected?.getAttribute('data-cms-id') || null;
    const keepPath = this.selected?.getAttribute('data-vpe-path') || null;
    this.finishEdit(false);
    this.clearSelection(false);
    for (const n of this.regionNodes()) n.parentNode?.removeChild(n);
    const tpl = this.doc.createElement('template');
    tpl.innerHTML = html; // template content is inert: nothing runs while parsing
    this.end.parentNode!.insertBefore(this.doc.importNode(tpl.content, true), this.end);
    this.annotate();
    const again =
      (keepId && (this.doc.querySelector(`[data-vpe-path][data-cms-id="${keepId}"]`) as HTMLElement | null)) ||
      (keepPath && (this.doc.querySelector(`[data-vpe-path="${keepPath}"]`) as HTMLElement | null)) ||
      null;
    if (again) this.select(again);
    else this.cb.onSelect(null);
  }

  /** Live page styles (compiled from the style map). */
  applyCss(css: string) {
    this.pageCss.textContent = css;
    this.positionToolbar();
    if (this.selected) this.emitSelection();
  }

  /* ------------------------------------------------------------ chrome (toolbar, drop line) */

  private buildChrome() {
    this.pageCss = this.doc.createElement('style');
    this.pageCss.id = 'vpe-page-css';
    this.doc.head.appendChild(this.pageCss); // after the site stylesheets
    const tb = this.doc.createElement('div');
    tb.id = 'vpe-toolbar';
    tb.innerHTML =
      '<span class="vpe-tb-name"></span>' +
      '<button type="button" data-act="parent" title="Select parent (Esc)">&#8624;</button>' +
      '<button type="button" data-act="up" title="Move up">&#8593;</button>' +
      '<button type="button" data-act="down" title="Move down">&#8595;</button>' +
      '<button type="button" data-act="dup" title="Duplicate">&#10697;</button>' +
      '<button type="button" data-act="del" class="vpe-danger" title="Delete (Del)">&#128465;</button>';
    tb.addEventListener('mousedown', (e) => e.preventDefault());
    tb.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button');
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      const act = btn.getAttribute('data-act');
      if (act === 'parent') this.selectParent();
      if (act === 'up') this.moveSelected('up');
      if (act === 'down') this.moveSelected('down');
      if (act === 'dup') this.duplicateSelected();
      if (act === 'del') this.deleteSelected();
    });
    this.doc.body.appendChild(tb); // after the footer: never part of the saved region
    this.toolbar = tb;
    const drop = this.doc.createElement('div');
    drop.id = 'vpe-drop';
    this.doc.body.appendChild(drop);
    this.dropLine = drop;
  }

  private positionToolbar() {
    const s = this.selected;
    if (!s || !s.isConnected || this.editing) {
      this.toolbar.style.display = 'none';
      return;
    }
    const r = s.getBoundingClientRect();
    const sx = this.win.scrollX;
    const sy = this.win.scrollY;
    this.toolbar.style.display = 'flex';
    const tbw = this.toolbar.offsetWidth;
    const tbh = this.toolbar.offsetHeight || 30;
    const viewportW = this.doc.documentElement.clientWidth;
    // Large elements: inside their own top-right corner, so the toolbar never covers neighbouring content.
    // Small elements: just above (or below, near the top of the page), right-aligned.
    const inside = r.height >= tbh + 24 && r.width >= tbw + 40;
    let top: number;
    if (inside) top = Math.max(r.top, 4) + sy + 4;
    else top = r.top - tbh - 4 > 0 ? r.top + sy - tbh - 4 : r.bottom + sy + 4;
    const right = Math.min(r.right, viewportW) + sx - (inside ? 4 : 0);
    const left = Math.max(sx + 4, right - tbw);
    this.toolbar.style.left = `${left}px`;
    this.toolbar.style.top = `${top}px`;
    (this.toolbar.querySelector('.vpe-tb-name') as HTMLElement).textContent = this.labelFor(s);
    (this.toolbar.querySelector('[data-act="up"]') as HTMLButtonElement).disabled = !this.sibling(s, 'up');
    (this.toolbar.querySelector('[data-act="down"]') as HTMLButtonElement).disabled = !this.sibling(s, 'down');
    (this.toolbar.querySelector('[data-act="parent"]') as HTMLButtonElement).disabled = !this.parentOf(s);
  }

  /* ------------------------------------------------------------ events */

  private on<K extends keyof DocumentEventMap>(type: K, fn: (e: DocumentEventMap[K]) => void, opts?: AddEventListenerOptions) {
    this.doc.addEventListener(type, fn as EventListener, opts);
    this.disposers.push(() => this.doc.removeEventListener(type, fn as EventListener, opts));
  }

  private bind() {
    this.on('mouseover', (e) => this.handleHover(e.target as HTMLElement));
    this.on('mouseleave', () => this.setHover(null));
    this.on('click', (e) => this.handleClick(e), { capture: true });
    this.on('dblclick', (e) => this.handleDblClick(e), { capture: true });
    this.on('submit', (e) => e.preventDefault(), { capture: true });
    this.on('focusout', (e) => {
      if (this.editing && e.target === this.editing) this.finishEdit();
    });
    this.on('keydown', (e) => this.handleKey(e));
    this.on('paste', (e) => {
      if (!this.editing) return;
      e.preventDefault(); // plain text only: no pasted styles, scripts or foreign markup
      const text = e.clipboardData?.getData('text/plain') || '';
      this.doc.execCommand('insertText', false, SINGLE_LINE.has(this.editing.tagName) ? text.replace(/\s*\n\s*/g, ' ') : text);
    });
    this.on('dragover', (e) => this.handleDragOver(e));
    this.on('dragleave', (e) => {
      if (!e.relatedTarget) this.hideDrop();
    });
    this.on('drop', (e) => this.handleDrop(e));
    const reposition = () => this.positionToolbar();
    this.win.addEventListener('scroll', reposition, { passive: true });
    this.win.addEventListener('resize', reposition);
    this.disposers.push(() => {
      this.win.removeEventListener('scroll', reposition);
      this.win.removeEventListener('resize', reposition);
    });
  }

  dispose() {
    this.disposers.forEach((d) => d());
    this.disposers = [];
  }

  private locked(el: Element) {
    return Boolean(el.closest(LOCKED_SELECTOR));
  }

  /** The selectable element for a pointer target. */
  private pick(t: Element | null): HTMLElement | null {
    if (!t || !this.inRegion(t)) return null;
    const lockedRoot = t.closest(LOCKED_SELECTOR) as HTMLElement | null;
    if (lockedRoot) return lockedRoot.hasAttribute('data-vpe-path') ? lockedRoot : (lockedRoot.closest('[data-vpe-path]') as HTMLElement | null);
    const mock = t.closest('.vpe-mock');
    if (mock) return mock.parentElement as HTMLElement;
    const svg = t.closest('svg');
    const start = svg ? svg : t;
    return start.closest('[data-vpe-path]') as HTMLElement | null;
  }

  private textTarget(t: HTMLElement): HTMLElement | null {
    if (!this.inRegion(t) || this.locked(t) || t.closest('.vpe-mock')) return null;
    const block = t.closest(TEXT_BLOCKS) as HTMLElement | null;
    if (!block || !this.inRegion(block)) return null;
    // A link/button that wraps block content (e.g. a whole card) is not a text field
    if (block.querySelector('h1,h2,h3,h4,h5,h6,p,div,img,ul,ol,section,article,figure')) return null;
    // Edit the whole text block, not one bold word inside it
    let el = block;
    while (INLINE_FMT.has(el.tagName) && el.parentElement && this.inRegion(el.parentElement) && el.parentElement.matches(TEXT_BLOCKS)) el = el.parentElement;
    return (el.textContent || '').trim() || el.tagName !== 'SPAN' ? el : null;
  }

  private setHover(el: HTMLElement | null, lockedHover = false) {
    if (this.hoverEl && this.hoverEl !== el) this.hoverEl.classList.remove('vpe-hover', 'vpe-locked-hover');
    this.hoverEl = el;
    if (el && el !== this.editing && el !== this.selected) el.classList.add(lockedHover ? 'vpe-locked-hover' : 'vpe-hover');
  }

  private handleHover(t: HTMLElement) {
    if (this.toolbar.contains(t)) return;
    const el = this.pick(t);
    this.setHover(el, Boolean(el && this.locked(t) && !el.matches(LOCKED_SELECTOR)));
  }

  private handleClick(e: MouseEvent) {
    const t = e.target as HTMLElement;
    if (this.toolbar.contains(t)) return;
    // Never navigate or submit inside the editor
    if (t.closest('a,button,input,label,summary')) e.preventDefault();
    if (this.editing && this.editing.contains(t)) return; // placing the caret
    if (!this.inRegion(t)) {
      this.finishEdit();
      if (t.closest('header,footer')) this.cb.onNotice('The header and footer are shared by every page, so they are not edited here.');
      return;
    }
    this.finishEdit();
    const el = this.pick(t);
    if (el && this.locked(t) && el.matches(LOCKED_SELECTOR) && t !== el) {
      this.cb.onNotice('This list fills in automatically. Edit its items in News & Announcements or Life at CMS. You can still style the box.');
    }
    if (el) this.select(el);
  }

  private handleDblClick(e: MouseEvent) {
    const t = e.target as HTMLElement;
    if (this.toolbar.contains(t) || !this.inRegion(t)) return;
    const target = this.textTarget(t);
    if (!target) {
      if (t.tagName === 'IMG') this.cb.onNotice('Use Replace or Crop in the Inspector to change this photo.');
      return;
    }
    e.preventDefault();
    if (target === this.editing) return;
    this.finishEdit();
    this.select(target);
    this.startEdit(target, e.clientX, e.clientY);
  }

  private handleKey(e: KeyboardEvent) {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 's') {
      e.preventDefault();
      this.cb.onShortcut('save');
      return;
    }
    if (this.editing) {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.editing.innerHTML = this.editStartHtml; // cancel this edit
        this.finishEdit();
        return;
      }
      if (e.key === 'Enter') {
        const single = SINGLE_LINE.has(this.editing.tagName);
        if (single || this.editing.tagName === 'LI' || this.editing.tagName === 'P') {
          if (e.shiftKey && !single) return; // Shift+Enter = line break in paragraphs
          e.preventDefault();
          this.finishEdit();
        }
      }
      return; // native undo works inside the text being edited
    }
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      this.cb.onShortcut(e.shiftKey ? 'redo' : 'undo');
    } else if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      this.cb.onShortcut('redo');
    } else if (mod && e.key.toLowerCase() === 'd' && this.selected) {
      e.preventDefault();
      this.duplicateSelected();
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && this.selected) {
      e.preventDefault();
      this.deleteSelected();
    } else if (e.key === 'Escape' && this.selected) {
      e.preventDefault();
      if (!this.selectParent()) this.clearSelection();
    } else if (e.key === 'Enter' && this.selected) {
      const t = this.textTarget(this.selected);
      if (t) {
        e.preventDefault();
        this.startEdit(t);
      }
    }
  }

  /* ------------------------------------------------------------ selection + text editing */

  private clearSelection(emit = true) {
    this.selected?.classList.remove('vpe-sel');
    this.selected = null;
    this.positionToolbar();
    if (emit) this.cb.onSelect(null);
  }

  private select(el: HTMLElement | null) {
    if (!el) return this.clearSelection();
    this.selected?.classList.remove('vpe-sel');
    el.classList.remove('vpe-hover');
    el.classList.add('vpe-sel');
    this.selected = el;
    this.positionToolbar();
    this.emitSelection();
  }

  emitSelection() {
    const el = this.selected;
    if (!el || !el.isConnected) return this.cb.onSelect(null);
    const link = el.closest('a') as HTMLAnchorElement | null;
    const cs = this.win.getComputedStyle(el);
    const computed: Record<string, string> = {};
    for (const p of COMPUTED_PROPS) computed[p] = cs.getPropertyValue(p);
    const crumbs: Array<{ path: string; label: string }> = [];
    let n: HTMLElement | null = el;
    while (n) {
      if (n.hasAttribute('data-vpe-path')) crumbs.unshift({ path: n.getAttribute('data-vpe-path') || '', label: this.labelFor(n).split(' · ')[0] });
      if (n.hasAttribute('data-vpe-sec')) break;
      n = n.parentElement;
    }
    this.cb.onSelect({
      path: el.getAttribute('data-vpe-path') || '',
      tag: el.tagName.toLowerCase(),
      label: this.labelFor(el),
      cmsId: el.getAttribute('data-cms-id'),
      isSection: el.hasAttribute('data-vpe-sec'),
      isText: Boolean(this.textTarget(el)),
      isImage: el.tagName === 'IMG',
      isBox: el.hasAttribute('data-cms-box'),
      locked: this.locked(el),
      editing: this.editing === el,
      href: link && this.inRegion(link) ? link.getAttribute('href') : null,
      newTab: Boolean(link && link.getAttribute('target') === '_blank'),
      src: el.tagName === 'IMG' ? el.getAttribute('src') || '' : undefined,
      alt: el.tagName === 'IMG' ? el.getAttribute('alt') || '' : undefined,
      elementId: el.getAttribute('id'),
      idEditable: !el.id || el.hasAttribute('data-cms-anchor'),
      canMoveUp: Boolean(this.sibling(el, 'up')),
      canMoveDown: Boolean(this.sibling(el, 'down')),
      breadcrumb: crumbs,
      computed,
    });
  }

  private startEdit(el: HTMLElement, x?: number, y?: number) {
    this.editing = el;
    this.editStartHtml = el.innerHTML;
    el.classList.remove('vpe-hover');
    el.setAttribute('contenteditable', 'true');
    el.setAttribute('spellcheck', 'true');
    el.focus({ preventScroll: true });
    // caret where the user double-clicked (the browser has already selected the word there)
    if (x === undefined || y === undefined) {
      const range = this.doc.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      const sel = this.win.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    }
    this.positionToolbar();
    this.emitSelection();
  }

  /** End inline editing; reports a change when the text was modified. */
  finishEdit(report = true) {
    const el = this.editing;
    if (!el) return;
    this.editing = null;
    el.removeAttribute('contenteditable');
    el.removeAttribute('spellcheck');
    if (report && el.innerHTML !== this.editStartHtml) this.changed();
    else this.positionToolbar();
    if (report && this.selected === el) this.emitSelection();
  }

  isEditing() {
    return Boolean(this.editing);
  }

  private changed() {
    const sel = this.selected;
    this.annotate(); // layer labels follow edited headings, paths follow moves
    if (sel && sel.isConnected) {
      sel.classList.add('vpe-sel');
      this.emitSelection();
    }
    this.positionToolbar();
    this.cb.onChange();
  }

  /* ------------------------------------------------------------ tree navigation */

  private sibling(el: HTMLElement, dir: 'up' | 'down'): HTMLElement | null {
    let n = (dir === 'up' ? el.previousElementSibling : el.nextElementSibling) as HTMLElement | null;
    while (n && !n.hasAttribute('data-vpe-path')) {
      if (!this.inRegion(n) || n.tagName === 'HEADER' || n.tagName === 'FOOTER') return null;
      n = (dir === 'up' ? n.previousElementSibling : n.nextElementSibling) as HTMLElement | null;
    }
    return n && n.hasAttribute('data-vpe-path') ? n : null;
  }

  private parentOf(el: HTMLElement): HTMLElement | null {
    if (el.hasAttribute('data-vpe-sec')) return null;
    return el.parentElement?.closest('[data-vpe-path]') as HTMLElement | null;
  }

  selectParent(): boolean {
    const p = this.selected ? this.parentOf(this.selected) : null;
    if (!p) return false;
    this.finishEdit();
    this.select(p);
    return true;
  }

  selectPath(path: string, scroll = true) {
    const el = this.doc.querySelector(`[data-vpe-path="${CSS.escape(path)}"]`) as HTMLElement | null;
    if (!el) return;
    this.finishEdit();
    this.select(el);
    if (scroll) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  hoverPath(path: string | null) {
    const el = path ? (this.doc.querySelector(`[data-vpe-path="${CSS.escape(path)}"]`) as HTMLElement | null) : null;
    this.setHover(el);
  }

  /** Give the selected element a stable style id (adds data-cms-id; the caller commits the change). */
  ensureSelectedId(): string | null {
    const el = this.selected;
    if (!el) return null;
    let id = el.getAttribute('data-cms-id');
    if (!id) {
      id = newCmsId();
      el.setAttribute('data-cms-id', id);
    }
    return id;
  }

  ensureIdForPath(path: string): string | null {
    const el = this.doc.querySelector(`[data-vpe-path="${CSS.escape(path)}"]`) as HTMLElement | null;
    if (!el) return null;
    let id = el.getAttribute('data-cms-id');
    if (!id) {
      id = newCmsId();
      el.setAttribute('data-cms-id', id);
    }
    return id;
  }

  /* ------------------------------------------------------------ element operations */

  moveSelected(dir: 'up' | 'down') {
    const el = this.selected;
    if (!el) return;
    const n = this.sibling(el, dir);
    if (!n) return;
    this.finishEdit(false);
    if (dir === 'up') n.parentElement!.insertBefore(el, n);
    else n.parentElement!.insertBefore(el, n.nextSibling);
    this.changed();
    el.scrollIntoView({ block: 'nearest' });
  }

  /** Drag-and-drop reorder of sections in the Layers panel (same area of the page only). */
  moveSectionTo(from: number, to: number): boolean {
    const s = this.sections[from];
    const target = this.sections[to];
    if (!s || !target || s === target) return false;
    if (s.parentElement !== target.parentElement) {
      this.cb.onNotice('That section is in a different part of the page. Use the arrows to move it within its own area.');
      return false;
    }
    this.finishEdit(false);
    if (from < to) target.parentElement!.insertBefore(s, target.nextSibling);
    else target.parentElement!.insertBefore(s, target);
    this.select(s);
    this.changed();
    return true;
  }

  duplicateSelected() {
    const el = this.selected;
    if (!el) return;
    this.finishEdit(false);
    const copy = cleanClone(el) as HTMLElement;
    // ids must stay unique (page scripts look elements up by id); style ids get fresh copies
    [copy, ...Array.from(copy.querySelectorAll('[id]'))].forEach((n) => {
      n.removeAttribute('id');
      n.removeAttribute('data-cms-anchor');
    });
    const pairs: Array<[string, string]> = [];
    [copy, ...Array.from(copy.querySelectorAll('[data-cms-id]'))].forEach((n) => {
      const old = n.getAttribute('data-cms-id');
      if (!old) return;
      const fresh = newCmsId();
      n.setAttribute('data-cms-id', fresh);
      pairs.push([old, fresh]);
    });
    if (pairs.length) this.cb.cloneStyles(pairs);
    el.parentElement!.insertBefore(copy, el.nextSibling);
    this.selected?.classList.remove('vpe-sel');
    this.selected = copy;
    this.changed();
  }

  deleteSelected() {
    const el = this.selected;
    if (!el) return;
    if (el.hasAttribute('data-vpe-sec') && this.sections.length <= 1) {
      this.cb.onNotice('A page needs at least one section.');
      return;
    }
    this.finishEdit(false);
    const next = this.sibling(el, 'down') || this.sibling(el, 'up') || this.parentOf(el);
    el.remove();
    this.selected = null;
    this.changed();
    if (next && next.isConnected) this.select(next);
    else this.clearSelection();
  }

  /* ------------------------------------------------------------ inserting blocks */

  private innerBox(el: HTMLElement): HTMLElement | null {
    if (el.hasAttribute('data-cms-box')) return el;
    return (el.querySelector('[data-cms-box]') || el.querySelector(':scope > .container, :scope > div > .container')) as HTMLElement | null;
  }

  private placeNode(html: string, wrap: boolean, target: DropTarget): HTMLElement | null {
    let { el } = target;
    let { mode } = target;
    if (!el) {
      el = this.sections[this.sections.length - 1] || null;
      mode = 'after';
    }
    const parent = mode === 'inside' && el ? el : el ? el.parentElement! : (this.end.parentNode as HTMLElement);
    const atTop = parent === this.doc.body;
    const tpl = this.doc.createElement('template');
    tpl.innerHTML = atTop && wrap ? wrapForTopLevel(html) : html;
    const node = tpl.content.firstElementChild as HTMLElement | null;
    if (!node) return null;
    const imported = this.doc.importNode(node, true) as HTMLElement;
    if (!el) parent.insertBefore(imported, this.end);
    else if (mode === 'inside') el.appendChild(imported);
    else parent.insertBefore(imported, mode === 'before' ? el : el.nextSibling);
    return imported;
  }

  /** Where a catalog block goes when clicked (not dragged): next to / inside the selection. */
  private targetForClick(kind: 'section' | 'element'): DropTarget {
    const sel = this.selected;
    if (!sel) return { el: null, mode: 'after' };
    if (kind === 'section') return { el: (sel.closest('[data-vpe-sec]') as HTMLElement) || null, mode: 'after' };
    if (sel.hasAttribute('data-cms-box')) return { el: sel, mode: 'inside' };
    if (sel.hasAttribute('data-vpe-sec')) {
      const box = this.innerBox(sel);
      return box && !this.locked(box) ? { el: box, mode: 'inside' } : { el: sel, mode: 'after' };
    }
    if (this.locked(sel)) return { el: (sel.closest('[data-vpe-sec]') as HTMLElement) || null, mode: 'after' };
    return { el: sel, mode: 'after' };
  }

  insertBlock(block: ResolvedBlock, target?: DropTarget) {
    this.finishEdit(false);
    const t = target || this.targetForClick(block.kind);
    const node = this.placeNode(block.html, block.wrap || block.kind === 'element', t);
    if (!node) return;
    if (Object.keys(block.styles).length) this.cb.addStyles(block.styles);
    this.selected?.classList.remove('vpe-sel');
    this.selected = node;
    this.changed();
    node.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  /* ------------------------------------------------------------ inspector operations */

  replaceSelectedImage(url: string) {
    const img = this.selected?.tagName === 'IMG' ? (this.selected as HTMLImageElement) : null;
    if (!img) return;
    img.setAttribute('src', url);
    img.removeAttribute('srcset');
    img.removeAttribute('sizes');
    // <picture> sources would keep showing the old image
    if (img.parentElement?.tagName === 'PICTURE') img.parentElement.querySelectorAll('source').forEach((s) => s.remove());
    this.changed();
  }

  setSelectedAlt(alt: string) {
    const img = this.selected?.tagName === 'IMG' ? this.selected : null;
    if (!img || img.getAttribute('alt') === alt) return;
    img.setAttribute('alt', alt);
    this.changed();
  }

  setSelectedLink(href: string, newTab: boolean) {
    const link = this.selected ? (this.selected.closest('a') as HTMLAnchorElement | null) : null;
    if (!link || !this.inRegion(link)) return;
    const clean = href.trim();
    if (/^\s*(javascript|data|vbscript):/i.test(clean)) {
      this.cb.onNotice('That link type is not allowed.');
      return;
    }
    const same = link.getAttribute('href') === clean && (link.getAttribute('target') === '_blank') === newTab;
    if (same) return;
    link.setAttribute('href', clean);
    if (newTab) {
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener noreferrer');
    } else {
      link.removeAttribute('target');
      link.removeAttribute('rel');
    }
    this.changed();
  }

  /** Anchor name so buttons can scroll to this element (#name). Existing site ids are never changed. */
  setSelectedAnchor(raw: string): string | null {
    const el = this.selected;
    if (!el) return 'Nothing is selected.';
    if (el.id && !el.hasAttribute('data-cms-anchor')) return 'This element already has a name used by the site.';
    const id = raw.trim().toLowerCase().replace(/\s+/g, '-');
    if (!id) {
      el.removeAttribute('id');
      el.removeAttribute('data-cms-anchor');
      this.changed();
      return null;
    }
    if (!/^[a-z][a-z0-9-]{0,40}$/.test(id)) return 'Use letters, numbers and dashes, starting with a letter.';
    const clash = this.doc.getElementById(id);
    if (clash && clash !== el) return 'Another part of the page already uses that name.';
    el.id = id;
    el.setAttribute('data-cms-anchor', '');
    this.changed();
    return null;
  }

  /** Elements on this page that links can scroll to. */
  anchors(): Array<{ id: string; label: string }> {
    return (Array.from(this.doc.querySelectorAll('[data-vpe-top][id], [data-vpe-top] [id]')) as HTMLElement[])
      .filter((e) => e.id && !e.matches(LOCKED_SELECTOR) && e.closest('[data-vpe-path]'))
      .map((e) => ({ id: e.id, label: this.labelFor(e) }))
      .concat([{ id: 'contact', label: 'Footer contact details' }]);
  }

  format(cmd: 'bold' | 'italic' | 'removeFormat') {
    if (!this.editing) return;
    this.doc.execCommand(cmd, false);
  }

  /* ------------------------------------------------------------ drag a catalog block onto the canvas */

  setDragKind(kind: 'section' | 'element') {
    this.dragKind = kind;
  }

  private sectionDrop(clientY: number): DropTarget & { rect: DOMRect | null } {
    const visible = this.sections.map((s) => ({ s, r: s.getBoundingClientRect() })).filter((x) => x.r.height > 0);
    if (!visible.length) return { el: null, mode: 'after', rect: null };
    let best = visible[0];
    let bestDist = Infinity;
    for (const v of visible) {
      const d = Math.abs(clientY - (v.r.top + v.r.height / 2));
      if (d < bestDist) {
        best = v;
        bestDist = d;
      }
    }
    return { el: best.s, mode: clientY < best.r.top + best.r.height / 2 ? 'before' : 'after', rect: best.r };
  }

  private elementDrop(t: Element | null, clientY: number): DropTarget {
    let el = this.pick(t);
    if (!el) return this.sectionDrop(clientY);
    if (this.locked(el)) el = (el.closest('[data-vpe-sec]') as HTMLElement) || el;
    // Inline elements (links inside text) -> their block
    while (el.parentElement && el.parentElement.hasAttribute('data-vpe-path') && /^inline/.test(this.win.getComputedStyle(el).display) && el.tagName !== 'IMG') {
      el = el.parentElement;
    }
    const box = el.hasAttribute('data-cms-box') ? el : el.hasAttribute('data-vpe-sec') ? this.innerBox(el) : null;
    if (box && !this.locked(box)) {
      const last = Array.from(box.children).filter((c) => !c.classList.contains('vpe-mock')).pop() as HTMLElement | undefined;
      if (!last || clientY > last.getBoundingClientRect().bottom - 4) return { el: box, mode: 'inside' };
      if (el.hasAttribute('data-vpe-sec')) return { el: box, mode: 'inside' };
    }
    if (el.hasAttribute('data-vpe-sec') && !box) {
      const r = el.getBoundingClientRect();
      return { el, mode: clientY < r.top + r.height / 2 ? 'before' : 'after' };
    }
    const r = el.getBoundingClientRect();
    return { el, mode: clientY < r.top + r.height / 2 ? 'before' : 'after' };
  }

  private showDrop(t: DropTarget) {
    this.dropInside?.classList.remove('vpe-drop-inside');
    this.dropInside = null;
    if (!t.el) {
      this.hideDrop();
      return;
    }
    const r = t.el.getBoundingClientRect();
    const sx = this.win.scrollX;
    const sy = this.win.scrollY;
    if (t.mode === 'inside') {
      t.el.classList.add('vpe-drop-inside');
      this.dropInside = t.el;
      const last = Array.from(t.el.children).filter((c) => !c.classList.contains('vpe-mock')).pop() as HTMLElement | undefined;
      const y = last ? last.getBoundingClientRect().bottom + 2 : r.top + 8;
      Object.assign(this.dropLine.style, { display: 'block', top: `${y + sy - 2}px`, left: `${r.left + sx + 8}px`, width: `${Math.max(20, r.width - 16)}px` });
      return;
    }
    const y = t.mode === 'before' ? r.top : r.bottom;
    Object.assign(this.dropLine.style, { display: 'block', top: `${y + sy - 2}px`, left: `${r.left + sx}px`, width: `${r.width}px` });
  }

  private handleDragOver(e: DragEvent) {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes(TEMPLATE_MIME)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    const t = this.dragKind === 'section' ? this.sectionDrop(e.clientY) : this.elementDrop(e.target as Element, e.clientY);
    this.dropTarget = { el: t.el, mode: t.mode };
    this.showDrop(this.dropTarget);
  }

  private hideDrop() {
    this.dropLine.style.display = 'none';
    this.dropInside?.classList.remove('vpe-drop-inside');
    this.dropInside = null;
  }

  private handleDrop(e: DragEvent) {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes(TEMPLATE_MIME)) return;
    e.preventDefault();
    const id = e.dataTransfer.getData(TEMPLATE_MIME);
    const block = id ? this.cb.resolveBlock(id) : null;
    const target =
      this.dropTarget || (block?.kind === 'section' ? this.sectionDrop(e.clientY) : this.elementDrop(e.target as Element, e.clientY));
    this.hideDrop();
    this.dropTarget = null;
    if (block) this.insertBlock(block, { el: target.el, mode: target.mode });
  }
}
