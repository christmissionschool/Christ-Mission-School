/**
 * Element & section catalog for the Styling Studio.
 *
 * Blocks use the public site's own CSS classes where they exist (btn, feature-card, split-section …). Their own
 * look (columns, spacing, card styling, responsive stacking) comes from the page style map: `data-cms-id="$1"`
 * placeholders get fresh ids on insert and `styles['$1']` becomes that element's style — so every inserted block
 * can be restyled in the Inspector right away.
 *
 * `kind: 'section'` blocks go between sections; `kind: 'element'` blocks go inside a section, a container or a
 * column (when placed at the very top level of a page they are wrapped in a padded section automatically).
 * Elements marked `data-cms-box` are drop targets ("drop elements inside").
 */
import type { NodeStyle, PageStyles } from './styleSchema';
import { newCmsId } from './styleSchema';

export type BlockGroup = 'layout' | 'basic' | 'sections';
export interface BlockTemplate {
  id: string;
  label: string;
  description: string;
  group: BlockGroup;
  kind: 'section' | 'element';
  icon: string;
  html: string;
  styles?: Record<string, NodeStyle>;
}

const IMG = 'assets/our-mission-community.webp';
const STAR = `<svg viewBox="0 0 24 24" fill="none"><path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
const col = (n: number, i: number) =>
  `<div data-cms-id="$${i}" data-cms-box><h3>Column ${n}</h3><p>Short text for this column. Double-click to edit.</p></div>`;

export const BLOCK_TEMPLATES: BlockTemplate[] = [
  /* ------------------------------------------------------------------ layout */
  {
    id: 'section',
    label: 'Section',
    description: 'A full-width band with a heading and text.',
    group: 'layout',
    kind: 'section',
    icon: 'section',
    html: `<section data-cms-id="$1"><div class="container" data-cms-box><h2>New section</h2><p>Add text, photos and buttons here.</p></div></section>`,
    styles: { $1: { desktop: { 'padding-top': '64px', 'padding-bottom': '64px' }, mobile: { 'padding-top': '40px', 'padding-bottom': '40px' } } },
  },
  {
    id: 'container',
    label: 'Container',
    description: 'A box to group elements, with its own background.',
    group: 'layout',
    kind: 'element',
    icon: 'container',
    html: `<div data-cms-id="$1" data-cms-box><p>Drop elements into this box.</p></div>`,
    styles: {
      $1: {
        desktop: {
          'padding-top': '28px', 'padding-right': '28px', 'padding-bottom': '28px', 'padding-left': '28px',
          'margin-top': '24px', 'margin-bottom': '24px', 'background-color': '#F8FAFC', 'border-radius': '18px',
        },
      },
    },
  },
  {
    id: 'columns-2',
    label: '2 columns',
    description: 'Side by side on computers, stacked on phones.',
    group: 'layout',
    kind: 'element',
    icon: 'columns2',
    html: `<div data-cms-id="$1">${col(1, 2)}${col(2, 3)}</div>`,
    styles: {
      $1: { desktop: { display: 'grid', 'grid-columns': '2', gap: '32px', 'margin-top': '24px', 'margin-bottom': '24px' }, mobile: { 'grid-columns': '1', gap: '20px' } },
    },
  },
  {
    id: 'columns-3',
    label: '3 columns',
    description: 'Three columns; two on tablets, one on phones.',
    group: 'layout',
    kind: 'element',
    icon: 'columns3',
    html: `<div data-cms-id="$1">${col(1, 2)}${col(2, 3)}${col(3, 4)}</div>`,
    styles: {
      $1: {
        desktop: { display: 'grid', 'grid-columns': '3', gap: '28px', 'margin-top': '24px', 'margin-bottom': '24px' },
        tablet: { 'grid-columns': '2' },
        mobile: { 'grid-columns': '1', gap: '20px' },
      },
    },
  },
  {
    id: 'spacer',
    label: 'Spacer',
    description: 'Empty space between elements.',
    group: 'layout',
    kind: 'element',
    icon: 'spacer',
    html: `<div data-cms-id="$1" data-cms-spacer aria-hidden="true"></div>`,
    styles: { $1: { desktop: { height: '48px' }, mobile: { height: '28px' } } },
  },
  {
    id: 'divider',
    label: 'Divider',
    description: 'A thin line to separate content.',
    group: 'layout',
    kind: 'element',
    icon: 'divider',
    html: `<hr data-cms-id="$1" />`,
    styles: {
      $1: { desktop: { 'border-width': '0', height: '1px', 'background-color': 'rgba(30,58,95,.18)', 'margin-top': '36px', 'margin-bottom': '36px' } },
    },
  },
  /* ------------------------------------------------------------------ basic */
  {
    id: 'heading',
    label: 'Heading',
    description: 'A title in the site heading font.',
    group: 'basic',
    kind: 'element',
    icon: 'heading',
    html: `<h2 data-cms-id="$1">Your heading here</h2>`,
    styles: { $1: { desktop: { 'margin-bottom': '12px' } } },
  },
  {
    id: 'text',
    label: 'Rich text',
    description: 'A paragraph. Bold, italic and links work.',
    group: 'basic',
    kind: 'element',
    icon: 'text',
    html: `<p>Write your text here. Double-click to edit, then select words to make them <strong>bold</strong> or <em>italic</em>.</p>`,
  },
  {
    id: 'button',
    label: 'Button',
    description: 'A link styled as a button.',
    group: 'basic',
    kind: 'element',
    icon: 'button',
    html: `<p data-cms-id="$1"><a href="admissions.html" class="btn btn--navy">BUTTON TEXT</a></p>`,
    styles: { $1: { desktop: { 'margin-top': '20px', 'margin-bottom': '20px' } } },
  },
  {
    id: 'image',
    label: 'Image',
    description: 'A photo from the Media Library.',
    group: 'basic',
    kind: 'element',
    icon: 'image',
    html: `<img data-cms-id="$1" src="${IMG}" alt="Describe this photo" loading="lazy" decoding="async" />`,
    styles: { $1: { desktop: { display: 'block', width: '100%', height: 'auto', 'border-radius': '16px', 'margin-top': '16px', 'margin-bottom': '16px' } } },
  },
  {
    id: 'card',
    label: 'Card',
    description: 'Photo, title, text and a link in a box.',
    group: 'basic',
    kind: 'element',
    icon: 'card',
    html: `<article data-cms-id="$1" data-cms-box><img data-cms-id="$2" src="${IMG}" alt="Describe this photo" loading="lazy" decoding="async" /><h3 data-cms-id="$3">Card title</h3><p>One or two lines about this.</p><p><a href="about-us.html" class="btn btn--gold">READ MORE</a></p></article>`,
    styles: {
      $1: {
        desktop: {
          'background-color': '#FFFFFF', 'border-radius': '20px', shadow: 'md', 'padding-top': '18px', 'padding-right': '18px',
          'padding-bottom': '22px', 'padding-left': '18px', 'margin-top': '16px', 'margin-bottom': '16px',
        },
      },
      $2: { desktop: { display: 'block', width: '100%', height: '200px', 'border-radius': '14px', 'margin-bottom': '14px' } },
      $3: { desktop: { 'margin-bottom': '6px' } },
    },
  },
  {
    id: 'form',
    label: 'Enquiry form',
    description: 'Name, phone, email and message. Messages arrive in Admin.',
    group: 'basic',
    kind: 'element',
    icon: 'form',
    html: `<div data-cms-id="$1" data-cms-form="enquiry"><h3>Send us a message</h3><p>We usually reply within one working day.</p></div>`,
    styles: {
      $1: {
        desktop: {
          'background-color': '#FFFFFF', 'border-radius': '20px', shadow: 'md', 'padding-top': '28px', 'padding-right': '28px',
          'padding-bottom': '28px', 'padding-left': '28px', 'max-width': '640px', 'margin-top': '24px', 'margin-bottom': '24px',
        },
      },
    },
  },
  /* ------------------------------------------------------------------ ready-made sections */
  {
    id: 'image-text',
    label: 'Image + text',
    description: 'Photo on the left, story on the right.',
    group: 'sections',
    kind: 'section',
    icon: 'imageText',
    html: `<section class="split-section"><div class="split-section__media"><img src="${IMG}" alt="Describe this photo" loading="lazy" decoding="async" /></div><div class="split-section__body" data-cms-box><p class="eyebrow">SMALL LABEL</p><h2 class="split-section__title">A strong, short title</h2><span class="split-section__divider" aria-hidden="true"></span><p>Tell the story behind the photo in a few sentences.</p></div></section>`,
  },
  {
    id: 'text-image',
    label: 'Text + image',
    description: 'Story on the left, photo on the right.',
    group: 'sections',
    kind: 'section',
    icon: 'imageText',
    html: `<section class="split-section split-section--reverse"><div class="split-section__media"><img src="${IMG}" alt="Describe this photo" loading="lazy" decoding="async" /></div><div class="split-section__body" data-cms-box><p class="eyebrow">SMALL LABEL</p><h2 class="split-section__title">A strong, short title</h2><span class="split-section__divider" aria-hidden="true"></span><p>Tell the story behind the photo in a few sentences.</p></div></section>`,
  },
  {
    id: 'cards',
    label: 'Feature cards',
    description: 'Three highlights with icons.',
    group: 'sections',
    kind: 'section',
    icon: 'cards',
    html: `<div class="feature-cards">${[1, 2, 3]
      .map(
        (n) =>
          `<article class="feature-card"><span class="feature-card__icon" aria-hidden="true">${STAR}</span><h3 class="feature-card__title">Highlight ${n}</h3><p class="feature-card__text">One or two lines that explain this point.</p></article>`
      )
      .join('')}</div>`,
  },
  {
    id: 'gallery',
    label: 'Photo gallery',
    description: 'Three photos; stacked on phones.',
    group: 'sections',
    kind: 'section',
    icon: 'gallery',
    html: `<div data-cms-id="$1">${[2, 3, 4].map((i) => `<img data-cms-id="$${i}" src="${IMG}" alt="Describe this photo" loading="lazy" decoding="async" />`).join('')}</div>`,
    styles: {
      $1: { desktop: { display: 'grid', 'grid-columns': '3', gap: '16px', 'margin-top': '32px', 'margin-bottom': '32px' }, mobile: { 'grid-columns': '1' } },
      $2: { desktop: { display: 'block', width: '100%', height: '240px', 'border-radius': '14px' } },
      $3: { desktop: { display: 'block', width: '100%', height: '240px', 'border-radius': '14px' } },
      $4: { desktop: { display: 'block', width: '100%', height: '240px', 'border-radius': '14px' } },
    },
  },
  {
    id: 'quote',
    label: 'Quote',
    description: 'A highlighted quote with who said it.',
    group: 'sections',
    kind: 'section',
    icon: 'quote',
    html: `<blockquote data-cms-id="$1"><p data-cms-id="$2">&ldquo;Write an inspiring quote here.&rdquo;</p><p data-cms-id="$3">&mdash; Name, Role</p></blockquote>`,
    styles: {
      $1: {
        desktop: {
          'max-width': '760px', 'margin-top': '36px', 'margin-right': 'auto', 'margin-bottom': '36px', 'margin-left': 'auto',
          'padding-top': '24px', 'padding-right': '28px', 'padding-bottom': '24px', 'padding-left': '28px', 'background-color': '#FFFFFF',
          'border-radius': '14px', shadow: 'md',
        },
      },
      $2: { desktop: { 'font-family': 'serif', 'font-size': '26px', 'line-height': '1.4', color: '#1E3A5F', 'margin-top': '0', 'margin-bottom': '0' } },
      $3: { desktop: { 'font-size': '14px', color: '#64748B', 'margin-top': '12px', 'margin-bottom': '0' } },
    },
  },
  {
    id: 'cta',
    label: 'Call to action',
    description: 'Title, short text and two buttons.',
    group: 'sections',
    kind: 'section',
    icon: 'cta',
    html: `<div class="page-cta__inner" data-cms-id="$1"><h2 class="page-cta__title">Come, be a part of our family</h2><p class="page-cta__text">A short invitation to visit, call or apply.</p><div class="page-cta__buttons"><a href="admissions.html" class="btn btn--navy">ADMISSIONS</a><a href="index.html#contact" class="btn btn--gold">CONTACT US</a></div></div>`,
    styles: { $1: { desktop: { 'text-align': 'center', 'padding-top': '40px', 'padding-bottom': '40px' } } },
  },
];

/** Give a template's placeholders fresh ids. */
export function instantiate(t: BlockTemplate): { html: string; styles: PageStyles } {
  const map = new Map<string, string>();
  const idFor = (k: string) => {
    if (!map.has(k)) map.set(k, newCmsId());
    return map.get(k)!;
  };
  const html = t.html.replace(/data-cms-id="\$(\d+)"/g, (_m, n) => `data-cms-id="${idFor(`$${n}`)}"`);
  const styles: PageStyles = {};
  for (const [k, v] of Object.entries(t.styles || {})) if (map.has(k)) styles[map.get(k)!] = JSON.parse(JSON.stringify(v));
  return { html, styles };
}

/** Wrap an element for insertion at the top level of a page (outside any .container). */
export function wrapForTopLevel(inner: string): string {
  return `<section style="padding:56px 0;"><div class="container" data-cms-box>${inner}</div></section>`;
}
