/**
 * Visual Page Editor — the engine that runs inside the editing <iframe>.
 *
 * The iframe shows the real public page (same CSS, same markup). Only the "region" between the site header and
 * the footer can be edited; it is delimited by two HTML comments so no wrapper element changes the page layout.
 * Page scripts are removed in the editor, so runtime content (news lists, tickers) never leaks into a saved page.
 */
import { wrapForTopLevel } from './templates';

export const REGION_START = 'vpe:region-start';
export const REGION_END = 'vpe:region-end';
export const TEMPLATE_MIME = 'application/x-vpe-template';

/** Containers that script.js fills from the database (news, gallery). Their content is edited elsewhere. */
const LOCKED_SELECTOR = '#homeNewsList, #newsList, #newsFilters, #newsArticle, #lifeFilters, #lifeGalleryGrid';
const TEXT_BLOCKS = 'h1,h2,h3,h4,h5,h6,p,li,blockquote,figcaption,td,th,dt,dd,a,button,label';
const TEXT_INLINE = 'span,small,strong,em,b,i';
const SINGLE_LINE = new Set(['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'A', 'BUTTON', 'LABEL', 'TH', 'DT']);

const EDITOR_CSS = `
html { scroll-behavior: auto !important; }
[data-vpe-sec].vpe-sec-hover { outline: 1px dashed rgba(212,175,55,.9) !important; outline-offset: -1px; }
[data-vpe-sec].vpe-sec-sel { outline: 2px solid #D4AF37 !important; outline-offset: -2px; }
.vpe-hover { outline: 2px dashed rgba(37,99,235,.6) !important; outline-offset: 2px; cursor: text !important; }
img.vpe-hover { cursor: pointer !important; }
.vpe-sel { outline: 2px solid #2563eb !important; outline-offset: 2px; }
[contenteditable="true"] { outline: 2px solid #2563eb !important; outline-offset: 2px; cursor: text !important; caret-color: #2563eb; background-color: rgba(37,99,235,.04); }
.vpe-locked-hover { outline: 2px dashed #94a3b8 !important; cursor: not-allowed !important; }
[data-vpe-top][hidden], [data-vpe-top] [hidden] { display: block !important; opacity: .5; }
a, button { cursor: default; }
#vpe-toolbar { position: absolute; z-index: 2147483646; display: none; align-items: center; gap: 2px; padding: 3px; border-radius: 10px;
  background: #0f172a; box-shadow: 0 6px 18px rgba(15,23,42,.35); font: 600 11px/1 Inter, system-ui, sans-serif; }
#vpe-toolbar .vpe-tb-name { color: #fde68a; padding: 0 8px; max-width: 220px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
#vpe-toolbar button { all: unset; cursor: pointer; color: #e2e8f0; width: 26px; height: 24px; display: inline-flex; align-items: center;
  justify-content: center; border-radius: 7px; font-size: 13px; }
#vpe-toolbar button:hover { background: rgba(255,255,255,.14); color: #fff; }
#vpe-toolbar button[disabled] { opacity: .3; pointer-events: none; }
#vpe-toolbar button.vpe-danger:hover { background: #e11d48; }
#vpe-drop { position: absolute; z-index: 2147483646; height: 4px; border-radius: 4px; background: #2563eb; pointer-events: none; display: none;
  box-shadow: 0 0 0 3px rgba(37,99,235,.25); }
`;

export type SelectionKind = 'text' | 'image' | 'section';
export interface FrameSelection {
  kind: SelectionKind;
  tag: string;
  sectionIndex: number;
  sectionLabel: string;
  canMoveUp: boolean;
  canMoveDown: boolean;
  /** text: element is (inside) a link */
  href: string | null;
  /** image */
  src?: string;
  alt?: string;
}
export interface SectionInfo {
  index: number;
  label: string;
  hidden: boolean;
  locked: boolean;
}
export interface FrameCallbacks {
  onChange: () => void;
  onSelect: (sel: FrameSelection | null) => void;
  onSectionsChange: (sections: SectionInfo[]) => void;
  onDropTemplate: (templateId: string, refIndex: number | null, position: 'before' | 'after') => void;
  onShortcut: (key: 'undo' | 'redo' | 'save') => void;
  onNotice: (message: string) => void;
}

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

export class EditorFrame {
  private doc: Document;
  private win: Window;
  private cb: FrameCallbacks;
  private start!: Comment;
  private end!: Comment;
  private sections: HTMLElement[] = [];
  private selectedSection: HTMLElement | null = null;
  private selectedEl: HTMLElement | null = null;
  private selectedKind: SelectionKind | null = null;
  private editing: HTMLElement | null = null;
  private editStartHtml = '';
  private hoverEl: HTMLElement | null = null;
  private hoverSec: HTMLElement | null = null;
  private toolbar!: HTMLDivElement;
  private dropLine!: HTMLDivElement;
  private dropTarget: { index: number | null; position: 'before' | 'after' } | null = null;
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

  /* ------------------------------------------------------------ region + sections */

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
    if (!el) return false;
    const top = el.closest('[data-vpe-top]');
    return Boolean(top);
  }

  private annotate() {
    this.doc.querySelectorAll('[data-vpe-top],[data-vpe-sec]').forEach((e) => {
      e.removeAttribute('data-vpe-top');
      e.removeAttribute('data-vpe-sec');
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
    this.sections = sections.filter((s) => s.tagName !== 'SCRIPT' && s.tagName !== 'STYLE');
    this.sections.forEach((s) => s.setAttribute('data-vpe-sec', ''));
    this.cb.onSectionsChange(this.sections.map((s, i) => this.sectionInfo(s, i)));
  }

  private sectionInfo(s: HTMLElement, index: number): SectionInfo {
    return { index, label: this.labelFor(s), hidden: s.hasAttribute('hidden'), locked: Boolean(s.querySelector(LOCKED_SELECTOR) || s.matches(LOCKED_SELECTOR)) };
  }

  private labelFor(s: HTMLElement): string {
    const h = s.querySelector('h1,h2,h3');
    const text = (h?.textContent || s.querySelector('p,figcaption')?.textContent || '').replace(/\s+/g, ' ').trim();
    if (text) return text.length > 48 ? `${text.slice(0, 46)}…` : text;
    if (s.querySelector('img')) return 'Image';
    if (s.tagName === 'HR') return 'Divider';
    const cls = (s.getAttribute('class') || '').split(/\s+/).find((c) => c && !c.startsWith('vpe-'));
    return cls ? cls.replace(/[-_]+/g, ' ') : s.tagName.toLowerCase();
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

  /** Replace the editable region (undo/redo, restore a version). */
  setRegion(html: string) {
    this.finishEdit();
    this.clearSelection();
    for (const n of this.regionNodes()) n.parentNode?.removeChild(n);
    const tpl = this.doc.createElement('template');
    tpl.innerHTML = html; // template content is inert: nothing runs while parsing
    this.end.parentNode!.insertBefore(this.doc.importNode(tpl.content, true), this.end);
    this.annotate();
  }

  /* ------------------------------------------------------------ chrome (toolbar, drop line) */

  private buildChrome() {
    const tb = this.doc.createElement('div');
    tb.id = 'vpe-toolbar';
    tb.innerHTML =
      '<span class="vpe-tb-name"></span>' +
      '<button type="button" data-act="up" title="Move section up">&#8593;</button>' +
      '<button type="button" data-act="down" title="Move section down">&#8595;</button>' +
      '<button type="button" data-act="dup" title="Duplicate section">&#10697;</button>' +
      '<button type="button" data-act="del" class="vpe-danger" title="Delete section">&#128465;</button>';
    tb.addEventListener('mousedown', (e) => e.preventDefault());
    tb.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button');
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      const i = this.selectedSectionIndex();
      if (i < 0) return;
      const act = btn.getAttribute('data-act');
      if (act === 'up') this.moveSection(i, 'up');
      if (act === 'down') this.moveSection(i, 'down');
      if (act === 'dup') this.duplicateSection(i);
      if (act === 'del') this.deleteSection(i);
    });
    this.doc.body.appendChild(tb); // after the footer: never part of the saved region
    this.toolbar = tb;
    const drop = this.doc.createElement('div');
    drop.id = 'vpe-drop';
    this.doc.body.appendChild(drop);
    this.dropLine = drop;
  }

  private positionToolbar() {
    const s = this.selectedSection;
    if (!s || !s.isConnected) {
      this.toolbar.style.display = 'none';
      return;
    }
    const r = s.getBoundingClientRect();
    const sx = this.win.scrollX;
    const sy = this.win.scrollY;
    this.toolbar.style.display = 'flex';
    const tbw = this.toolbar.offsetWidth;
    const viewportW = this.doc.documentElement.clientWidth;
    const left = Math.max(6, Math.min(r.right + sx - tbw - 6, viewportW + sx - tbw - 6));
    const top = Math.max(sy + 6, r.top + sy + 6);
    this.toolbar.style.left = `${left}px`;
    this.toolbar.style.top = `${Math.min(top, r.bottom + sy - 30)}px`;
    const i = this.selectedSectionIndex();
    (this.toolbar.querySelector('.vpe-tb-name') as HTMLElement).textContent = this.labelFor(s);
    (this.toolbar.querySelector('[data-act="up"]') as HTMLButtonElement).disabled = !this.canMove(i, 'up');
    (this.toolbar.querySelector('[data-act="down"]') as HTMLButtonElement).disabled = !this.canMove(i, 'down');
  }

  /* ------------------------------------------------------------ events */

  private on<K extends keyof DocumentEventMap>(type: K, fn: (e: DocumentEventMap[K]) => void, opts?: AddEventListenerOptions) {
    this.doc.addEventListener(type, fn as EventListener, opts);
    this.disposers.push(() => this.doc.removeEventListener(type, fn as EventListener, opts));
  }

  private bind() {
    this.on('mouseover', (e) => this.handleHover(e.target as HTMLElement));
    this.on('mouseleave', () => this.setHover(null, null));
    this.on('mousedown', (e) => this.handleMouseDown(e), { capture: true });
    this.on('click', (e) => this.handleClick(e), { capture: true });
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

  private textTarget(t: HTMLElement): HTMLElement | null {
    if (!this.inRegion(t) || this.locked(t)) return null;
    const block = t.closest(TEXT_BLOCKS) as HTMLElement | null;
    if (block && this.inRegion(block)) {
      // A link/button that wraps block content (e.g. a whole card) is not a text field: edit the inner text instead
      if ((block.tagName === 'A' || block.tagName === 'BUTTON') && block.querySelector('h1,h2,h3,h4,h5,h6,p,div,img')) return null;
      return block;
    }
    const inline = t.closest(TEXT_INLINE) as HTMLElement | null;
    if (inline && this.inRegion(inline) && (inline.textContent || '').trim()) return inline;
    return null;
  }

  private sectionOf(el: Element | null): HTMLElement | null {
    let n: Element | null = el;
    while (n) {
      if (n.hasAttribute && n.hasAttribute('data-vpe-sec')) return n as HTMLElement;
      n = n.parentElement;
    }
    return null;
  }

  private setHover(el: HTMLElement | null, sec: HTMLElement | null, lockedHover = false) {
    if (this.hoverEl && this.hoverEl !== el) this.hoverEl.classList.remove('vpe-hover', 'vpe-locked-hover');
    if (this.hoverSec && this.hoverSec !== sec) this.hoverSec.classList.remove('vpe-sec-hover');
    this.hoverEl = el;
    this.hoverSec = sec;
    if (el && el !== this.editing) el.classList.add(lockedHover ? 'vpe-locked-hover' : 'vpe-hover');
    if (sec && sec !== this.selectedSection) sec.classList.add('vpe-sec-hover');
  }

  private handleHover(t: HTMLElement) {
    if (!this.inRegion(t)) return this.setHover(null, null);
    const sec = this.sectionOf(t);
    if (this.locked(t)) return this.setHover(t.closest(LOCKED_SELECTOR) as HTMLElement, sec, true);
    if (t.tagName === 'IMG') return this.setHover(t, sec);
    this.setHover(this.textTarget(t), sec);
  }

  private handleMouseDown(e: MouseEvent) {
    const t = e.target as HTMLElement;
    if (this.toolbar.contains(t)) return;
    if (!this.inRegion(t)) return;
    const target = t.tagName === 'IMG' ? null : this.textTarget(t);
    if (target && target !== this.editing) {
      // Turn on editing before the click lands, so the caret goes exactly where the user clicked
      this.finishEdit();
      this.select(target, 'text');
      this.startEdit(target);
    }
  }

  private handleClick(e: MouseEvent) {
    const t = e.target as HTMLElement;
    if (this.toolbar.contains(t)) return;
    // Never navigate or submit inside the editor
    if (t.closest('a,button,input,label,summary')) e.preventDefault();
    if (!this.inRegion(t)) {
      this.finishEdit();
      if (t.closest('header,footer')) this.cb.onNotice('The header and footer are shared by every page, so they are not edited here.');
      return;
    }
    if (this.locked(t)) {
      this.finishEdit();
      this.select(this.sectionOf(t), 'section');
      this.cb.onNotice('This list fills in automatically. Edit it in News & Announcements or Life at CMS.');
      return;
    }
    if (t.tagName === 'IMG') {
      e.preventDefault();
      this.finishEdit();
      this.select(t, 'image');
      return;
    }
    if (this.textTarget(t)) return; // handled on mousedown
    this.finishEdit();
    this.select(this.sectionOf(t), 'section');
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
      if (e.key === 'Enter' && (SINGLE_LINE.has(this.editing.tagName) || !e.shiftKey)) {
        if (SINGLE_LINE.has(this.editing.tagName) || this.editing.tagName === 'LI' || this.editing.tagName === 'P') {
          if (e.shiftKey && !SINGLE_LINE.has(this.editing.tagName)) return; // Shift+Enter = line break in paragraphs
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
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && this.selectedKind === 'section') {
      e.preventDefault();
      const i = this.selectedSectionIndex();
      if (i >= 0) this.deleteSection(i);
    }
  }

  /* ------------------------------------------------------------ selection + text editing */

  private clearSelection() {
    this.selectedEl?.classList.remove('vpe-sel');
    this.selectedSection?.classList.remove('vpe-sec-sel');
    this.selectedEl = null;
    this.selectedSection = null;
    this.selectedKind = null;
    this.positionToolbar();
    this.cb.onSelect(null);
  }

  private select(el: HTMLElement | null, kind: SelectionKind) {
    if (!el) return this.clearSelection();
    this.selectedEl?.classList.remove('vpe-sel');
    this.selectedSection?.classList.remove('vpe-sec-sel');
    const sec = kind === 'section' ? el : this.sectionOf(el);
    this.selectedKind = kind;
    this.selectedEl = kind === 'section' ? null : el;
    this.selectedSection = sec;
    if (kind === 'image') el.classList.add('vpe-sel');
    sec?.classList.remove('vpe-sec-hover');
    sec?.classList.add('vpe-sec-sel');
    this.positionToolbar();
    this.emitSelection();
  }

  private emitSelection() {
    const kind = this.selectedKind;
    if (!kind) return this.cb.onSelect(null);
    const i = this.selectedSectionIndex();
    const el = this.selectedEl;
    const link = el ? (el.closest('a') as HTMLAnchorElement | null) : null;
    this.cb.onSelect({
      kind,
      tag: (el || this.selectedSection)?.tagName.toLowerCase() || '',
      sectionIndex: i,
      sectionLabel: this.selectedSection ? this.labelFor(this.selectedSection) : '',
      canMoveUp: this.canMove(i, 'up'),
      canMoveDown: this.canMove(i, 'down'),
      href: link && this.inRegion(link) ? link.getAttribute('href') : null,
      src: el && kind === 'image' ? el.getAttribute('src') || '' : undefined,
      alt: el && kind === 'image' ? el.getAttribute('alt') || '' : undefined,
    });
  }

  private startEdit(el: HTMLElement) {
    this.editing = el;
    this.editStartHtml = el.innerHTML;
    el.classList.remove('vpe-hover');
    el.setAttribute('contenteditable', 'true');
    el.setAttribute('spellcheck', 'true');
    el.focus({ preventScroll: true });
  }

  /** End inline editing; reports a change when the text was modified. */
  finishEdit() {
    const el = this.editing;
    if (!el) return;
    this.editing = null;
    el.removeAttribute('contenteditable');
    el.removeAttribute('spellcheck');
    if (el.innerHTML !== this.editStartHtml) {
      if (this.selectedSection && this.selectedSection.isConnected) this.positionToolbar();
      this.changed(false);
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  private changed(_reannotate = true) {
    this.annotate(); // section labels follow edited headings
    this.positionToolbar();
    this.cb.onChange();
  }

  private selectedSectionIndex() {
    return this.selectedSection ? this.sections.indexOf(this.selectedSection) : -1;
  }

  /* ------------------------------------------------------------ section operations */

  canMove(i: number, dir: 'up' | 'down') {
    const s = this.sections[i];
    const n = this.sections[dir === 'up' ? i - 1 : i + 1];
    return Boolean(s && n && n.parentElement === s.parentElement);
  }

  moveSection(i: number, dir: 'up' | 'down') {
    if (!this.canMove(i, dir)) return;
    const s = this.sections[i];
    const n = this.sections[dir === 'up' ? i - 1 : i + 1];
    this.finishEdit();
    if (dir === 'up') n.parentElement!.insertBefore(s, n);
    else n.parentElement!.insertBefore(s, n.nextSibling);
    this.changed();
    this.select(s, 'section');
    s.scrollIntoView({ block: 'nearest' });
  }

  /** Drag-and-drop reorder from the Sections panel. Only within the same area of the page. */
  moveSectionTo(from: number, to: number): boolean {
    const s = this.sections[from];
    const target = this.sections[to];
    if (!s || !target || s === target) return false;
    if (s.parentElement !== target.parentElement) {
      this.cb.onNotice('That section is in a different part of the page. Use the arrows to move it within its own area.');
      return false;
    }
    this.finishEdit();
    if (from < to) target.parentElement!.insertBefore(s, target.nextSibling);
    else target.parentElement!.insertBefore(s, target);
    this.changed();
    this.select(s, 'section');
    return true;
  }

  duplicateSection(i: number) {
    const s = this.sections[i];
    if (!s) return;
    this.finishEdit();
    const copy = cleanClone(s) as HTMLElement;
    // ids must stay unique (page scripts look elements up by id)
    [copy, ...Array.from(copy.querySelectorAll('[id]'))].forEach((n) => n.removeAttribute('id'));
    s.parentElement!.insertBefore(copy, s.nextSibling);
    this.changed();
    this.select(copy, 'section');
  }

  deleteSection(i: number) {
    const s = this.sections[i];
    if (!s) return;
    if (this.sections.length <= 1) {
      this.cb.onNotice('A page needs at least one section.');
      return;
    }
    this.finishEdit();
    s.remove();
    this.clearSelection();
    this.changed();
  }

  selectSection(i: number) {
    const s = this.sections[i];
    if (!s) return;
    this.finishEdit();
    this.select(s, 'section');
    s.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  /** Insert a catalog template before/after a section (or at the end of the page content). */
  insertTemplate(innerHtml: string, refIndex: number | null, position: 'before' | 'after' = 'after') {
    this.finishEdit();
    let ref = refIndex !== null ? this.sections[refIndex] : null;
    if (!ref) {
      ref = this.sections[this.sections.length - 1] || null;
      position = 'after';
    }
    const parent = ref ? ref.parentElement! : (this.end.parentNode as HTMLElement);
    const topLevel = parent === this.doc.body;
    const tpl = this.doc.createElement('template');
    tpl.innerHTML = topLevel ? wrapForTopLevel(innerHtml) : innerHtml;
    const node = tpl.content.firstElementChild as HTMLElement | null;
    if (!node) return;
    const el = this.doc.importNode(node, true);
    if (!ref) parent.insertBefore(el, this.end);
    else parent.insertBefore(el, position === 'before' ? ref : ref.nextSibling);
    this.changed();
    this.select(el, 'section');
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  /* ------------------------------------------------------------ element operations (inspector) */

  replaceSelectedImage(url: string) {
    const img = this.selectedKind === 'image' ? (this.selectedEl as HTMLImageElement | null) : null;
    if (!img) return;
    img.setAttribute('src', url);
    img.removeAttribute('srcset');
    img.removeAttribute('sizes');
    // <picture> sources would keep showing the old image
    if (img.parentElement?.tagName === 'PICTURE') img.parentElement.querySelectorAll('source').forEach((s) => s.remove());
    this.changed(false);
    this.emitSelection();
  }

  setSelectedAlt(alt: string) {
    const img = this.selectedKind === 'image' ? this.selectedEl : null;
    if (!img || img.getAttribute('alt') === alt) return;
    img.setAttribute('alt', alt);
    this.changed(false);
    this.emitSelection();
  }

  setSelectedLink(href: string) {
    const el = this.selectedEl;
    const link = el ? (el.closest('a') as HTMLAnchorElement | null) : null;
    if (!link || !this.inRegion(link)) return;
    const clean = href.trim();
    if (/^\s*(javascript|data|vbscript):/i.test(clean)) {
      this.cb.onNotice('That link type is not allowed.');
      return;
    }
    if (link.getAttribute('href') === clean) return;
    link.setAttribute('href', clean);
    this.changed(false);
    this.emitSelection();
  }

  /** Bold / italic / remove formatting on the text being edited. */
  format(cmd: 'bold' | 'italic' | 'removeFormat') {
    if (!this.editing) return;
    this.doc.execCommand(cmd, false);
  }

  removeSelectedElement() {
    const el = this.selectedEl;
    if (!el) return;
    this.finishEdit();
    const parentSec = this.sectionOf(el);
    el.remove();
    this.changed();
    if (parentSec && parentSec.isConnected) this.select(parentSec, 'section');
    else this.clearSelection();
  }

  /* ------------------------------------------------------------ drag a template onto the canvas */

  private nearestDrop(clientY: number): { index: number | null; position: 'before' | 'after'; y: number; left: number; width: number } {
    const visible = this.sections.map((s, i) => ({ s, i, r: s.getBoundingClientRect() })).filter((x) => x.r.height > 0);
    if (!visible.length) return { index: null, position: 'after', y: 0, left: 0, width: this.doc.documentElement.clientWidth };
    let best = visible[0];
    let bestDist = Infinity;
    for (const v of visible) {
      const mid = v.r.top + v.r.height / 2;
      const d = Math.abs(clientY - mid);
      if (d < bestDist) {
        best = v;
        bestDist = d;
      }
    }
    const before = clientY < best.r.top + best.r.height / 2;
    return {
      index: best.i,
      position: before ? 'before' : 'after',
      y: (before ? best.r.top : best.r.bottom) + this.win.scrollY,
      left: best.r.left + this.win.scrollX,
      width: best.r.width,
    };
  }

  private handleDragOver(e: DragEvent) {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes(TEMPLATE_MIME)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    const d = this.nearestDrop(e.clientY);
    this.dropTarget = { index: d.index, position: d.position };
    Object.assign(this.dropLine.style, { display: 'block', top: `${d.y - 2}px`, left: `${d.left}px`, width: `${d.width}px` });
  }

  private hideDrop() {
    this.dropLine.style.display = 'none';
  }

  private handleDrop(e: DragEvent) {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes(TEMPLATE_MIME)) return;
    e.preventDefault();
    this.hideDrop();
    const id = e.dataTransfer.getData(TEMPLATE_MIME);
    const target = this.dropTarget || this.nearestDrop(e.clientY);
    if (id) this.cb.onDropTemplate(id, target.index, target.position);
    this.dropTarget = null;
  }
}
