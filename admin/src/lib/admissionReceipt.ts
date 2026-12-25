import type { Admission } from '../types';
import { escapeHtml } from './sanitize';

const esc = (s: unknown) => escapeHtml(s ?? '—');

const inr = (n?: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

function when(iso?: string) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** Opens a print-ready A4 page. autoPrint opens the print dialog straight away (choose "Save as PDF" to download). */
function openSheet(title: string, body: string, autoPrint: boolean) {
  const win = window.open('', '_blank', 'width=820,height=980');
  if (!win) return false;
  win.opener = null;
  win.document.write(`<!doctype html><html><head><title>${esc(title)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    body{font-family:Inter,Arial,sans-serif;color:#0f172a;margin:0;padding:24px;background:#fff;line-height:1.5;font-size:13px}
    .sheet{max-width:720px;margin:0 auto}
    .head{display:flex;align-items:center;gap:14px;border-bottom:3px solid #1E3A5F;padding-bottom:12px}
    .head img{width:60px;height:60px;border-radius:50%}
    .school{font-size:20px;font-weight:800;color:#1E3A5F;letter-spacing:.03em}
    .addr{font-size:11px;color:#475569}
    h1{font-size:17px;text-align:center;letter-spacing:.08em;text-transform:uppercase;color:#1E3A5F;margin:16px 0 6px}
    .sub{text-align:center;font-size:12px;color:#475569;margin-bottom:12px}
    table{width:100%;border-collapse:collapse;margin:10px 0}
    td{border:1px solid #cbd5e1;padding:7px 10px;vertical-align:top}
    td.k{width:36%;background:#f8fafc;font-weight:700;color:#334155}
    .total td{font-weight:800;font-size:14px;background:#FDF8E7}
    .badge{display:inline-block;padding:2px 10px;border-radius:999px;font-weight:700;font-size:12px;border:1px solid #1E3A5F;color:#1E3A5F}
    .sig{display:flex;justify-content:space-between;margin-top:56px;font-size:12px;color:#475569}
    .sig div{border-top:1px solid #94a3b8;padding-top:6px;min-width:200px;text-align:center}
    .note{margin-top:12px;padding:9px 12px;border-radius:8px;background:#FDF8E7;border:1px solid #D4AF37;font-size:12px}
    .copy{margin-top:26px;border-top:1px dashed #94a3b8;padding-top:8px;font-size:11px;color:#64748b;text-align:center}
    .bar{margin:18px 0;text-align:center}
    .bar button{background:#1E3A5F;color:#fff;border:0;border-radius:8px;padding:9px 18px;font-weight:700;cursor:pointer}
    @media print{.no-print{display:none}body{padding:0}}
  </style></head><body><div class="sheet">
  <div class="head"><img src="/assets/cms-logo.png" alt="">
    <div><div class="school">CHRIST MISSION SCHOOL</div>
    <div class="addr">India Mission Campus, Mirganj, Purnea, Bihar – 854304 · +91 77829 54214 · cmsmirganj@gmail.com</div></div></div>
  ${body}
  <div class="bar no-print"><button onclick="window.print()">Print / Save as PDF</button></div>
  </div>${autoPrint ? '<script>window.addEventListener("load",function(){setTimeout(function(){window.print()},300)})</script>' : ''}</body></html>`);
  win.document.close();
  return true;
}

function paymentRows(a: Admission) {
  const p = a.payment || ({} as Admission['payment']);
  const total = p.amountTotal ?? p.amount ?? 0;
  const paid = p.amountPaid ?? (p.status === 'Paid' ? total : 0);
  const due = p.balanceDue ?? Math.max(0, total - paid);
  return `
    <tr><td class="k">Admission / Registration Fee</td><td>${inr(p.feeBase ?? total)}</td></tr>
    ${p.feeBase !== undefined && p.feeBase !== total ? `<tr><td class="k">Discount / Adjustment</td><td>− ${inr((p.feeBase || 0) - total)}${p.adjustmentReason ? ` (${esc(p.adjustmentReason)})` : ''}</td></tr>` : ''}
    <tr><td class="k">Total Fee</td><td>${inr(total)}</td></tr>
    <tr class="total"><td class="k">Amount Received</td><td>${inr(paid)}</td></tr>
    <tr><td class="k">Balance Due</td><td>${inr(due)}</td></tr>
    <tr><td class="k">Payment Mode</td><td>${esc(p.method || '—')}${p.transactionRef ? ` · Ref: ${esc(p.transactionRef)}` : ''}</td></tr>
    <tr><td class="k">Payment Status</td><td><span class="badge">${esc(p.status)}</span></td></tr>`;
}

/** Official fee receipt with signature lines. */
export function printAdmissionReceipt(a: Admission) {
  const p = a.payment || ({} as Admission['payment']);
  const total = p.amountTotal ?? p.amount ?? 0;
  const paid = p.amountPaid ?? (p.status === 'Paid' ? total : 0);
  const due = p.balanceDue ?? Math.max(0, total - paid);
  const body = `
  <h1>Fee Receipt</h1>
  <div class="sub">Receipt No. <b>${esc(p.receiptNumber || 'Not issued (no amount received)')}</b> · ${esc(when(p.collectedAt || p.paidAt || a.submittedAt))}</div>
  <table>
    <tr><td class="k">Application / Admission ID</td><td><b>${esc(a.id)}</b></td></tr>
    <tr><td class="k">Student Name</td><td>${esc(a.student?.fullName)}</td></tr>
    <tr><td class="k">Class / Grade</td><td>${esc(a.student?.classApplying)} · Session ${esc(a.sessionYear)}</td></tr>
    <tr><td class="k">Parent / Guardian</td><td>${esc(a.parent?.fatherName || a.parent?.motherName)} · ${esc(a.parent?.phone)}</td></tr>
    ${paymentRows(a)}
    <tr><td class="k">Received / Verified By</td><td>${esc(p.receivedBy || p.verifiedBy || a.enteredByName || '—')}</td></tr>
  </table>
  ${due > 0 ? `<div class="note">A balance of <b>${inr(due)}</b> is still due. Please keep this receipt and bring it when paying the balance.</div>` : ''}
  <div class="sig"><div>Parent / Guardian Signature</div><div>Cashier / Authorised Signatory<br>(School Seal)</div></div>
  <div class="copy">This is a computer-generated receipt from the Christ Mission School admission office.</div>`;
  return openSheet(`Receipt ${p.receiptNumber || a.id}`, body, false);
}

/** Admission slip for the family (opens the print dialog so it can be saved as PDF). */
export function downloadAdmissionSlip(a: Admission, trackerUrl: string) {
  const verified = (a.documents || []).filter((d) => d.verification?.status === 'Verified' && d.key !== 'payment_proof');
  const body = `
  <h1>Admission Slip</h1>
  <div class="sub">Academic Session ${esc(a.sessionYear)} · Entered ${esc(when(a.enteredAt || a.submittedAt))}</div>
  <table>
    <tr><td class="k">Application / Admission ID</td><td><b>${esc(a.id)}</b></td></tr>
    <tr><td class="k">Student Name</td><td>${esc(a.student?.fullName)}</td></tr>
    <tr><td class="k">Date of Birth · Gender</td><td>${esc(a.student?.dob)} · ${esc(a.student?.gender)}</td></tr>
    <tr><td class="k">Class / Grade Applied</td><td>${esc(a.student?.classApplying)}</td></tr>
    <tr><td class="k">Father / Mother</td><td>${esc(a.parent?.fatherName)} / ${esc(a.parent?.motherName)}</td></tr>
    <tr><td class="k">Mobile · Email</td><td>${esc(a.parent?.phone)} · ${esc(a.parent?.email || '—')}</td></tr>
    <tr><td class="k">Address</td><td>${esc(a.address?.street || '—')} ${a.address?.pin ? `– ${esc(a.address.pin)}` : ''}</td></tr>
    <tr><td class="k">Application Status</td><td>${esc(a.status)}</td></tr>
    ${paymentRows(a)}
    <tr><td class="k">Receipt No.</td><td>${esc(a.payment?.receiptNumber || '—')}</td></tr>
    <tr><td class="k">Documents Verified</td><td>${verified.length ? verified.map((d) => esc(d.label)).join(', ') : 'None yet'}</td></tr>
  </table>
  <div class="note">Track this application online: <b>${esc(trackerUrl)}</b> (use the Application ID and registered mobile number).</div>
  <div class="sig"><div>Parent / Guardian Signature</div><div>Admission Officer</div></div>`;
  return openSheet(`Admission Slip ${a.id}`, body, true);
}
