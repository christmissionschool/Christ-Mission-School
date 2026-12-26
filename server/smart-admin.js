/**
 * Smart Admin routes: job applications (careers), payment ledger (admission fees,
 * careers fees, donations) and offline donations.
 *
 * Before this module, careers applications and donations were only kept in the
 * visitor's own browser (localStorage), so staff never saw them in the Admin Console.
 */
const fs = require('fs');
const path = require('path');
const { getCloudSync } = require('./cloud-sync');
const crypto = require('crypto');
const security = require('./security');

const CAREER_STATUSES = ['New', 'Under Review', 'Shortlisted', 'Interview Scheduled', 'On Hold', 'Hired', 'Rejected'];
const PAYMENT_STATUSES = ['Initiated', 'Paid', 'Failed', 'Refunded', 'Cancelled'];
const PAYMENT_TYPES = ['admission', 'careers', 'donation', 'other'];

const MAX_RESUME_BYTES = 5 * 1024 * 1024;
const RESUME_TYPES = {
  'application/pdf': '.pdf',
  'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
};

function str(v, max = 500) {
  if (v === undefined || v === null || typeof v === 'object') return '';
  return String(v).trim().slice(0, max);
}

function classifyPurpose(purpose) {
  const p = String(purpose || '').toLowerCase();
  if (p.includes('career') || p.includes('job')) return 'careers';
  if (p.includes('admission') || p.includes('application fee')) return 'admission';
  if (p.includes('donat') || p.includes('support') || p.includes('mission') || p.includes('sponsor')) return 'donation';
  return p ? 'donation' : 'other';
}

function createLedger(store) {
  /** Record a payment the moment the gateway hand-off starts. Never throws. */
  function recordInitiated({ orderId, amount, currency, purpose, name, email, phone, method, admissionId, gatewayMode }) {
    try {
      const list = store.getPayments();
      if (list.some((p) => p.id === orderId)) return;
      list.unshift({
        id: orderId,
        type: classifyPurpose(purpose),
        purpose: str(purpose, 120) || 'Online payment',
        amount: Number(amount) || 0,
        currency: str(currency, 8).toUpperCase() || 'INR',
        status: 'Initiated',
        method: str(method, 40) || 'Online Gateway',
        source: 'gateway',
        payer: { name: str(name, 120), email: str(email, 160), phone: str(phone, 20) },
        admissionId: admissionId ? str(admissionId, 40) : undefined,
        gatewayMode: gatewayMode ? str(gatewayMode, 10) : undefined,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        auditLog: [],
      });
      store.savePayments(list);
    } catch (err) {
      console.error('Payment ledger: could not record initiated payment:', err.message);
    }
  }

  /**
   * Update a ledger entry from a verified gateway reply ({ orderId, success, amount, bankRef }).
   * A payment that is already Paid is never changed again, so a repeated callback cannot count twice.
   * Returns { entry, changed, mismatch } or null when the order is unknown.
   */
  function recordGatewayResult(reply) {
    try {
      if (!reply || !reply.orderId) return null;
      const list = store.getPayments();
      const idx = list.findIndex((p) => p.id === reply.orderId);
      if (idx === -1) return null;
      const entry = list[idx];
      if (entry.status === 'Paid') return { entry, changed: false, mismatch: false };
      const mismatch = reply.amount !== null && reply.amount !== undefined && Math.abs(Number(reply.amount) - Number(entry.amount)) > 0.009;
      const ok = Boolean(reply.success) && !mismatch;
      const now = new Date().toISOString();
      list[idx] = {
        ...entry,
        status: ok ? 'Paid' : 'Failed',
        paidAt: ok ? now : entry.paidAt,
        reference: reply.bankRef || entry.reference,
        updatedAt: now,
        auditLog: [
          {
            id: `aud-${Date.now()}`,
            timestamp: now,
            actorName: 'Payment Gateway',
            action: ok ? 'Payment Confirmed' : 'Payment Failed',
            details: mismatch
              ? `The bank reported ₹${reply.amount}, but ₹${entry.amount} was expected. Not counted as paid.`
              : 'Status reported by the bank payment gateway callback.',
          },
          ...(entry.auditLog || []),
        ],
      };
      store.savePayments(list);
      return { entry: list[idx], changed: true, mismatch };
    } catch (err) {
      console.error('Payment ledger: could not record gateway result:', err.message);
      return null;
    }
  }

  return { recordInitiated, recordGatewayResult };
}

