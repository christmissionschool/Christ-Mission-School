// Writes a compressed WebP copy next to each large photo in assets/.
// The original PNG/JPG files are kept: the admin dashboard and server seed data still point at them.
// Run after adding or replacing a photo:  node scripts/optimize-images.js
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const assets = path.join(__dirname, '..', 'assets');
const SKIP = /^(favicon|apple-touch-icon)/; // browser icons must stay PNG/ICO
const MIN_BYTES = 100 * 1024; // smaller files gain little
// Shown small on the site, so a smaller copy is enough (width in pixels, about 2-3x the displayed size).
const RESIZE = { 'cms-logo.png': 320 };

(async () => {
  let before = 0;
  let after = 0;
  for (const name of fs.readdirSync(assets).sort()) {
    if (!/\.(png|jpe?g)$/i.test(name) || SKIP.test(name)) continue;
    const src = path.join(assets, name);
    const size = fs.statSync(src).size;
    if (size < MIN_BYTES) continue;
    const out = path.join(assets, name.replace(/\.(png|jpe?g)$/i, '.webp'));
    let img = sharp(src);
    if (RESIZE[name]) img = img.resize({ width: RESIZE[name], withoutEnlargement: true });
    await img.webp({ quality: 78, effort: 6 }).toFile(out);
    const outSize = fs.statSync(out).size;
    before += size;
    after += outSize;
    console.log(`${name.padEnd(34)} ${(size / 1024).toFixed(0).padStart(5)} KB -> ${(outSize / 1024).toFixed(0).padStart(4)} KB`);
  }
  console.log(`Total: ${(before / 1048576).toFixed(1)} MB -> ${(after / 1048576).toFixed(1)} MB`);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
