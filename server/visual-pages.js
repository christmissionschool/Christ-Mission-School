'use strict';
/**
 * Visual Page Editor — server side.
 *
 * Every editable public page is a static HTML file shaped like:
 *     <head>… <body> <header id="siteHeader">…</header>  [EDITABLE REGION]  <footer …>…</footer> <script>…
 * The Super Admin edits only the region between the site header and the footer. The header (navigation),
 * footer, <head> and scripts always come from the file in the repository, so an edit can never break
 * navigation or remove the site's JavaScript.
 *
 * Storage (visual-pages.json), per page slug:
 *   draft:     { region, styles, baseHash, updatedAt, updatedBy }   — work in progress, never shown to visitors
 *   published: { region, styles, baseHash, version, publishedAt, publishedBy } — what visitors see
 *   history:   [ { region, styles, version, publishedAt, publishedBy } ]  — earlier published versions (newest first)
 * `styles` is the Styling Studio map (data-cms-id -> per-device whitelisted properties, see page-styles.js).
 *
 * Serving: if a page has a published region, the visitor gets the repository file with its region replaced.
 * If anything goes wrong (file missing, markers not found) the original file is served unchanged.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const sanitizeHtml = require('sanitize-html');
const { cleanStyles, compileCss, pruneStyles } = require('./page-styles');

const ROOT = path.join(__dirname, '..');
const HISTORY_LIMIT = 10;
const MAX_REGION_BYTES = 600 * 1024;
const MAX_STYLES_BYTES = 300 * 1024;
const PREVIEW_TTL_MS = 30 * 60 * 1000;

/** Pages the editor may change. Pages that run forms or payments (admissions, payment, status, careers-apply) are excluded. */
const EDITABLE_PAGES = {
  home: { file: 'index.html', title: 'Home', paths: ['/', '/index.html', '/index'] },
  'about-us': { file: 'about-us.html', title: 'About Us', paths: ['/about-us.html', '/about-us'] },
  'our-mission': { file: 'our-mission.html', title: 'Our Mission', paths: ['/our-mission.html', '/our-mission'] },
  academics: { file: 'academics.html', title: 'Academics', paths: ['/academics.html', '/academics'] },
  'life-at-cms': { file: 'life-at-cms.html', title: 'Life at CMS', paths: ['/life-at-cms.html', '/life-at-cms'] },
  news: { file: 'news.html', title: 'News', paths: ['/news.html', '/news'] },
  careers: { file: 'careers.html', title: 'Careers', paths: ['/careers.html', '/careers'] },
};

const PATH_TO_SLUG = {};
for (const [slug, cfg] of Object.entries(EDITABLE_PAGES)) for (const p of cfg.paths) PATH_TO_SLUG[p] = slug;

function slugForPath(rawPath) {
  let p = rawPath || '/';
  try {
    p = decodeURIComponent(p);
  } catch {
    /* keep raw */
  }
  p = p.replace(/\/+/g, '/').toLowerCase();
  if (p.length > 1) p = p.replace(/\/$/, '');
  return Object.prototype.hasOwnProperty.call(PATH_TO_SLUG, p) ? PATH_TO_SLUG[p] : null;
}

/* ------------------------------------------------------------------ file splitting */

const fileCache = new Map(); // file -> { mtimeMs, html }
function readPageFile(slug) {
  const cfg = EDITABLE_PAGES[slug];
  if (!cfg) return null;
  const full = path.join(ROOT, cfg.file);
  try {
    const st = fs.statSync(full);
    const hit = fileCache.get(full);
    if (hit && hit.mtimeMs === st.mtimeMs) return hit.html;
    const html = fs.readFileSync(full, 'utf8');
    fileCache.set(full, { mtimeMs: st.mtimeMs, html });
    return html;
  } catch {
    return null;
  }
}

