import type { Admission } from '../types';

const esc = (s: unknown) =>
  String(s ?? '—')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function formatDate(iso?: string) {
  if (!iso) return '—';
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
}

function formatTime(hhmm?: string) {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return hhmm || '';
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${suffix}`;
}

/** Shared single-page A4 letter shell (prints cleanly; the button is hidden when printing). */
function openLetter(title: string, body: string) {
  const win = window.open('', '_blank', 'width=820,height=980');
  if (!win) return false;
  win.document.write(`<!doctype html><html><head><title>${esc(title)}</title>
  <style>
    @page { size: A4; margin: 16mm; }
    body{font-family:Inter,Arial,sans-serif;color:#0f172a;margin:0;padding:24px;background:#fff;line-height:1.55;font-size:13.5px}
    .sheet{max-width:720px;margin:0 auto}
    .head{display:flex;align-items:center;gap:14px;border-bottom:3px solid #1E3A5F;padding-bottom:12px}
    .head img{width:62px;height:62px;border-radius:50%}
    .school{font-size:20px;font-weight:800;color:#1E3A5F;letter-spacing:.03em}
    .addr{font-size:11.5px;color:#475569}
    .meta{display:flex;justify-content:space-between;margin:18px 0 10px;font-size:12.5px;color:#334155}
    h1{font-size:18px;text-align:center;letter-spacing:.06em;text-transform:uppercase;color:#1E3A5F;margin:18px 0}
    table{width:100%;border-collapse:collapse;margin:12px 0}
    td{border:1px solid #cbd5e1;padding:8px 10px;font-size:13px;vertical-align:top}
    td.k{width:34%;background:#f8fafc;font-weight:700;color:#334155}
    ul{margin:6px 0 0 18px;padding:0}
    .sig{display:flex;justify-content:space-between;margin-top:54px;font-size:12px;color:#475569}
    .sig div{border-top:1px solid #94a3b8;padding-top:6px;min-width:190px;text-align:center}
    .note{margin-top:14px;padding:10px 12px;border-radius:8px;background:#FDF8E7;border:1px solid #D4AF37;font-size:12.5px}
    @media print{.no-print{display:none}body{padding:0}}
  </style></head><body><div class="sheet">
  <div class="head"><img src="/assets/cms-logo.png" alt="">
    <div><div class="school">CHRIST MISSION SCHOOL</div>
    <div class="addr">India Mission Campus, Mirganj, Purnea, Bihar – 854304 · +91 77829 54214 · cmsmirganj@gmail.com</div></div></div>
  ${body}
  </div>
  <div class="no-print" style="text-align:center;margin-top:22px">
    <button onclick="window.print()" style="background:#1E3A5F;color:#fff;border:0;padding:10px 22px;border-radius:10px;font-weight:700;cursor:pointer">Print / Save as PDF</button>
  </div></body></html>`);
  win.document.close();
  return true;
}

/** Interview / entrance-test call letter for a shortlisted applicant. */
export function printInterviewLetter(a: Admission, officerName: string) {
  const iv = a.interview;
  if (!iv || !iv.date) return false;
  const what = iv.type === 'Entrance Test' ? 'Entrance Test' : 'Interaction / Interview';
  const where =
    iv.mode === 'Online'
      ? `Online${iv.meetingLink ? ` — ${esc(iv.meetingLink)}` : ' (link will be shared by phone)'}`
      : esc(iv.location || 'School campus');
  return openLetter(
    `Call Letter — ${a.id}`,
    `<div class="meta"><span>Ref: <strong>${esc(a.id)}</strong></span><span>Date: ${esc(formatDate(new Date().toISOString()))}</span></div>
    <p>To,<br><strong>${esc(a.parent.fatherName || a.parent.motherName || 'Parent / Guardian')}</strong><br>Parent / Guardian of ${esc(a.student.fullName)}</p>
    <h1>Call Letter — ${esc(what)}</h1>
    <p>Dear Parent,</p>
    <p>We are pleased to inform you that the application of <strong>${esc(a.student.fullName)}</strong> for admission to
    <strong>${esc(a.student.classApplying)}</strong> (Session ${esc(a.sessionYear || '2026–2027')}) has been shortlisted.
    You are requested to attend the ${esc(what.toLowerCase())} as scheduled below.</p>
    <table>
      <tr><td class="k">Application ID</td><td>${esc(a.id)}</td></tr>
      <tr><td class="k">Student</td><td>${esc(a.student.fullName)} · DOB ${esc(a.student.dob)}</td></tr>
      <tr><td class="k">Date</td><td>${esc(formatDate(iv.date))}</td></tr>
      <tr><td class="k">Reporting time</td><td>${esc(formatTime(iv.time))}</td></tr>
      <tr><td class="k">Venue</td><td>${where}</td></tr>
      ${iv.interviewer ? `<tr><td class="k">Evaluator</td><td>${esc(iv.interviewer)}</td></tr>` : ''}
    </table>
    <p><strong>Please bring:</strong></p>
    <ul><li>This call letter (printed or on phone)</li><li>Original birth certificate and Aadhaar card of the student</li>
    <li>Previous school report card / transfer certificate (if applicable)</li><li>Two recent passport-size photographs</li></ul>
    <div class="note">Please arrive 15 minutes early. One parent or guardian must accompany the child. To reschedule, call the admissions office at least one day before.</div>
    <div class="sig"><div>Parent / Guardian</div><div>${esc(officerName)}<br>Admissions Office</div><div>Principal</div></div>`
  );
}

/** Confirmation of admission + fee receipt for an enrolled / approved student. */
export function printAdmissionConfirmation(a: Admission, officerName: string) {
  const pay = a.payment || { amount: 0, status: 'Pending', method: '', reference: '' };
  return openLetter(
    `Admission Confirmation — ${a.id}`,
    `<div class="meta"><span>Ref: <strong>${esc(a.id)}</strong></span><span>Date: ${esc(formatDate(new Date().toISOString()))}</span></div>
    <h1>Confirmation of Admission</h1>
    <p>This is to confirm that <strong>${esc(a.student.fullName)}</strong>, child of
    ${esc([a.parent.fatherName, a.parent.motherName].filter(Boolean).join(' and ') || 'the applicant’s parents')},
    has been granted admission to <strong>${esc(a.student.classApplying)}</strong> at Christ Mission School for the academic session
    <strong>${esc(a.sessionYear || '2026–2027')}</strong>.</p>
    <table>
      <tr><td class="k">Application ID</td><td>${esc(a.id)}</td></tr>
      <tr><td class="k">Student</td><td>${esc(a.student.fullName)} · DOB ${esc(a.student.dob)} · ${esc(a.student.gender)}</td></tr>
      <tr><td class="k">Class</td><td>${esc(a.student.classApplying)}</td></tr>
      <tr><td class="k">Admission status</td><td>${esc(a.status)}</td></tr>
      <tr><td class="k">Registration fee</td><td>₹${esc(pay.amount)} · ${esc(pay.status)}${pay.method ? ` · ${esc(pay.method)}` : ''}${pay.reference ? ` · Ref ${esc(pay.reference)}` : ''}</td></tr>
      <tr><td class="k">Parent contact</td><td>${esc(a.parent.phone)}${a.parent.email ? ` · ${esc(a.parent.email)}` : ''}</td></tr>
    </table>
    <div class="note">Please complete the remaining admission formalities (fee deposit, uniform and books) at the school office within 7 days of this letter. Keep this confirmation for your records.</div>
    <div class="sig"><div>Parent / Guardian</div><div>${esc(officerName)}<br>Admissions Office</div><div>Principal (Seal &amp; Signature)</div></div>`
  );
}
