'use strict';
/**
 * Admission Entry (office / walk-in admissions keyed in by staff).
 *
 * The browser sends the same form data as the public admission form plus the office payment details.
 * Everything that matters for money is decided here, never trusted from the browser:
 *  - the fee comes from the class chosen (a discount or override is recorded with the original fee),
 *  - amounts paid and balance due are recalculated,
 *  - receipt numbers are sequential per year and can never be used twice,
 *  - transaction references cannot be reused across applications.
 */

const crypto = require('crypto');

const ONLINE_MODES = ['UPI (GPay/PhonePe/Paytm)', 'Bank Transfer (NEFT/IMPS)', 'Card', 'Payment Gateway Link'];
const ONLINE_STATUSES = ['Verified & Paid', 'Pending Verification', 'Generate Payment Link'];
const MAX_FEE = 100000;
const DOC_MAX_BYTES = 5 * 1024 * 1024;

const str = (v, max = 200) => (v == null || typeof v === 'object' ? '' : String(v).trim().slice(0, max));
const money = (v) => {
  if (typeof v !== 'number' && typeof v !== 'string') return NaN;
  if (typeof v === 'string' && v.trim() === '') return NaN;
  return Math.round(Number(v) * 100) / 100;
};

function registerAdmissionEntryRoutes(app, deps) {
  const {
    store,
    engine,
    security,
    dataDir,
    requireAdmissionsEdit,
    hasPermission,
    uploadJsonLimit,
    makeAuditEntry,
    auditLog,
    withDocUrls,
    allocateApplicationId,
    persistPassportDataUrl,
    getRequestOrigin,
  } = deps;

  function activeSessions() {
    const cfg = store.getAdmissionFormConfig();
    const published =
      (cfg.publishedSessions && cfg.publishedSessions[cfg.activeSessionId]) ||
      cfg.sessions.find((s) => s.id === cfg.activeSessionId) ||
      cfg.sessions[0];
    const draft = cfg.sessions.find((s) => s.id === cfg.activeSessionId) || published;
    return { cfg, published, draft };
  }

  /** Every receipt number already used, in applications and in the payments ledger (lower-case). */
  function usedReceipts() {
    const used = new Set();
    store.getAdmissions().forEach((a) => {
      const r = a.payment && a.payment.receiptNumber;
      if (r) used.add(String(r).toLowerCase());
    });
    store.getPayments().forEach((p) => {
      if (p && p.receiptNumber) used.add(String(p.receiptNumber).toLowerCase());
      if (p && p.id) used.add(String(p.id).toLowerCase());
    });
    return used;
  }

  function receiptFor(year, n) {
    return `ADM-${year}-${String(n).padStart(4, '0')}`;
  }

  /** The next free automatic receipt number. With reserve=true the counter moves on. */
  function nextReceipt(reserve) {
    const year = new Date().getFullYear();
    const counters = store.getReceiptCounter();
    const used = usedReceipts();
    let n = Number(counters[year] || 0) + 1;
    while (used.has(receiptFor(year, n).toLowerCase())) n += 1;
    if (reserve) {
      counters[year] = n;
      store.saveReceiptCounter(counters);
    }
    return receiptFor(year, n);
  }

  /** Checks an uploaded data URL is a real PDF/JPG/PNG/WEBP under 5 MB. Returns an error message or ''. */
  function checkUpload(dataUrl, label) {
    const buf = security.decodeDataUrl(dataUrl);
    if (!buf || buf.length < 100) return `${label}: the file could not be read.`;
    if (buf.length > DOC_MAX_BYTES) return `${label}: larger than 5 MB.`;
    const kind = security.sniffFile(buf);
    if (!kind || !['image', 'pdf'].includes(kind.kind)) return `${label}: only PDF, JPG, PNG or WEBP files are accepted.`;
    return '';
  }

  app.get('/api/admin/admissions/next-receipt', requireAdmissionsEdit, (_req, res) => {
    res.json({ success: true, data: { receiptNumber: nextReceipt(false) } });
  });

  const entryMiddlewares = uploadJsonLimit ? [uploadJsonLimit, ...requireAdmissionsEdit] : requireAdmissionsEdit;
  app.post('/api/admin/admissions/entry', ...entryMiddlewares, (req, res) => {
    const raw = req.body || {};
    const actor = req.adminAccount;
    const actorName = actor.fullName || actor.username;

    // ---- Form fields: same rules as the public admission form
    const cleaned = engine.cleanPublicSubmission(raw);
    if (cleaned.error) return res.status(400).json({ success: false, message: cleaned.error });
    const clean = cleaned.value;

    const { cfg, published, draft } = activeSessions();
    const grade = Array.isArray(published.grades)
      ? published.grades.find((g) => g.name === clean.student.classApplying)
      : null;
    if (!grade || grade.enabled === false) {
      return res.status(400).json({ success: false, message: `"${clean.student.classApplying}" is not open for admission.` });
    }
    if (clean.student.dob && ((grade.minDob && clean.student.dob < grade.minDob) || (grade.maxDob && clean.student.dob > grade.maxDob))) {
      return res.status(400).json({
        success: false,
        message: `Date of birth is outside the eligible range for ${grade.name} (${grade.minDob || 'any'} to ${grade.maxDob || 'any'}).`,
      });
    }

    // ---- Fee: from the class, with an optional recorded discount
    const p = raw.payment || {};
    const feeBase = money(grade.fee || (published.submission && published.submission.defaultFeeAmount) || 0);
    const discount = p.discount === undefined || p.discount === null || p.discount === '' ? 0 : money(p.discount);
    if (!Number.isFinite(discount) || discount < 0 || discount > feeBase) {
      return res.status(400).json({ success: false, message: `Discount must be between ₹0 and ₹${feeBase}.` });
    }
    let amountTotal = money(feeBase - discount);
    if (p.feeOverride !== undefined && p.feeOverride !== null && p.feeOverride !== '') {
      const ov = money(p.feeOverride);
      if (!Number.isFinite(ov) || ov < 0 || ov > MAX_FEE) {
        return res.status(400).json({ success: false, message: 'Fee override must be between ₹0 and ₹1,00,000.' });
      }
      amountTotal = ov;
    }
    const adjustNote = str(p.adjustmentReason, 200);
    if (amountTotal !== feeBase) {
      if (hasPermission && !hasPermission(actor, 'admissions.approve')) {
        return res.status(403).json({
          success: false,
          message: 'Your account needs approval permission to apply fee discounts or overrides.',
        });
      }
      if (!adjustNote) {
        return res.status(400).json({ success: false, message: 'Please give a reason for the discount or fee change.' });
      }
    }

    const channel = p.method === 'Online' ? 'Online' : p.method === 'Cash' ? 'Cash' : '';
    if (!channel) return res.status(400).json({ success: false, message: 'Choose Cash Payment or Online Payment.' });

    let status;
    let amountPaid = 0;
    let mode = channel === 'Cash' ? 'Cash' : '';
    let transactionRef = '';
    let onlineStatus = '';
    let needsReceipt = false;
    let cashConfirmed = false;

    const parseWhen = (v, label) => {
      if (!v) return { iso: new Date().toISOString() };
      const t = Date.parse(v);
      if (Number.isNaN(t)) return { error: `${label} is not a valid date.` };
      if (t > Date.now() + 5 * 60 * 1000) return { error: `${label} cannot be in the future.` };
      return { iso: new Date(t).toISOString() };
    };
    let when;

    if (channel === 'Cash') {
      amountPaid = p.amountReceived === undefined || p.amountReceived === null || p.amountReceived === '' ? 0 : money(p.amountReceived);
      if (!Number.isFinite(amountPaid) || amountPaid < 0 || amountPaid > amountTotal) {
        return res.status(400).json({ success: false, message: `Amount received must be between ₹0 and ₹${amountTotal}.` });
      }
      if (amountPaid > 0 && hasPermission && !hasPermission(actor, 'admissions.approve')) {
        return res.status(403).json({
          success: false,
          message: 'Your account needs approval permission to mark admission fees as paid.',
        });
      }
      if (p.cashConfirmed !== true) {
        return res.status(400).json({ success: false, message: 'Please confirm that the cash was physically received and verified.' });
      }
      cashConfirmed = true;
      when = parseWhen(p.collectedAt, 'Collection date');
      needsReceipt = amountPaid > 0;
    } else {
      mode = ONLINE_MODES.includes(p.mode) ? p.mode : '';
      if (!mode) return res.status(400).json({ success: false, message: 'Choose the online payment mode.' });
      onlineStatus = ONLINE_STATUSES.includes(p.onlineStatus) ? p.onlineStatus : '';
      if (!onlineStatus) return res.status(400).json({ success: false, message: 'Choose the online payment status.' });
      transactionRef = str(p.transactionRef, 40);
      if (onlineStatus !== 'Generate Payment Link') {
        if (!/^[A-Za-z0-9_-]{6,40}$/.test(transactionRef)) {
          return res.status(400).json({ success: false, message: 'Enter the Transaction / UTR reference (6–40 letters or numbers).' });
        }
        const refLower = transactionRef.toLowerCase();
        const refTakenInAdmissions = store
          .getAdmissions()
          .some((a) => a.payment && [a.payment.transactionRef, a.payment.reference].some((r) => r && String(r).toLowerCase() === refLower) && a.id !== raw.fromEnquiryId);
        const refTakenInLedger = store
          .getPayments()
          .some((pay) => pay && pay.reference && String(pay.reference).toLowerCase() === refLower && pay.admissionId !== raw.fromEnquiryId);
        if (refTakenInAdmissions || refTakenInLedger) {
          return res.status(409).json({ success: false, message: 'This transaction reference is already recorded on another payment.' });
        }
      }
      if (onlineStatus === 'Verified & Paid') {
        if (hasPermission && !hasPermission(actor, 'admissions.approve')) {
          return res.status(403).json({
            success: false,
            message: 'Your account needs approval permission to mark online payments as Verified & Paid.',
          });
        }
        amountPaid = p.amountReceived === undefined || p.amountReceived === '' ? amountTotal : money(p.amountReceived);
        if (!Number.isFinite(amountPaid) || amountPaid <= 0 || amountPaid > amountTotal) {
          return res.status(400).json({ success: false, message: `Amount paid must be between ₹1 and ₹${amountTotal}.` });
        }
        needsReceipt = true;
      }
      when = parseWhen(p.paymentDate, 'Payment date');
    }
    if (when.error) return res.status(400).json({ success: false, message: when.error });

    const balanceDue = money(Math.max(0, amountTotal - amountPaid));
    if (amountTotal === 0) status = 'Free / Waived';
    else if (channel === 'Online' && onlineStatus === 'Pending Verification') status = 'Verification Pending';
    else if (amountPaid >= amountTotal) status = 'Paid';
    else if (amountPaid > 0) status = 'Partially Paid';
    else status = 'Pending';

    // ---- Uploads: check every file before anything is saved
    const docDefs = (published.documents || []).filter((d) => d.status !== 'hidden');
    const verifiedKeys = Array.isArray(raw.documentsVerified)
      ? [...new Set(raw.documentsVerified.map((k) => str(k, 60)))].filter((k) => docDefs.some((d) => d.key === k))
      : [];
    if (verifiedKeys.length > 0 && hasPermission && !hasPermission(actor, 'admissions.documents')) {
      return res.status(403).json({
        success: false,
        message: 'Your account does not have permission to mark documents as verified.',
      });
    }
    const rawUploads = (Array.isArray(raw.documents) ? raw.documents : []).filter((d) => d && d.dataUrl);
    if (rawUploads.some((d) => !docDefs.some((x) => x.key === d.key))) {
      return res.status(400).json({ success: false, message: 'One of the attached files is not for a document this admission form asks for.' });
    }
    if (rawUploads.length > 8) {
      return res.status(400).json({ success: false, message: 'Attach at most 8 document files.' });
    }
    const uploads = rawUploads;
    for (const u of uploads) {
      const label = (docDefs.find((x) => x.key === u.key) || {}).label || 'Document';
      const err = checkUpload(u.dataUrl, label);
      if (err) return res.status(400).json({ success: false, message: err });
    }
    if (p.proofDataUrl) {
      const err = checkUpload(p.proofDataUrl, 'Payment proof');
      if (err) return res.status(400).json({ success: false, message: err });
    }

    // ---- Receipt number: automatic, or the number from the physical receipt book
    let receiptNumber = '';
    if (needsReceipt) {
      const manual = str(p.receiptNumber, 30);
      const auto = nextReceipt(false);
      if (manual && manual.toLowerCase() !== auto.toLowerCase()) {
        if (!/^[A-Za-z0-9/-]{3,30}$/.test(manual)) {
          return res.status(400).json({ success: false, message: 'Receipt number may only use letters, numbers, "-" and "/".' });
        }
        if (usedReceipts().has(manual.toLowerCase())) {
          return res.status(409).json({ success: false, message: `Receipt number ${manual} has already been used.` });
        }
        receiptNumber = manual;
      } else {
        receiptNumber = nextReceipt(true);
      }
    }

    // ---- Converting an existing enquiry keeps its ID instead of creating a duplicate
    const list = store.getAdmissions();
    let existingIdx = -1;
    if (raw.fromEnquiryId) {
      existingIdx = list.findIndex((a) => a.id === raw.fromEnquiryId);
      if (existingIdx === -1) return res.status(404).json({ success: false, message: 'The enquiry you started from no longer exists.' });
      const prevPay = list[existingIdx].payment || {};
      if (['Paid', 'Partially Paid'].includes(prevPay.status) || list[existingIdx].entrySource === 'admin_panel') {
        return res.status(409).json({ success: false, message: `${raw.fromEnquiryId} already has an admission entry. Open it in Admission Monitoring instead.` });
      }
    }
    const appId = existingIdx !== -1 ? list[existingIdx].id : allocateApplicationId(list, cfg, draft);
    const nowIso = new Date().toISOString();

    // ---- Store files privately
    const documents = [];
    for (const u of uploads) {
      const def = docDefs.find((x) => x.key === u.key);
      const stored = engine.storeDocuments(dataDir, appId, [{ label: def.label, fileName: u.fileName, dataUrl: u.dataUrl }]);
      stored.docs.forEach((d) =>
        documents.push({
          ...d,
          key: def.key,
          verification: verifiedKeys.includes(def.key)
            ? { status: 'Verified', reason: 'Original seen at the school office', by: actorName, at: nowIso }
            : d.verification,
        })
      );
    }
    // Originals checked at the desk without a scan are still recorded as verified
    verifiedKeys
      .filter((k) => !documents.some((d) => d.key === k))
      .forEach((k) => {
        const def = docDefs.find((x) => x.key === k);
        documents.push({
          id: `doc-${Date.now()}-${k}`,
          key: k,
          label: def.label,
          fileName: 'Original seen at office (no scan)',
          type: '',
          size: 0,
          physicalCopy: true,
          uploadedAt: nowIso,
          verification: { status: 'Verified', reason: 'Original seen at the school office', by: actorName, at: nowIso },
        });
      });
    let paymentProofUrl = '';
    if (p.proofDataUrl) {
      const stored = engine.storeDocuments(dataDir, appId, [{ label: 'Payment Proof', fileName: str(p.proofFileName, 120) || 'payment-proof', dataUrl: p.proofDataUrl }]);
      if (stored.docs[0]) {
        documents.push({ ...stored.docs[0], key: 'payment_proof' });
        paymentProofUrl = `/api/admin/admissions/${encodeURIComponent(appId)}/documents/${encodeURIComponent(stored.docs[0].id)}`;
      }
    }

    const verified = status === 'Paid' || status === 'Partially Paid';
    const prev = existingIdx !== -1 ? list[existingIdx] : null;
    const checkoutToken =
      (prev && prev.checkoutToken) ||
      (status !== 'Paid' && status !== 'Free / Waived' ? crypto.randomBytes(18).toString('base64url') : '');
    const origin = getRequestOrigin(req);
    const paymentLink =
      channel === 'Online' && onlineStatus === 'Generate Payment Link'
        ? `${origin}/payment.html?appId=${encodeURIComponent(appId)}${checkoutToken ? `&token=${encodeURIComponent(checkoutToken)}` : ''}`
        : '';
    const payment = {
      amount: amountTotal,
      currency: 'INR',
      status,
      method: channel === 'Cash' ? 'Cash' : mode,
      reference: receiptNumber || transactionRef || '',
      paidAt: verified ? when.iso : undefined,
      channel,
      mode,
      feeBase,
      discount,
      adjustmentReason: adjustNote,
      amountTotal,
      amountPaid,
      balanceDue,
      receiptNumber,
      transactionRef,
      paymentProofUrl,
      cashConfirmed,
      receivedBy: channel === 'Cash' && amountPaid > 0 ? actorName : '',
      collectedAt: when.iso,
      verifiedBy: verified ? actorName : '',
      verifiedAt: verified ? nowIso : '',
      paymentLink,
      onlineStatus,
    };
    const submissionState =
      status === 'Paid'
        ? 'Submitted (Paid)'
        : status === 'Free / Waived'
          ? 'Submitted (No Fee Required)'
          : status === 'Verification Pending'
            ? 'Submitted (Payment Verification Pending)'
            : status === 'Partially Paid'
              ? 'Submitted (Partially Paid)'
              : 'Payment Pending';

    const payText =
      status === 'Free / Waived'
        ? 'No fee charged.'
        : `${channel} · ${status} · ₹${amountPaid} of ₹${amountTotal}${balanceDue ? ` (₹${balanceDue} due)` : ''}${receiptNumber ? ` · Receipt ${receiptNumber}` : ''}${transactionRef ? ` · Ref ${transactionRef}` : ''}.`;
    const auditEntries = [
      makeAuditEntry(actor, 'Admission Entered at Office', `${clean.student.fullName} (${grade.name}) entered by ${actorName}. ${payText}`),
    ];
    if (amountTotal !== feeBase) {
      auditEntries.push(makeAuditEntry(actor, 'Fee Adjusted', `Fee changed from ₹${feeBase} to ₹${amountTotal}: ${adjustNote}`));
    }

    const record = {
      ...(prev || {}),
      id: appId,
      checkoutToken: checkoutToken || (prev && prev.checkoutToken) || undefined,
      submittedAt: prev ? prev.submittedAt : nowIso,
      status: prev && !['New Enquiry', 'Contacted', 'Pending'].includes(prev.status) ? prev.status : 'Under Review',
      submissionState,
      enquiryType: prev ? prev.enquiryType : 'Walk-in Enquiry',
      entrySource: 'admin_panel',
      enteredBy: actor.id,
      enteredByName: actorName,
      enteredAt: nowIso,
      sessionYear: published.academicYear || clean.sessionYear,
      schemaVersion: published.version || 1,
      customFields: clean.customFields,
      student: {
        ...clean.student,
        photoUrl: persistPassportDataUrl(raw.student && raw.student.photoUrl, 'student-photo', appId) || (prev && prev.student && prev.student.photoUrl) || '',
      },
      parent: {
        ...clean.parent,
        fatherPhotoUrl: persistPassportDataUrl(raw.parent && raw.parent.fatherPhotoUrl, 'father-photo', appId),
        motherPhotoUrl: persistPassportDataUrl(raw.parent && raw.parent.motherPhotoUrl, 'mother-photo', appId),
      },
      address: clean.address,
      previousSchool: clean.previousSchool,
      payment,
      documentsVerified: verifiedKeys,
      documents: [...documents, ...((prev && Array.isArray(prev.documents) ? prev.documents : []))],
      notes: str(raw.notes, 2000) || (prev ? prev.notes : ''),
      interview: prev ? prev.interview : null,
      auditLog: [...auditEntries.reverse(), ...((prev && Array.isArray(prev.auditLog)) ? prev.auditLog : [])],
    };
    if (prev) {
      record.auditLog.unshift(makeAuditEntry(actor, 'Enquiry Converted', `Enquiry ${appId} completed as a full admission entry.`));
      list[existingIdx] = record;
    } else {
      list.unshift(record);
    }
    store.saveAdmissions(list);

    // Money actually received also goes into the Payments ledger
    if (amountPaid > 0) {
      try {
        const ledger = store.getPayments();
        ledger.unshift({
          id: receiptNumber,
          receiptNumber,
          type: 'admission',
          purpose: `Admission fee — ${appId} (${grade.name})`,
          amount: amountPaid,
          currency: 'INR',
          status: 'Paid',
          method: payment.method,
          reference: transactionRef || receiptNumber,
          source: 'admin_entry',
          admissionId: appId,
          payer: { name: clean.parent.fatherName || clean.parent.motherName || clean.student.fullName, email: clean.parent.email, phone: clean.parent.phone },
          paidAt: when.iso,
          createdAt: nowIso,
          updatedAt: nowIso,
          auditLog: [makeAuditEntry(actor, 'Admission Fee Collected', payText)],
        });
        store.savePayments(ledger);
      } catch (err) {
        console.error('Could not add the admission fee to the payments ledger:', err.message);
      }
    }

    auditLog.record(req, {
      action: 'Admission Entered at Office',
      module: 'admissions',
      target: appId,
      details: `${clean.student.fullName} (${grade.name}). ${payText}`,
    });

    res.status(201).json({ success: true, data: withDocUrls(record) });
  });
}

module.exports = { registerAdmissionEntryRoutes, ONLINE_MODES, ONLINE_STATUSES };
