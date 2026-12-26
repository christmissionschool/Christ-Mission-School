/**
 * Picture helpers: shrink and compress uploads, and remove files that nothing uses any more.
 */
const fs = require('fs');
const path = require('path');
const { getCloudSync } = require('./cloud-sync');
const sharp = require('sharp');

const MAX_EDGE = 1920; // longest side in pixels after resizing
const OUTPUT = {
  jpg: { mime: 'image/jpeg', ext: 'jpg' },
  png: { mime: 'image/png', ext: 'png' },
  webp: { mime: 'image/webp', ext: 'webp' },
};

/**
 * Resize (never enlarge), fix phone-camera rotation, compress, and drop hidden metadata such as GPS location.
 * Keeps the picture's type. Returns { buffer, mime, ext, width, height }.
 * Throws when the bytes are not a readable image.
 */
async function optimizeImage(input, typeHint) {
  const img = sharp(input, { failOn: 'error', limitInputPixels: 80 * 1000 * 1000 }).rotate();
  const meta = await img.metadata();
  const format = meta.format === 'jpeg' ? 'jpg' : meta.format;
  if (!OUTPUT[format]) throw new Error('Unsupported picture type.');
  img.resize({ width: MAX_EDGE, height: MAX_EDGE, fit: 'inside', withoutEnlargement: true });
  if (format === 'jpg') img.jpeg({ quality: 80, mozjpeg: true });
  else if (format === 'png') img.png({ compressionLevel: 9, adaptiveFiltering: true });
  else img.webp({ quality: 80 });
  const { data, info } = await img.toBuffer({ resolveWithObject: true });
  const out = OUTPUT[format] || OUTPUT[typeHint];
  return { buffer: data, mime: out.mime, ext: out.ext, width: info.width, height: info.height };
}

/** Full path of an /uploads/ URL, or null if it is not a plain file inside the uploads folder. */
function uploadPath(uploadsDir, url) {
  if (typeof url !== 'string' || !url.startsWith('/uploads/')) return null;
  const name = path.basename(url.split('?')[0]);
  if (!name || name.startsWith('.')) return null;
  const full = path.resolve(uploadsDir, name);
  const root = path.resolve(uploadsDir) + path.sep;
  return full.startsWith(root) ? full : null;
}

/** True when any media item, news post, Life at CMS item or page still points at this URL. */
function urlInUse(store, url, { skipMediaId, skipNewsId, skipLifeId } = {}) {
  const same = (v) => typeof v === 'string' && v.split('?')[0] === url;
  if (store.getMedia().some((m) => m.id !== skipMediaId && (same(m.url) || same(m.thumbnailUrl)))) return true;
  if (
    store
      .getNews()
      .some((n) => n.id !== skipNewsId && (same(n.coverImage) || String(n.content || '').includes(url)))
  )
    return true;
  if (store.getLife().some((l) => l.id !== skipLifeId && same(l.imageUrl))) return true;
  return JSON.stringify(store.getPages() || {}).includes(url);
}

/** Deletes the file behind an /uploads/ URL. Only ever touches files inside the uploads folder. */
function deleteUpload(uploadsDir, url) {
  const full = uploadPath(uploadsDir, url);
  if (!full) return false;
  getCloudSync().forget(full);
  try {
    fs.unlinkSync(full);
    return true;
  } catch (e) {
    if (e.code !== 'ENOENT') console.warn('Could not delete uploaded file:', e.message);
    return false;
  }
}

/**
 * After a news post or Life at CMS item is deleted: if its picture is no longer used anywhere,
 * drop the hidden Media Library copy that was made on upload and delete the file.
 * Pictures the Super Admin chose to show in the website gallery are kept.
 */
function releaseContentImage(store, uploadsDir, url) {
  if (!uploadPath(uploadsDir, url)) return false;
  const media = store.getMedia();
  const companions = media.filter((m) => (m.url === url || m.thumbnailUrl === url) && m.showOnWebsite !== true);
  const keepers = media.filter((m) => (m.url === url || m.thumbnailUrl === url) && m.showOnWebsite === true);
  if (keepers.length) return false;
  const others = { getMedia: () => media.filter((m) => !companions.includes(m)) };
  const view = { ...store, getMedia: others.getMedia };
  if (urlInUse(view, url)) return false;
  if (companions.length) store.saveMedia(media.filter((m) => !companions.includes(m)));
  return deleteUpload(uploadsDir, url);
}

const AVATAR_SIZE = 400;

/**
 * Profile picture: square 400x400 WebP with metadata (GPS etc.) removed.
 * `crop` is optional: { x, y, size } as fractions of the upright picture, where x/y are the top-left
 * corner (fractions of width/height) and size is the square's side as a fraction of the shorter edge.
 * Without a crop the centre square is used. Throws when the bytes are not a readable picture.
 */
async function makeAvatar(input, crop) {
  const upright = await sharp(input, { failOn: 'error', limitInputPixels: 40 * 1000 * 1000 })
    .rotate()
    .toBuffer({ resolveWithObject: true });
  const { width: W, height: H, format } = upright.info;
  if (!['jpeg', 'png', 'webp'].includes(format)) throw new Error('Unsupported picture type.');
  const short = Math.min(W, H);
  let side = short;
  let left = Math.floor((W - short) / 2);
  let top = Math.floor((H - short) / 2);
  const num = (v) => (typeof v === 'number' || typeof v === 'string') && Number.isFinite(Number(v)) ? Number(v) : null;
  if (crop && num(crop.size) !== null && num(crop.x) !== null && num(crop.y) !== null) {
    const f = Math.min(1, Math.max(0.05, num(crop.size)));
    side = Math.max(1, Math.round(short * f));
    left = Math.round(Math.min(1, Math.max(0, num(crop.x))) * W);
    top = Math.round(Math.min(1, Math.max(0, num(crop.y))) * H);
    left = Math.min(Math.max(0, left), W - side);
    top = Math.min(Math.max(0, top), H - side);
  }
  const data = await sharp(upright.data)
    .extract({ left, top, width: side, height: side })
    .resize(AVATAR_SIZE, AVATAR_SIZE, { fit: 'cover' })
    .webp({ quality: 82 })
    .toBuffer();
  return { buffer: data, mime: 'image/webp', ext: 'webp', width: AVATAR_SIZE, height: AVATAR_SIZE };
}

module.exports = { optimizeImage, makeAvatar, AVATAR_SIZE, uploadPath, urlInUse, deleteUpload, releaseContentImage, MAX_EDGE };
