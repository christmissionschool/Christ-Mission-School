'use strict';
/**
 * Website enquiry form (the "Enquiry form" element of the Styling Studio).
 * The form's markup is never stored in page HTML: pages hold a placeholder (data-cms-form="enquiry") and
 * script.js draws the fields. Messages are stored in site-enquiries.json. (The admin "Website Messages" page was removed; the admin endpoints below are no longer used by the panel.)
 */
const crypto = require('crypto');

const MAX_STORED = 2000;
const STATUSES = ['New', 'Replied', 'Closed'];
const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const cleanMultiline = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').replace(/\r\n?/g, '\n').trim().slice(0, max);

function registerSiteEnquiries(app, { store, auditLog, submitLimiter, requireStaff }) {
  const all = () => {
    const list = store.getSiteEnquiries();
    return Array.isArray(list) ? list : [];
  };

  app.post('/api/public/enquiries', submitLimiter, (req, res) => {
    const b = req.body || {};
    // Honeypot: real visitors never see or fill this field
    if (clean(b.website, 200)) return res.json({ success: true, message: 'Thank you. We will get back to you soon.' });
    const name = clean(b.name, 80);
    const phone = clean(b.phone, 24);
    const email = clean(b.email, 120);
    const message = cleanMultiline(b.message, 2000);
    const page = clean(b.page, 60).replace(/[^a-z0-9/._-]/gi, '');
    const errors = [];
    if (name.length < 2) errors.push('Please enter your name.');
    if (!/^[+\d][\d\s-]{6,20}$/.test(phone)) errors.push('Please enter a valid phone number.');
    if (email && !/^[^\s@"'<>]+@[^\s@"'<>]+\.[a-z]{2,}$/i.test(email)) errors.push('Please enter a valid email address, or leave it empty.');
    if (message.length < 5) errors.push('Please write a short message.');
    if (errors.length) return res.status(400).json({ success: false, message: errors[0], errors });
    const entry = { id: `ENQ-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`, name, phone, email, message, page, status: 'New', createdAt: new Date().toISOString() };
    store.saveSiteEnquiries([entry, ...all()].slice(0, MAX_STORED));
    res.status(201).json({ success: true, message: 'Thank you. We will get back to you soon.' });
  });

  app.get('/api/admin/site-enquiries', requireStaff, (_req, res) => {
    res.json({ success: true, data: all() });
  });

  app.patch('/api/admin/site-enquiries/:id', requireStaff, (req, res) => {
    const status = String((req.body || {}).status || '');
    if (!STATUSES.includes(status)) return res.status(400).json({ success: false, message: 'Unknown status.' });
    const list = all();
    const item = list.find((e) => e.id === req.params.id);
    if (!item) return res.status(404).json({ success: false, message: 'Message not found.' });
    item.status = status;
    item.updatedAt = new Date().toISOString();
    store.saveSiteEnquiries(list);
    res.json({ success: true, data: item });
  });

  app.delete('/api/admin/site-enquiries/:id', requireStaff, (req, res) => {
    const list = all();
    const next = list.filter((e) => e.id !== req.params.id);
    if (next.length === list.length) return res.status(404).json({ success: false, message: 'Message not found.' });
    store.saveSiteEnquiries(next);
    auditLog.record(req, { action: 'Website Message Deleted', module: 'content', target: req.params.id, details: 'Deleted a message sent through the website enquiry form.' });
    res.json({ success: true });
  });
}

module.exports = { registerSiteEnquiries };
