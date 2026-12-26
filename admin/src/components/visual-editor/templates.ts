/**
 * Section catalog for the Visual Page Editor.
 * Every template uses the public site's own CSS classes (styles.css), so a new section looks native.
 * `inner` is the block itself; when inserted at the top level of a page (outside the page's content container)
 * it is wrapped in a padded <section><div class="container">…</div></section> automatically.
 */
export interface SectionTemplate {
  id: string;
  label: string;
  description: string;
  inner: string;
}

const PLACEHOLDER_IMG = 'assets/our-mission-community.webp';
const ICON = `<svg viewBox="0 0 24 24" fill="none"><path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`;

export const SECTION_TEMPLATES: SectionTemplate[] = [
  {
    id: 'text',
    label: 'Heading & text',
    description: 'A section title with one or two paragraphs.',
    inner: `<div class="page-intro"><h2>Your heading here</h2><p>Write a few sentences about this topic. Click any text on the page to change it.</p></div>`,
  },
  {
    id: 'image-text',
    label: 'Image + text',
    description: 'Photo on the left, story on the right.',
    inner: `<section class="split-section"><div class="split-section__media"><img src="${PLACEHOLDER_IMG}" alt="Describe this photo" loading="lazy" decoding="async" /></div><div class="split-section__body"><p class="eyebrow">SMALL LABEL</p><h2 class="split-section__title">A strong, short title</h2><span class="split-section__divider" aria-hidden="true"></span><p>Tell the story behind the photo in a few sentences.</p></div></section>`,
  },
  {
    id: 'text-image',
    label: 'Text + image',
    description: 'Story on the left, photo on the right.',
    inner: `<section class="split-section split-section--reverse"><div class="split-section__media"><img src="${PLACEHOLDER_IMG}" alt="Describe this photo" loading="lazy" decoding="async" /></div><div class="split-section__body"><p class="eyebrow">SMALL LABEL</p><h2 class="split-section__title">A strong, short title</h2><span class="split-section__divider" aria-hidden="true"></span><p>Tell the story behind the photo in a few sentences.</p></div></section>`,
  },
  {
    id: 'cards',
    label: 'Three feature cards',
    description: 'Three short highlights with icons.',
    inner: `<div class="feature-cards">${[1, 2, 3]
      .map(
        (n) =>
          `<article class="feature-card"><span class="feature-card__icon" aria-hidden="true">${ICON}</span><h3 class="feature-card__title">Highlight ${n}</h3><p class="feature-card__text">One or two lines that explain this point.</p></article>`
      )
      .join('')}</div>`,
  },
  {
    id: 'image',
    label: 'Large image',
    description: 'One wide photo with a caption.',
    inner: `<figure style="margin:32px 0;"><img src="${PLACEHOLDER_IMG}" alt="Describe this photo" loading="lazy" decoding="async" style="display:block;width:100%;height:auto;border-radius:16px;" /><figcaption style="margin-top:10px;text-align:center;font-size:14px;color:#64748b;">Write a caption for this photo.</figcaption></figure>`,
  },
  {
    id: 'gallery',
    label: 'Photo gallery',
    description: 'Three photos side by side (stacked on phones).',
    inner: `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;margin:32px 0;">${[1, 2, 3]
      .map(
        () =>
          `<img src="${PLACEHOLDER_IMG}" alt="Describe this photo" loading="lazy" decoding="async" style="display:block;width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:14px;" />`
      )
      .join('')}</div>`,
  },
  {
    id: 'quote',
    label: 'Quote',
    description: 'A highlighted quote with who said it.',
    inner: `<blockquote style="margin:36px auto;max-width:760px;padding:24px 28px;border-left:4px solid #D4AF37;background:#fff;border-radius:12px;box-shadow:0 6px 20px rgba(15,23,42,.06);"><p style="font-family:'Cormorant Garamond',Georgia,serif;font-size:24px;line-height:1.4;color:#1E3A5F;margin:0;">&ldquo;Write an inspiring quote here.&rdquo;</p><p style="margin:12px 0 0;font-size:14px;color:#64748b;">&mdash; Name, Role</p></blockquote>`,
  },
  {
    id: 'cta',
    label: 'Call to action',
    description: 'Title, short text and two buttons.',
    inner: `<div class="page-cta__inner" style="text-align:center;padding:40px 0;"><h2 class="page-cta__title">Come, be a part of our family</h2><p class="page-cta__text">A short invitation to visit, call or apply.</p><div class="page-cta__buttons"><a href="admissions.html" class="btn btn--navy">ADMISSIONS</a><a href="index.html#contact" class="btn btn--gold">CONTACT US</a></div></div>`,
  },
  {
    id: 'button',
    label: 'Button',
    description: 'One centred button with a link.',
    inner: `<p style="text-align:center;margin:28px 0;"><a href="admissions.html" class="btn btn--navy">BUTTON TEXT</a></p>`,
  },
  {
    id: 'divider',
    label: 'Divider',
    description: 'A thin line to separate sections.',
    inner: `<hr style="border:0;height:1px;background:rgba(30,58,95,.15);margin:40px 0;" />`,
  },
];

/** Wrap a block for insertion at the top level of a page (outside any .container). */
export function wrapForTopLevel(inner: string): string {
  return `<section style="padding:56px 0;"><div class="container">${inner}</div></section>`;
}