/** Split a page into { before, region, after }; null when the expected header/footer markers are missing. */
function splitPage(html) {
  if (typeof html !== 'string') return null;
  const headerOpen = html.search(/<header\b[^>]*\bid=["']siteHeader["'][^>]*>/i);
  if (headerOpen === -1) return null;
  const headerCloseIdx = html.indexOf('</header>', headerOpen);
  if (headerCloseIdx === -1) return null;
  const regionStart = headerCloseIdx + '</header>'.length;
  const footerRel = html.slice(regionStart).search(/<footer\b/i);
  if (footerRel === -1) return null;
  const regionEnd = regionStart + footerRel;
  return { before: html.slice(0, regionStart), region: html.slice(regionStart, regionEnd), after: html.slice(regionEnd) };
}

const hash = (s) => crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, 16);

/* ------------------------------------------------------------------ sanitizing */

const SVG_TAGS = ['svg', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'g', 'ellipse', 'defs', 'lineargradient', 'radialgradient', 'stop', 'title', 'desc', 'use', 'symbol', 'clippath', 'mask'];
const SVG_ATTRS = [
  'viewbox', 'viewBox', 'xmlns', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray',
  'stroke-dashoffset', 'stroke-miterlimit', 'stroke-opacity', 'fill-opacity', 'fill-rule', 'clip-rule', 'clip-path', 'mask',
  'd', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'x2', 'y1', 'y2', 'points', 'width', 'height', 'transform', 'opacity',
  'offset', 'stop-color', 'stop-opacity', 'gradientunits', 'gradientUnits', 'gradienttransform', 'gradientTransform',
  'preserveaspectratio', 'preserveAspectRatio', 'focusable', 'href', 'xlink:href',
];
const ALLOWED_IFRAME_HOSTS = ['www.youtube.com', 'www.youtube-nocookie.com', 'youtube.com', 'player.vimeo.com', 'www.google.com', 'maps.google.com'];

const SANITIZE_OPTIONS = {
  allowedTags: [
    'section', 'main', 'div', 'span', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'a', 'img', 'picture', 'source', 'figure',
    'figcaption', 'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'strong', 'em', 'b', 'i', 'u', 's', 'small', 'mark', 'sup', 'sub', 'br',
    'hr', 'blockquote', 'cite', 'q', 'abbr', 'time', 'address', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
    'caption', 'colgroup', 'col', 'article', 'aside', 'header', 'nav', 'button', 'video', 'iframe', 'details', 'summary',
    ...SVG_TAGS,
  ],
  allowedAttributes: {
    '*': ['class', 'id', 'style', 'title', 'role', 'lang', 'dir', 'tabindex', 'hidden', 'aria-*', 'data-*'],
    a: ['href', 'target', 'rel', 'download'],
    img: ['src', 'srcset', 'sizes', 'alt', 'width', 'height', 'loading', 'decoding', 'fetchpriority'],
    source: ['src', 'srcset', 'type', 'media', 'sizes'],
    video: ['src', 'poster', 'controls', 'autoplay', 'muted', 'loop', 'playsinline', 'preload', 'width', 'height'],
    iframe: ['src', 'width', 'height', 'allow', 'allowfullscreen', 'loading', 'referrerpolicy', 'frameborder'],
    button: ['type'],
    td: ['colspan', 'rowspan'],
    th: ['colspan', 'rowspan', 'scope'],
    col: ['span'],
    time: ['datetime'],
    details: ['open'],
    ...Object.fromEntries(SVG_TAGS.map((t) => [t, SVG_ATTRS])),
  },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowedSchemesAppliedToAttributes: ['href', 'src', 'srcset', 'poster', 'xlink:href'],
  allowProtocolRelative: false,
  allowedIframeHostnames: ALLOWED_IFRAME_HOSTS,
  // Real boolean attributes must survive with an empty value ("hidden" keeps script-filled sections hidden until ready)
  nonBooleanAttributes: sanitizeHtml.defaults.nonBooleanAttributes.filter(
    (a) => !['hidden', 'controls', 'autoplay', 'muted', 'loop', 'playsinline', 'allowfullscreen', 'open', 'download'].includes(a)
  ),
  // Keep inline styles exactly as written (dangerous values are removed in transformTags)
  parseStyleAttributes: false,
  allowIframeRelativeUrls: false,
  parser: { lowerCaseAttributeNames: false },
  // Keep the page's markup as written (no self-closing rewrite of void tags beyond HTML rules)
  selfClosing: ['img', 'br', 'hr', 'source', 'col', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'ellipse', 'stop', 'use'],
  transformTags: {
    '*': (tagName, attribs) => {
      const out = {};
      for (const [k, v] of Object.entries(attribs)) {
        const key = k.toLowerCase();
        if (key.startsWith('on')) continue; // event handlers
        if (key === 'contenteditable' || key === 'spellcheck' || key === 'draggable') continue; // editor leftovers
        if (key.startsWith('data-vpe')) continue; // editor-only markers
        if (key === 'class') {
          const cls = String(v).split(/\s+/).filter((c) => c && !c.startsWith('vpe-')).join(' ');
          if (cls) out[k] = cls;
          continue;
        }
        if (key === 'style' && /expression\s*\(|javascript:|vbscript:|-moz-binding|behavior\s*:/i.test(String(v))) continue;
        out[k] = v;
      }
      if (tagName === 'a' && out.target === '_blank') out.rel = 'noopener noreferrer';
      return { tagName, attribs: out };
    },
  },
};

function sanitizeRegion(html) {
  return sanitizeHtml(String(html || ''), SANITIZE_OPTIONS);
}

/* ------------------------------------------------------------------ store + serving */

/** Repository file with its region replaced and the page's compiled styles added to <head>. */
function composePage(parts, region, styles, extraHead = '') {
  const css = compileCss(styles || {});
  const head = (css ? `<style id="cms-page-styles">\n${css}</style>` : '') + extraHead;
  const before = head && /<\/head>/i.test(parts.before) ? parts.before.replace(/<\/head>/i, `${head}</head>`) : parts.before;
  return before + region + parts.after;
}

/** Short, human-readable change summary for the audit log (sizes, text and styled-element counts). */
function changeSummary(prev, next) {
  const text = (h) => String(h || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  const kb = (h) => `${(Buffer.byteLength(String(h || '')) / 1024).toFixed(1)} KB`;
  const styled = (st) => Object.keys(st || {}).length;
  const sections = (h) => (String(h || '').match(/<section\b/gi) || []).length;
  if (!prev) return `First edit of this page: ${kb(next.region)}, ${sections(next.region)} sections, ${styled(next.styles)} styled elements.`;
  const parts = [];
  if (prev.region === next.region) parts.push('content unchanged');
  else {
    const a = text(prev.region).split(' ').length;
    const b = text(next.region).split(' ').length;
    parts.push(`content ${kb(prev.region)} → ${kb(next.region)} (${b - a >= 0 ? '+' : ''}${b - a} words)`);
    if (sections(prev.region) !== sections(next.region)) parts.push(`sections ${sections(prev.region)} → ${sections(next.region)}`);
  }
  const sa = JSON.stringify(prev.styles || {});
  const sb = JSON.stringify(next.styles || {});
  parts.push(sa === sb ? 'styles unchanged' : `styled elements ${styled(prev.styles)} → ${styled(next.styles)}`);
  return parts.join('; ') + '.';
}

function createVisualPages({ store, auditLog }) {
  const all = () => store.getVisualPages() || {};
  const entry = (map, slug) => (Object.prototype.hasOwnProperty.call(map, slug) ? map[slug] : {});

  /** Full HTML for a visitor, or null when the page has no published edit (serve the file as it is). */
  function publishedHtmlForPath(rawPath) {
    const slug = slugForPath(rawPath);
    if (!slug) return null;
    const pub = entry(all(), slug).published;
    if (!pub || typeof pub.region !== 'string') return null;
    const parts = splitPage(readPageFile(slug));
    if (!parts) return null; // markers missing: never risk a broken page
    return composePage(parts, pub.region, pub.styles);
  }

  function middleware() {
    return (req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      let html;
      try {
        html = publishedHtmlForPath(req.path);
      } catch {
        html = null;
      }
      if (!html) return next();
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('X-Page-Override', 'published');
      res.type('html').send(html);
    };
  }

  function pageInfo(slug, map) {
    const cfg = EDITABLE_PAGES[slug];
    const e = entry(map, slug);
    const parts = splitPage(readPageFile(slug));
    const baseHash = parts ? hash(parts.region) : null;
    const staleOf = (x) => Boolean(x && x.baseHash && baseHash && x.baseHash !== baseHash);
    return {
      slug,
      title: cfg.title,
      path: cfg.paths[0],
      editable: Boolean(parts),
      hasDraft: Boolean(e.draft),
      draftUpdatedAt: e.draft ? e.draft.updatedAt : null,
      draftUpdatedBy: e.draft ? e.draft.updatedBy : null,
      published: e.published
        ? { version: e.published.version, publishedAt: e.published.publishedAt, publishedBy: e.published.publishedBy }
        : null,
      // The repository file changed after this edit was made (a developer update is hidden by the edit)
      publishedStale: staleOf(e.published),
      draftStale: staleOf(e.draft),
      history: (e.history || []).map((h) => ({ version: h.version, publishedAt: h.publishedAt, publishedBy: h.publishedBy })),
    };
  }

  function actor(req) {
    return typeof req.adminUser === 'string' && req.adminUser ? req.adminUser : 'Super Admin';
  }

  function cleanIncomingRegion(raw) {
    if (typeof raw !== 'string') return { error: 'Page content is missing.' };
    if (Buffer.byteLength(raw, 'utf8') > MAX_REGION_BYTES) return { error: 'The page is too large to save.' };
    const clean = sanitizeRegion(raw);
    if (!clean.trim()) return { error: 'The page would be empty. Add at least one section before saving.' };
    return { value: clean };
  }

  /** Whitelisted styles of elements that are still on the page. */
  function cleanIncomingStyles(raw, region) {
    if (raw === undefined || raw === null) return { value: {} };
    let size = 0;
    try {
      size = Buffer.byteLength(JSON.stringify(raw), 'utf8');
    } catch {
      return { error: 'Page styles could not be read.' };
    }
    if (size > MAX_STYLES_BYTES) return { error: 'The page has too many style settings to save.' };
    return { value: pruneStyles(cleanStyles(raw), region) };
  }

  // Preview of unsaved work, opened in a new tab: kept in memory for 30 minutes, Super Admin only.
  const previews = new Map(); // token -> { slug, html, expires }
  function storePreview(slug, html) {
    const now = Date.now();
    for (const [k, v] of previews) if (v.expires < now) previews.delete(k);
    while (previews.size >= 40) previews.delete(previews.keys().next().value);
    const token = crypto.randomBytes(18).toString('hex');
    previews.set(token, { slug, html, expires: now + PREVIEW_TTL_MS });
    return token;
  }

  function register(app, requireSuperAdmin) {
    const guard = (req, res) => {
      const slug = req.params.slug;
      if (!Object.prototype.hasOwnProperty.call(EDITABLE_PAGES, slug)) {
        res.status(404).json({ success: false, message: 'This page cannot be edited.' });
        return null;
      }
      return slug;
    };

    // Blank page at the site root that the studio writes the editing canvas into, so relative links in the
    // page (styles.css, assets/…) resolve exactly as on the live site. Contains no data.
    app.get('/studio-canvas.html', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      res.type('html').send('<!doctype html><html><head><meta charset="utf-8"><title>Studio canvas</title></head><body></body></html>');
    });

    app.get('/api/admin/visual-pages', requireSuperAdmin, (_req, res) => {
      const map = all();
      res.json({ success: true, data: Object.keys(EDITABLE_PAGES).map((slug) => pageInfo(slug, map)) });
    });

    // Everything the editor needs to show the page: fixed parts + the region to edit
    app.get('/api/admin/visual-pages/:slug', requireSuperAdmin, (req, res) => {
      const slug = guard(req, res);
      if (!slug) return;
      const parts = splitPage(readPageFile(slug));
      if (!parts) return res.status(500).json({ success: false, message: 'This page file has an unexpected layout and cannot be edited.' });
      const map = all();
      const e = entry(map, slug);
      res.json({
        success: true,
        data: {
          ...pageInfo(slug, map),
          before: parts.before,
          after: parts.after,
          originalRegion: parts.region,
          draftRegion: e.draft ? e.draft.region : null,
          draftStyles: e.draft ? e.draft.styles || {} : null,
          publishedRegion: e.published ? e.published.region : null,
          publishedStyles: e.published ? e.published.styles || {} : null,
        },
      });
    });

    app.get('/api/admin/visual-pages/:slug/history/:version', requireSuperAdmin, (req, res) => {
      const slug = guard(req, res);
      if (!slug) return;
      const v = Number(req.params.version);
      const h = (entry(all(), slug).history || []).find((x) => x.version === v);
      if (!h) return res.status(404).json({ success: false, message: 'Version not found.' });
      res.json({ success: true, data: { version: h.version, region: h.region, styles: h.styles || {}, publishedAt: h.publishedAt, publishedBy: h.publishedBy } });
    });

    // Save draft. expectedUpdatedAt guards against two admins overwriting each other.
    app.put('/api/admin/visual-pages/:slug/draft', requireSuperAdmin, (req, res) => {
      const slug = guard(req, res);
      if (!slug) return;
      const body = req.body || {};
      const cleaned = cleanIncomingRegion(body.region);
      if (cleaned.error) return res.status(400).json({ success: false, message: cleaned.error });
      const styles = cleanIncomingStyles(body.styles, cleaned.value);
      if (styles.error) return res.status(400).json({ success: false, message: styles.error });
      const map = all();
      const e = { ...entry(map, slug) };
      const current = e.draft ? e.draft.updatedAt : null;
      if (body.expectedUpdatedAt !== undefined && (body.expectedUpdatedAt || null) !== current) {
        return res.status(409).json({
          success: false,
          code: 'EDIT_CONFLICT',
          message: `Someone else saved this page${e.draft && e.draft.updatedBy ? ` (${e.draft.updatedBy})` : ''} after you opened it. Reload to see their changes.`,
        });
      }
      const parts = splitPage(readPageFile(slug));
      const before = e.draft || e.published || null;
      e.draft = { region: cleaned.value, styles: styles.value, baseHash: parts ? hash(parts.region) : null, updatedAt: new Date().toISOString(), updatedBy: actor(req) };
      map[slug] = e;
      store.saveVisualPages(map);
      auditLog.record(req, {
        action: 'Page Draft Saved (Visual Editor)',
        module: 'content',
        target: slug,
        details: `Draft of the ${EDITABLE_PAGES[slug].title} page saved (not visible to visitors): ${changeSummary(before, e.draft)}`,
      });
      res.json({ success: true, data: { ...pageInfo(slug, map), draftRegion: e.draft.region, draftStyles: e.draft.styles } });
    });

    app.delete('/api/admin/visual-pages/:slug/draft', requireSuperAdmin, (req, res) => {
      const slug = guard(req, res);
      if (!slug) return;
      const map = all();
      const e = { ...entry(map, slug) };
      const hadDraft = Boolean(e.draft);
      delete e.draft;
      map[slug] = e;
      store.saveVisualPages(map);
      if (hadDraft) {
        auditLog.record(req, {
          action: 'Page Draft Discarded (Visual Editor)',
          module: 'content',
          target: slug,
          details: `Unpublished draft of the ${EDITABLE_PAGES[slug].title} page was discarded.`,
        });
      }
      res.json({ success: true, data: pageInfo(slug, map) });
    });

    // Publish: the given region (or the saved draft) becomes what visitors see. The previous version goes to history.
    app.post('/api/admin/visual-pages/:slug/publish', requireSuperAdmin, (req, res) => {
      const slug = guard(req, res);
      if (!slug) return;
      const body = req.body || {};
      const map = all();
      const e = { ...entry(map, slug) };
      const fromBody = typeof body.region === 'string';
      const source = fromBody ? body.region : e.draft && e.draft.region;
      const cleaned = cleanIncomingRegion(source);
      if (cleaned.error) return res.status(400).json({ success: false, message: cleaned.error });
      const styles = cleanIncomingStyles(fromBody ? body.styles : e.draft && e.draft.styles, cleaned.value);
      if (styles.error) return res.status(400).json({ success: false, message: styles.error });
      const current = e.draft ? e.draft.updatedAt : null;
      if (body.expectedUpdatedAt !== undefined && (body.expectedUpdatedAt || null) !== current) {
        return res.status(409).json({ success: false, code: 'EDIT_CONFLICT', message: 'Someone else saved this page after you opened it. Reload to see their changes.' });
      }
      const parts = splitPage(readPageFile(slug));
      if (!parts) return res.status(500).json({ success: false, message: 'This page file has an unexpected layout and cannot be published.' });
      const now = new Date().toISOString();
      const previousPublished = e.published || null;
      const history = Array.isArray(e.history) ? [...e.history] : [];
      if (e.published) {
        history.unshift({ region: e.published.region, styles: e.published.styles || {}, version: e.published.version, publishedAt: e.published.publishedAt, publishedBy: e.published.publishedBy });
      }
      const lastVersion = Math.max(0, e.published ? e.published.version || 0 : 0, ...history.map((h) => h.version || 0));
      e.published = { region: cleaned.value, styles: styles.value, baseHash: hash(parts.region), version: lastVersion + 1, publishedAt: now, publishedBy: actor(req) };
      e.history = history.slice(0, HISTORY_LIMIT);
      delete e.draft;
      map[slug] = e;
      store.saveVisualPages(map);
      auditLog.record(req, {
        action: 'Page Published (Visual Editor)',
        module: 'content',
        target: slug,
        details: `Published version ${e.published.version} of the ${EDITABLE_PAGES[slug].title} page: ${changeSummary(previousPublished, e.published)}`,
      });
      res.json({ success: true, data: { ...pageInfo(slug, map), publishedRegion: e.published.region, publishedStyles: e.published.styles } });
    });

    // Preview the editor's current (unsaved) state in a new tab, with the page's real scripts running.
    app.post('/api/admin/visual-pages/:slug/preview', requireSuperAdmin, (req, res) => {
      const slug = guard(req, res);
      if (!slug) return;
      const body = req.body || {};
      const cleaned = cleanIncomingRegion(body.region);
      if (cleaned.error) return res.status(400).json({ success: false, message: cleaned.error });
      const styles = cleanIncomingStyles(body.styles, cleaned.value);
      if (styles.error) return res.status(400).json({ success: false, message: styles.error });
      const parts = splitPage(readPageFile(slug));
      if (!parts) return res.status(500).json({ success: false, message: 'This page file has an unexpected layout.' });
      // <base> keeps the page's relative links (styles.css, images, other pages) pointing at the site root
      const html = composePage(parts, cleaned.value, styles.value).replace(/<head([^>]*)>/i, '<head$1><base href="/">');
      const token = storePreview(slug, html);
      res.json({ success: true, data: { url: `/api/admin/visual-pages/preview/${token}` } });
    });

    app.get('/api/admin/visual-pages/preview/:token', requireSuperAdmin, (req, res) => {
      const p = previews.get(String(req.params.token || ''));
      if (!p || p.expires < Date.now()) {
        return res.status(404).type('html').send('<!doctype html><meta charset="utf-8"><title>Preview expired</title><p style="font:16px system-ui;padding:40px">This preview has expired. Press <b>Preview</b> in the editor again.</p>');
      }
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      res.type('html').send(p.html);
    });

    // Put the page back to the repository file. The current published version is kept in history.
    app.post('/api/admin/visual-pages/:slug/reset', requireSuperAdmin, (req, res) => {
      const slug = guard(req, res);
      if (!slug) return;
      const map = all();
      const e = { ...entry(map, slug) };
      if (e.published) {
        e.history = [
          { region: e.published.region, styles: e.published.styles || {}, version: e.published.version, publishedAt: e.published.publishedAt, publishedBy: e.published.publishedBy },
          ...(e.history || []),
        ].slice(0, HISTORY_LIMIT);
      }
      delete e.published;
      delete e.draft;
      map[slug] = e;
      store.saveVisualPages(map);
      auditLog.record(req, {
        action: 'Page Reset to Original (Visual Editor)',
        module: 'content',
        target: slug,
        details: `The ${EDITABLE_PAGES[slug].title} page shows the original site file again.`,
      });
      res.json({ success: true, data: pageInfo(slug, map) });
    });
  }

  return { register, middleware, publishedHtmlForPath };
}

module.exports = { createVisualPages, sanitizeRegion, splitPage, slugForPath, composePage, EDITABLE_PAGES };
