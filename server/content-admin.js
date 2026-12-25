/**
 * Content routes shared by Super Admin and Admin:
 *  - Life at CMS gallery (pictures + captions / events / activities shown on life-at-cms.html)
 *  - Safe image upload used by Life at CMS and News covers
 *  - Public read endpoints for the website's News page and Life at CMS gallery
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const images = require('./images');
const security = require('./security');

const LIFE_CATEGORIES = ['Activities', 'Events', 'Sports', 'Celebrations', 'Classroom', 'Campus Life'];
const LIFE_STATUSES = ['Published', 'Hidden'];
const NEWS_CATEGORIES = ['Academic', 'Sports', 'Circular', 'Holiday', 'Event'];
const NEWS_STATUSES = ['Published', 'Draft', 'Scheduled'];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function str(v, max = 500) {
  if (v === undefined || v === null || typeof v === 'object') return '';
  return String(v).trim().slice(0, max);
}

function isDate(v) {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
}

/** Checks the file's real bytes, not just the name or browser-reported type. */
function sniffImage(buf) {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: '.jpg', mime: 'image/jpeg' };
  if (buf.length >= 8 && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: '.png', mime: 'image/png' };
  if (buf.length >= 12 && buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP') return { ext: '.webp', mime: 'image/webp' };
  return null;
}

