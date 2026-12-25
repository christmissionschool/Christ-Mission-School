/**
 * Shared client-side security & date utilities for the Admin Console:
 * - DOMParser allowlist HTML sanitization for rich text news articles
 * - Strict URL / video embed allowlists (blocks javascript:, data:, vbscript:)
 * - Full HTML escaping (& < > " ')
 * - Local-timezone YYYY-MM-DD formatting (fixes IST midnight UTC skew)
 * - WhatsApp Indian phone normalization
 */

export function escapeHtml(val: unknown): string {
  return String(val ?? '').replace(/[&<>"']/g, (c) => {
    switch (c) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      case "'":
        return '&#39;';
      default:
        return c;
    }
  });
}

export function safeUrl(
  raw: unknown,
  opts: { allowHttp?: boolean; allowMailtoTel?: boolean; allowDataImage?: boolean } = {}
): string {
  const s = String(raw ?? '').trim();
  if (!s || /[\s"'<>`]/.test(s)) return '';
  if (s.startsWith('/') && !s.startsWith('//') && !s.includes('..')) return s;
  if (opts.allowDataImage && /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(s)) {
    return s;
  }
  if (opts.allowMailtoTel && /^(mailto:[^\s]+|tel:[+\d().\-\s]+)$/i.test(s)) return s;
  try {
    const u = new URL(s);
    if (u.protocol === 'https:') return u.toString();
    if (opts.allowHttp && u.protocol === 'http:') return u.toString();
  } catch {
    return '';
  }
  return '';
}

export function safeVideoEmbedUrl(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:') return '';
    const host = u.hostname.toLowerCase();
    if (host === 'www.youtube.com' || host === 'youtube.com' || host === 'www.youtube-nocookie.com') {
      if (u.pathname.startsWith('/embed/')) {
        const vid = u.pathname.slice('/embed/'.length).split('/')[0];
        if (/^[A-Za-z0-9_-]{6,20}$/.test(vid)) return `https://www.youtube-nocookie.com/embed/${vid}`;
      }
      const watchId = u.searchParams.get('v');
      if (watchId && /^[A-Za-z0-9_-]{6,20}$/.test(watchId)) {
        return `https://www.youtube-nocookie.com/embed/${watchId}`;
      }
    }
    if (host === 'youtu.be') {
      const vid = u.pathname.replace(/^\/+/, '').split('/')[0];
      if (/^[A-Za-z0-9_-]{6,20}$/.test(vid)) return `https://www.youtube-nocookie.com/embed/${vid}`;
    }
    if (host === 'player.vimeo.com' && /^\/video\/\d+/.test(u.pathname)) {
      const id = u.pathname.match(/^\/video\/(\d+)/)?.[1];
      if (id) return `https://player.vimeo.com/video/${id}`;
    }
    if ((host === 'vimeo.com' || host === 'www.vimeo.com') && /^\/\d+/.test(u.pathname)) {
      const id = u.pathname.match(/^\/(\d+)/)?.[1];
      if (id) return `https://player.vimeo.com/video/${id}`;
    }
  } catch {
    return '';
  }
  return '';
}

const ALLOWED_TAGS = new Set([
  'P', 'BR', 'HR', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
  'UL', 'OL', 'LI', 'STRONG', 'B', 'EM', 'I', 'U', 'S',
  'BLOCKQUOTE', 'PRE', 'CODE', 'A', 'IMG', 'FIGURE', 'FIGCAPTION',
  'DIV', 'SPAN', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'IFRAME',
]);

const DROP_WITH_CONTENT = new Set([
  'SCRIPT', 'STYLE', 'SVG', 'MATH', 'OBJECT', 'EMBED', 'APPLET',
  'FORM', 'INPUT', 'BUTTON', 'TEXTAREA', 'SELECT', 'OPTION',
  'META', 'LINK', 'BASE', 'TEMPLATE', 'NOSCRIPT',
]);

/**
 * Strict DOMParser allowlist sanitizer for News & rich-text HTML.
 * Strips scripts, inline event handlers, styles, unsafe tags, and unsafe URLs.
 */
export function sanitizeRichHtml(rawHtml: string): string {
  if (!rawHtml || typeof rawHtml !== 'string') return '';
  if (typeof DOMParser === 'undefined') return escapeHtml(rawHtml);

  const doc = new DOMParser().parseFromString(`<div>${rawHtml}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return '';

  const outDoc = document.implementation.createHTMLDocument('');

  function cloneClean(node: Node): Node | null {
    if (node.nodeType === Node.TEXT_NODE) {
      return outDoc.createTextNode(node.textContent || '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return null;

    const srcEl = node as HTMLElement;
    const tag = srcEl.tagName.toUpperCase();
    if (DROP_WITH_CONTENT.has(tag)) return null;

    if (!ALLOWED_TAGS.has(tag)) {
      const frag = outDoc.createDocumentFragment();
      srcEl.childNodes.forEach((child) => {
        const cleaned = cloneClean(child);
        if (cleaned) frag.appendChild(cleaned);
      });
      return frag;
    }

    if (tag === 'IMG') {
      const cleanSrc = safeUrl(srcEl.getAttribute('src'), { allowDataImage: true });
      if (!cleanSrc) return null;
      const img = outDoc.createElement('img');
      img.setAttribute('src', cleanSrc);
      img.setAttribute('alt', (srcEl.getAttribute('alt') || '').slice(0, 200));
      img.setAttribute('loading', 'lazy');
      return img;
    }

    if (tag === 'IFRAME') {
      const cleanEmbed = safeVideoEmbedUrl(srcEl.getAttribute('src'));
      if (!cleanEmbed) return null;
      const iframe = outDoc.createElement('iframe');
      iframe.setAttribute('src', cleanEmbed);
      iframe.setAttribute('title', (srcEl.getAttribute('title') || 'Embedded video').slice(0, 120));
      iframe.setAttribute('allowfullscreen', '');
      iframe.setAttribute('loading', 'lazy');
      iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      return iframe;
    }

    const cleanEl = outDoc.createElement(tag.toLowerCase());
    if (tag === 'A') {
      const cleanHref = safeUrl(srcEl.getAttribute('href'), { allowHttp: true, allowMailtoTel: true });
      if (cleanHref) {
        cleanEl.setAttribute('href', cleanHref);
        if (/^https?:/i.test(cleanHref)) {
          cleanEl.setAttribute('target', '_blank');
          cleanEl.setAttribute('rel', 'noopener noreferrer');
        }
      }
    } else if (tag === 'TD' || tag === 'TH') {
      const cs = srcEl.getAttribute('colspan');
      const rs = srcEl.getAttribute('rowspan');
      if (cs && /^\d{1,2}$/.test(cs)) cleanEl.setAttribute('colspan', cs);
      if (rs && /^\d{1,2}$/.test(rs)) cleanEl.setAttribute('rowspan', rs);
    }

    srcEl.childNodes.forEach((child) => {
      const cleaned = cloneClean(child);
      if (cleaned) cleanEl.appendChild(cleaned);
    });
    return cleanEl;
  }

  const container = outDoc.createElement('div');
  root.childNodes.forEach((child) => {
    const cleaned = cloneClean(child);
    if (cleaned) container.appendChild(cleaned);
  });
  return container.innerHTML;
}

/** Local-timezone YYYY-MM-DD (prevents UTC midnight off-by-one bugs in IST). */
export function localDateYmd(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Normalizes 10-digit Indian phone numbers to 91XXXXXXXXXX for https://wa.me/ links. */
export function normalizeWhatsAppDigits(rawPhone: string | undefined | null): string {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return '';
}