function registerSmartAdminRoutes(app, { store, requireSuperAdmin, makeAuditEntry, auditLog, uploadJsonLimit }) {
  const RESUME_DIR = path.join(store.DATA_DIR, 'career-resumes');

  function saveResume(appId, resume) {
    if (!resume || typeof resume.dataUrl !== 'string' || !resume.dataUrl.startsWith('data:')) {
      return null;
    }
    const buf = security.decodeDataUrl(resume.dataUrl);
    if (!buf || buf.length === 0 || buf.length > MAX_RESUME_BYTES) return null;
    // Verify real magic bytes (PDF, OLE2 .doc, OOXML .docx) — never trust client MIME or filename extension
    const sniffed = security.sniffDocument(buf);
    if (!sniffed) {
      return { error: 'Resume must be a valid PDF, DOC, or DOCX file (under 5 MB).' };
    }
    if (!fs.existsSync(RESUME_DIR)) fs.mkdirSync(RESUME_DIR, { recursive: true });
    const safeId = appId.replace(/[^A-Za-z0-9-]/g, '');
    const fileName = `${safeId}-${crypto.randomBytes(4).toString('hex')}${sniffed.ext}`;
    fs.writeFileSync(path.join(RESUME_DIR, fileName), buf);
    return { storedFile: fileName, mime: sniffed.mime, size: buf.length };
  }

  function normalizeCareer(raw, existingIds) {
    const personal = raw.personal || {};
    const position = raw.position || {};
    const education = raw.education || {};
    const experience = raw.experience || {};
    // Always generate application ID and timestamp server-side (never trust client-chosen ID/date)
    let id = '';
    do {
      id = `CMS-C-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    } while (existingIds.has(id));
    const fee = raw.feePayment && typeof raw.feePayment === 'object' ? raw.feePayment : null;
    return {
      id,
      createdAt: new Date().toISOString(),
      status: 'New',
      personal: {
        name: str(personal.name, 120),
        dob: str(personal.dob, 20),
        gender: str(personal.gender, 20),
        mobile: str(personal.mobile, 20),
        email: str(personal.email, 160),
        marital: str(personal.marital, 30),
        address: str(personal.address, 500),
      },
      position: {
        role: str(position.role, 120),
        subject: str(position.subject, 120),
        grade: str(position.grade, 120),
        joinDate: str(position.joinDate, 30),
      },
      education: {
        qualification: str(education.qualification, 120),
        university: str(education.university, 160),
        year: str(education.year, 10),
        bed: str(education.bed, 30),
      },
      experience: {
        years: str(experience.years, 20),
        employer: str(experience.employer, 160),
        designation: str(experience.designation, 120),
        expectedSalary: str(experience.expectedSalary, 40),
      },
      skills: str(raw.skills, 1000),
      languages: str(raw.languages, 300),
      coverLetter: str(raw.coverLetter, 5000),
      resume: raw.resume
        ? { name: str(raw.resume.name, 160), size: Number(raw.resume.size) || 0, type: str(raw.resume.type, 120) }
        : null,
      feePayment: fee
        ? {
            reference: str(fee.transactionReference || fee.reference, 80),
            method: str(fee.paymentMethod || fee.method, 40),
            amount: Number(fee.amount) || 0,
            paidAt: str(fee.paidAt, 40),
            verified: false,
          }
        : null,
      notes: '',
      rating: 0,
      source: 'Website',
      auditLog: [],
    };
  }

  /* ---------------- PUBLIC: careers form submission ---------------- */
  const careersSubmitLimiter = security.createRateLimiter({
    windowMs: 10 * 60 * 1000,
    max: 10,
    message: 'Too many submissions. Please try again later.',
  });
  const careerMiddlewares = uploadJsonLimit ? [careersSubmitLimiter, uploadJsonLimit] : [careersSubmitLimiter];
  app.post('/api/public/careers', ...careerMiddlewares, (req, res) => {
    const raw = req.body || {};
    if (!raw.personal || !str(raw.personal.name) || !(str(raw.personal.mobile) || str(raw.personal.email))) {
      return res.status(400).json({ success: false, message: 'Name and a phone number or email are required.' });
    }
    const list = store.getCareers();
    const item = normalizeCareer(raw, new Set(list.map((c) => c.id)));
    if (raw.resume && raw.resume.dataUrl) {
      try {
        const saved = saveResume(item.id, raw.resume);
        if (saved && saved.error) {
          return res.status(400).json({ success: false, message: saved.error });
        }
        if (saved) Object.assign(item.resume, saved);
      } catch (err) {
        console.error('Could not store resume file:', err.message);
        return res.status(400).json({ success: false, message: 'Resume file could not be processed. Please upload a valid PDF, DOC, or DOCX.' });
      }
    }
    item.auditLog.unshift(
      makeAuditEntry(null, 'Application Received', `Applied for ${item.position.role || 'a position'} via the website.`)
    );
    list.unshift(item);
    store.saveCareers(list);
    res.status(201).json({ success: true, data: { id: item.id } });
  });

  /* ---------------- ADMIN: careers ---------------- */
  app.get('/api/admin/careers', requireSuperAdmin, (_req, res) => {
    res.json({ success: true, data: store.getCareers() });
  });

  app.patch('/api/admin/careers/:id', requireSuperAdmin, (req, res) => {
    const list = store.getCareers();
    const idx = list.findIndex((c) => c.id === req.params.id);
    if (idx === -1) return res.status(404).json({ success: false, message: 'Job application not found.' });
    const prev = list[idx];
    const patch = req.body || {};
    const next = { ...prev };
    const logs = [];
    if (patch.status !== undefined && patch.status !== prev.status) {
      if (!CAREER_STATUSES.includes(patch.status)) {
        return res.status(400).json({ success: false, message: 'Unknown status.' });
      }
      next.status = patch.status;
      logs.push(makeAuditEntry(req.adminAccount, 'Status Updated', `Changed status from "${prev.status}" to "${patch.status}".`));
    }
    if (patch.notes !== undefined && patch.notes !== prev.notes) {
      next.notes = str(patch.notes, 5000);
      logs.push(makeAuditEntry(req.adminAccount, 'Notes Updated', next.notes ? `Saved note: "${next.notes.slice(0, 120)}"` : 'Cleared notes.'));
    }
    if (patch.rating !== undefined && Number(patch.rating) !== prev.rating) {
      next.rating = Math.max(0, Math.min(5, Math.round(Number(patch.rating) || 0)));
      logs.push(makeAuditEntry(req.adminAccount, 'Rating Updated', `Rated ${next.rating}/5.`));
    }
    if (patch.interview !== undefined) {
      next.interview = patch.interview
        ? { date: str(patch.interview.date, 20), time: str(patch.interview.time, 20), location: str(patch.interview.location, 120) }
        : null;
      logs.push(
        makeAuditEntry(
          req.adminAccount,
          next.interview ? 'Interview Scheduled' : 'Interview Cleared',
          next.interview ? `Interview on ${next.interview.date} at ${next.interview.time}.` : 'Removed interview slot.'
        )
      );
    }
    next.auditLog = [...logs, ...(prev.auditLog || [])];
    list[idx] = next;
    store.saveCareers(list);
    if (auditLog && logs.length > 0) {
      auditLog.record(req, { action: 'Career Application Updated', module: 'careers', target: next.id, details: logs.map((l) => l.details).join(' ') });
    }
    res.json({ success: true, data: next });
  });

  app.post('/api/admin/careers/bulk-status', requireSuperAdmin, (req, res) => {
    const { ids, status } = req.body || {};
    if (!Array.isArray(ids) || ids.length === 0 || !CAREER_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, message: 'Provide application IDs and a valid status.' });
    }
    const idSet = new Set(ids);
    const list = store.getCareers().map((c) => {
      if (!idSet.has(c.id) || c.status === status) return c;
      return {
        ...c,
        status,
        auditLog: [
          makeAuditEntry(req.adminAccount, 'Status Updated (Bulk)', `Bulk-updated status from "${c.status}" to "${status}".`),
          ...(c.auditLog || []),
        ],
      };
    });
    store.saveCareers(list);
    res.json({ success: true, data: list });
  });

  app.delete('/api/admin/careers/:id', requireSuperAdmin, (req, res) => {
    const list = store.getCareers();
    const target = list.find((c) => c.id === req.params.id);
    if (!target) return res.status(404).json({ success: false, message: 'Job application not found.' });
    store.saveCareers(list.filter((c) => c.id !== req.params.id));
    if (target.resume && target.resume.storedFile) {
      const f = path.join(RESUME_DIR, path.basename(target.resume.storedFile));
      getCloudSync().forget(f);
      try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch { /* keep going */ }
    }
    if (auditLog) {
      auditLog.record(req, { action: 'Career Application Deleted', module: 'careers', target: target.id, details: `Deleted job application for ${target.personal?.name || target.id}.` });
    }
    res.json({ success: true });
  });

  app.get('/api/admin/careers/:id/resume', requireSuperAdmin, async (req, res) => {
    const item = store.getCareers().find((c) => c.id === req.params.id);
    if (!item || !item.resume || !item.resume.storedFile) {
      return res.status(404).json({ success: false, message: 'No resume file stored for this application.' });
    }
    const f = path.join(RESUME_DIR, path.basename(item.resume.storedFile));
    await getCloudSync().ensureLocal(f);
    if (!fs.existsSync(f)) return res.status(404).json({ success: false, message: 'Resume file missing.' });
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Content-Type', item.resume.mime || 'application/octet-stream');
    const downloadName = (item.resume.name || path.basename(f)).replace(/[^A-Za-z0-9._ -]/g, '_');
    res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
    res.sendFile(f, (err) => {
      if (err && !res.headersSent) {
        res.status(err.statusCode || 500).json({ success: false, message: 'Could not read resume file.' });
      }
    });
  });

  /* ---------------- ADMIN: payments & donations ---------------- */
  app.get('/api/admin/payments', requireSuperAdmin, (_req, res) => {
    res.json({ success: true, data: store.getPayments() });
  });

  // Record an offline payment (cash / cheque / bank transfer donation, counter fee, etc.)
  app.post('/api/admin/payments', requireSuperAdmin, (req, res) => {
    const body = req.body || {};
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ success: false, message: 'Enter an amount greater than zero.' });
    }
    if (!str(body.payer && body.payer.name)) {
      return res.status(400).json({ success: false, message: 'Payer / donor name is required.' });
    }
    const type = PAYMENT_TYPES.includes(body.type) ? body.type : 'donation';
    const status = PAYMENT_STATUSES.includes(body.status) ? body.status : 'Paid';
    const now = new Date().toISOString();
    const item = {
      id: `CMS-OFF-${Date.now().toString(36).toUpperCase()}`,
      type,
      purpose: str(body.purpose, 120) || (type === 'donation' ? 'Donation' : 'Offline payment'),
      amount: Math.round(amount * 100) / 100,
      currency: 'INR',
      status,
      method: str(body.method, 40) || 'Cash',
      reference: str(body.reference, 80),
      source: 'offline',
      payer: { name: str(body.payer.name, 120), email: str(body.payer.email, 160), phone: str(body.payer.phone, 20) },
      notes: str(body.notes, 2000),
      // A bare date (YYYY-MM-DD) is stored at midday UTC so it shows as the same day in every time zone
      paidAt:
        status === 'Paid'
          ? body.paidAt && /^\d{4}-\d{2}-\d{2}$/.test(body.paidAt)
            ? `${body.paidAt}T12:00:00.000Z`
            : body.paidAt && !isNaN(Date.parse(body.paidAt))
              ? new Date(body.paidAt).toISOString()
              : now
          : undefined,
      createdAt: now,
      updatedAt: now,
      auditLog: [makeAuditEntry(req.adminAccount, 'Offline Payment Recorded', `Recorded ₹${amount} via ${str(body.method, 40) || 'Cash'}.`)],
    };
    const list = store.getPayments();
    list.unshift(item);
    store.savePayments(list);
    if (auditLog) {
      auditLog.record(req, { action: 'Offline Payment Recorded', module: 'payments', target: item.id, details: `Recorded ₹${item.amount} (${item.type}, ${item.method}) from ${item.payer.name}.` });
    }
    res.status(201).json({ success: true, data: item });
  });

  app.patch('/api/admin/payments/:id', requireSuperAdmin, (req, res) => {
    const list = store.getPayments();
    const idx = list.findIndex((p) => p.id === req.params.id);
    if (idx === -1) return res.status(404).json({ success: false, message: 'Payment not found.' });
    const prev = list[idx];
    const patch = req.body || {};
    const next = { ...prev, updatedAt: new Date().toISOString() };
    const logs = [];
    if (patch.status !== undefined && patch.status !== prev.status) {
      if (!PAYMENT_STATUSES.includes(patch.status)) {
        return res.status(400).json({ success: false, message: 'Unknown payment status.' });
      }
      next.status = patch.status;
      if (patch.status === 'Paid' && !prev.paidAt) next.paidAt = new Date().toISOString();
      logs.push(makeAuditEntry(req.adminAccount, 'Payment Status Updated', `Changed from "${prev.status}" to "${patch.status}".`));
    }
    if (patch.notes !== undefined && patch.notes !== prev.notes) {
      next.notes = str(patch.notes, 2000);
      logs.push(makeAuditEntry(req.adminAccount, 'Notes Updated', next.notes ? `Saved note: "${next.notes.slice(0, 120)}"` : 'Cleared notes.'));
    }
    if (patch.reference !== undefined && patch.reference !== prev.reference) {
      next.reference = str(patch.reference, 80);
      logs.push(makeAuditEntry(req.adminAccount, 'Reference Updated', `Reference set to "${next.reference}".`));
    }
    next.auditLog = [...logs, ...(prev.auditLog || [])];
    list[idx] = next;
    store.savePayments(list);
    if (auditLog && logs.length > 0) {
      auditLog.record(req, { action: 'Payment Record Updated', module: 'payments', target: next.id, details: logs.map((l) => l.details).join(' ') });
    }
    res.json({ success: true, data: next });
  });
}

module.exports = { registerSmartAdminRoutes, createLedger, CAREER_STATUSES, PAYMENT_STATUSES };