/** Only allow site-relative image paths or http(s) URLs. */
function safeImageUrl(v) {
  const s = str(v, 600);
  if (!s) return '';
  if (/^\/(uploads|assets)\/[A-Za-z0-9._\-/]+$/.test(s) && !s.includes('..')) return s;
  if (/^https:\/\/[^\s"'<>]+$/i.test(s)) return s;
  return '';
}

/**
 * Upload handlers run inside multer's callback, outside Express's own error catching. This wrapper turns an
 * unexpected failure (e.g. a full disk) into a clean 500 reply instead of an unhandled error that stops the server.
 */
function guardUpload(res, handler) {
  return (err) =>
    Promise.resolve()
      .then(() => handler(err))
      .catch((e) => {
        console.error('Upload failed:', e && e.stack ? e.stack : e);
        if (!res.headersSent) {
          res.status(500).json({ success: false, message: 'The upload could not be completed. Please try again.' });
        }
      });
}

function registerContentRoutes(app, { store, requireContentAccess, makeAuditEntry, auditLog, uploadsDir }) {
  const memUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_IMAGE_BYTES, files: 1 } });

  /* ---------------- Image upload (both admin roles) ---------------- */
  app.post('/api/admin/content/images', requireContentAccess, (req, res) => {
    memUpload.single('file')(req, res, guardUpload(res, async (err) => {
      if (err) {
        const tooBig = err.code === 'LIMIT_FILE_SIZE';
        return res.status(400).json({
          success: false,
          message: tooBig ? 'Picture is too large. Please use an image under 5 MB.' : err.message || 'Upload failed.',
        });
      }
      const file = req.file;
      if (!file) return res.status(400).json({ success: false, message: 'No picture received.' });
      const kind = sniffImage(file.buffer);
      if (!kind) {
        return res.status(400).json({ success: false, message: 'Only JPG, PNG or WEBP pictures are allowed.' });
      }
      if (file.size < 1024) {
        return res.status(400).json({ success: false, message: 'That picture looks empty or damaged.' });
      }
      const base = path
        .basename(file.originalname || 'picture', path.extname(file.originalname || ''))
        .replace(/[^a-zA-Z0-9-_]/g, '-')
        .slice(0, 40);
      let optimized;
      try {
        optimized = await images.optimizeImage(file.buffer, kind.ext.replace('.', '').replace('jpeg', 'jpg'));
      } catch {
        return res.status(400).json({ success: false, message: 'That picture could not be read. Please try another file.' });
      }
      const fileName = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}-${base}.${optimized.ext}`;
      fs.writeFileSync(path.join(uploadsDir, fileName), optimized.buffer);
      const url = `/uploads/${fileName}`;
      kind.mime = optimized.mime;
      file.size = optimized.buffer.length;

      // Also register it in the Media Library so Super Admin can reuse / manage it there.
      try {
        const media = store.getMedia();
        media.unshift({
          id: `med-${Date.now()}`,
          title: str(req.body.title, 120) || base.replace(/-/g, ' '),
          altText: str(req.body.altText, 200) || str(req.body.title, 120) || 'School picture',
          caption: '',
          type: 'image',
          source: 'local',
          url,
          thumbnailUrl: url,
          mimeType: kind.mime,
          size: file.size,
          category: ['Campus', 'Classroom', 'Sports Day', 'Annual Function', 'Events'].includes(req.body.mediaCategory)
            ? req.body.mediaCategory
            : 'Events',
          showOnWebsite: false,
          uploadedAt: new Date().toISOString(),
        });
        store.saveMedia(media);
      } catch (e) {
        console.error('Could not add picture to media library:', e.message);
      }
      res.status(201).json({ success: true, data: { url, size: file.size, mime: kind.mime } });
    }));
  });

  /* ---------------- Life at CMS (admin) ---------------- */
  function normalizeLife(body, prev) {
    const out = { ...(prev || {}) };
    if (!prev || body.title !== undefined) out.title = str(body.title, 120);
    if (!prev || body.caption !== undefined) out.caption = str(body.caption, 1000);
    if (!prev || body.category !== undefined) out.category = LIFE_CATEGORIES.includes(body.category) ? body.category : 'Activities';
    if (!prev || body.date !== undefined) out.date = isDate(body.date) ? body.date : new Date().toISOString().slice(0, 10);
    if (!prev || body.status !== undefined) out.status = LIFE_STATUSES.includes(body.status) ? body.status : 'Published';
    if (!prev || body.imageUrl !== undefined) out.imageUrl = safeImageUrl(body.imageUrl);
    if (!prev || body.featured !== undefined) out.featured = Boolean(body.featured);
    return out;
  }

  app.get('/api/admin/life', requireContentAccess, (_req, res) => {
    res.json({ success: true, data: store.getLife() });
  });

  app.post('/api/admin/life', requireContentAccess, (req, res) => {
    const item = normalizeLife(req.body || {});
    if (!item.title) return res.status(400).json({ success: false, message: 'Please add a title.' });
    if (!item.imageUrl) return res.status(400).json({ success: false, message: 'Please upload a picture.' });
    const now = new Date().toISOString();
    const full = {
      id: `life-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      ...item,
      createdAt: now,
      updatedAt: now,
      createdBy: req.adminUser,
      auditLog: [makeAuditEntry(req.adminAccount, 'Created', `Added "${item.title}".`)],
    };
    const list = store.getLife();
    list.unshift(full);
    store.saveLife(list);
    if (auditLog) {
      auditLog.record(req, { action: 'Life at CMS Added', module: 'content', target: full.title, details: `Added "${full.title}" (${full.category}).` });
    }
    res.status(201).json({ success: true, data: full });
  });

  app.patch('/api/admin/life/:id', requireContentAccess, (req, res) => {
    const list = store.getLife();
    const idx = list.findIndex((x) => x.id === req.params.id);
    if (idx === -1) return res.status(404).json({ success: false, message: 'Item not found.' });
    const next = normalizeLife(req.body || {}, list[idx]);
    if (!next.title) return res.status(400).json({ success: false, message: 'Title cannot be empty.' });
    if (!next.imageUrl) return res.status(400).json({ success: false, message: 'A picture is required.' });
    next.updatedAt = new Date().toISOString();
    next.auditLog = [makeAuditEntry(req.adminAccount, 'Updated', `Edited "${next.title}".`), ...(list[idx].auditLog || [])].slice(0, 30);
    const oldImage = list[idx].imageUrl;
    list[idx] = next;
    store.saveLife(list);
    if (oldImage && oldImage !== next.imageUrl) images.releaseContentImage(store, uploadsDir, oldImage);
    if (auditLog) {
      auditLog.record(req, { action: 'Life at CMS Updated', module: 'content', target: next.title, details: `Updated "${next.title}" (${next.status}).` });
    }
    res.json({ success: true, data: next });
  });

  app.delete('/api/admin/life/:id', requireContentAccess, (req, res) => {
    const list = store.getLife();
    const target = list.find((x) => x.id === req.params.id);
    if (!target) return res.status(404).json({ success: false, message: 'Item not found.' });
    store.saveLife(list.filter((x) => x.id !== req.params.id));
    if (target.imageUrl) images.releaseContentImage(store, uploadsDir, target.imageUrl);
    if (auditLog) {
      auditLog.record(req, { action: 'Life at CMS Deleted', module: 'content', target: target.title, details: `Deleted "${target.title}".` });
    }
    res.json({ success: true });
  });

  /* ---------------- Public read endpoints ---------------- */
  app.get('/api/public/life', (_req, res) => {
    const items = store
      .getLife()
      .filter((x) => x.status === 'Published' && x.imageUrl)
      .sort((a, b) => (Number(b.featured) - Number(a.featured)) || String(b.date).localeCompare(String(a.date)))
      .map(({ id, title, caption, category, date, imageUrl, featured }) => ({ id, title, caption, category, date, imageUrl, featured }));
    res.json({ success: true, data: items });
  });

  app.get('/api/public/news', (_req, res) => {
    const today = new Date().toISOString().slice(0, 10);
    const items = store
      .getNews()
      .filter((p) => {
        if (p.status === 'Draft') return false;
        if (p.publishDate && p.publishDate > today) return false; // Scheduled posts appear on their date
        if (p.status !== 'Published' && p.status !== 'Scheduled') return false;
        if (p.expiryDate && p.expiryDate < today) return false;
        return true;
      })
      .sort((a, b) => (Number(b.featured) - Number(a.featured)) || String(b.publishDate).localeCompare(String(a.publishDate)))
      .map((p) => ({
        id: p.id,
        slug: p.slug,
        title: p.title,
        excerpt: p.excerpt,
        content: p.content,
        category: p.category,
        coverImage: p.coverImage,
        publishDate: p.publishDate,
        eventDate: p.eventDate || '',
        eventTime: p.eventTime || '',
        venue: p.venue || '',
        featured: Boolean(p.featured),
        author: p.author,
      }));
    res.json({ success: true, data: items });
  });
}

/** Validates and cleans a news post body (create or patch). */
function cleanNewsPayload(body, isCreate) {
  const b = body || {};
  const out = {};
  const has = (k) => isCreate || b[k] !== undefined;
  if (has('title')) out.title = str(b.title, 200);
  if (has('excerpt')) out.excerpt = str(b.excerpt, 600);
  if (has('content')) out.content = security.sanitizeHtml(String(b.content || ''), 100000);
  if (has('category')) out.category = NEWS_CATEGORIES.includes(b.category) ? b.category : 'Academic';
  if (has('status')) out.status = NEWS_STATUSES.includes(b.status) ? b.status : 'Draft';
  if (has('coverImage')) out.coverImage = safeImageUrl(b.coverImage) || '/assets/cms-students-hero.png';
  if (has('publishDate')) out.publishDate = isDate(b.publishDate) ? b.publishDate : new Date().toISOString().slice(0, 10);
  if (has('expiryDate')) out.expiryDate = isDate(b.expiryDate) ? b.expiryDate : '';
  if (has('pinToTicker')) out.pinToTicker = Boolean(b.pinToTicker);
  if (has('featured')) out.featured = Boolean(b.featured);
  if (has('eventDate')) out.eventDate = isDate(b.eventDate) ? b.eventDate : '';
  if (has('eventTime')) out.eventTime = /^\d{2}:\d{2}$/.test(String(b.eventTime || '')) ? b.eventTime : '';
  if (has('venue')) out.venue = str(b.venue, 160);
  if (b.slug !== undefined) out.slug = str(b.slug, 120);
  return out;
}

module.exports = { registerContentRoutes, cleanNewsPayload, sniffImage, safeImageUrl };
