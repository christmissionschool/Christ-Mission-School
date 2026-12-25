/**
 * "Smart" helpers: transparent rule-based scoring and insights.
 * Every score comes with the reasons behind it, so staff can see why.
 */
import type { Admission, CareerApplication, PaymentRecord, SeatSummaryRow } from '../types';
import { daysAgo } from './exportUtils';
import { localDateYmd } from './sanitize';

/** Subjects the school is currently recruiting for (from the website's careers section). */
export const NEEDED_SUBJECTS = ['maths', 'mathematics', 'science', 'physics', 'chemistry', 'biology', 'english', 'computer'];

export interface FitResult {
  score: number; // 0-100
  label: 'Strong match' | 'Good match' | 'Possible match' | 'Weak match';
  reasons: string[];
  gaps: string[];
}

export function careerFit(c: CareerApplication): FitResult {
  let score = 0;
  const reasons: string[] = [];
  const gaps: string[] = [];
  const qual = `${c.education.qualification}`.toLowerCase();
  const subjectText = `${c.position.subject} ${c.position.role} ${c.skills}`.toLowerCase();
  const years = parseFloat(String(c.experience.years).replace(/[^0-9.]/g, '')) || 0;
  const bed = String(c.education.bed || '').toLowerCase();

  if (/(^|\b)(m\.?\s?a|m\.?\s?sc|m\.?\s?com|mca|m\.?\s?tech|post\s*grad|pg|ph\.?d|m\.?\s?ed)/.test(qual)) {
    score += 25;
    reasons.push('Post-graduate qualification');
  } else if (/(b\.?\s?a|b\.?\s?sc|b\.?\s?com|bca|b\.?\s?tech|grad|degree|b\.?\s?e)/.test(qual)) {
    score += 18;
    reasons.push('Graduate');
  } else {
    gaps.push('Graduate / post-graduate degree not clear');
  }

  const nonTeaching = /administrative|sports|coordinator|assistant/i.test(c.position.role || '');
  if (nonTeaching) {
    score += 45;
    reasons.push(`Applying for a non-teaching post (${c.position.role})`);
  } else if (bed.startsWith('y') || bed.includes('complete') || bed.includes('b.ed') || /b\.?\s?ed/.test(qual)) {
    score += 20;
    reasons.push('Has B.Ed.');
  } else if (bed.includes('pursu') || bed.includes('progress')) {
    score += 10;
    reasons.push('B.Ed. in progress');
  } else {
    gaps.push('No B.Ed. (preferred)');
  }

  if (nonTeaching) {
    // B.Ed. and subject fit do not apply; already scored above
  } else if (NEEDED_SUBJECTS.some((s) => subjectText.includes(s))) {
    score += 25;
    reasons.push('Teaches a subject we need (Maths / Science / English / Computer)');
  } else if (/teacher/.test(subjectText)) {
    score += 10;
  }

  if (years >= 5) {
    score += 20;
    reasons.push(`${years}+ years' experience`);
  } else if (years >= 2) {
    score += 14;
    reasons.push(`${years} years' experience`);
  } else if (years > 0) {
    score += 7;
    reasons.push('Some experience');
  } else {
    gaps.push('No teaching experience stated');
  }

  if (c.coverLetter && c.coverLetter.length > 150) {
    score += 5;
    reasons.push('Wrote a detailed cover letter');
  }
  if (c.resume) score += 5;
  else gaps.push('No resume attached');

  score = Math.min(100, score);
  const label: FitResult['label'] =
    score >= 75 ? 'Strong match' : score >= 55 ? 'Good match' : score >= 35 ? 'Possible match' : 'Weak match';
  return { score, label, reasons, gaps };
}

/** Turns admission fee data on admission records into read-only ledger rows. */
export function admissionFeeRows(admissions: Admission[]): PaymentRecord[] {
  return admissions
    .filter((a) => a.payment && (Number(a.payment.amountPaid) > 0 || Number(a.payment.amount) > 0))
    .map((a) => {
      const isPartialPaid = a.payment.status === 'Partially Paid' && Number(a.payment.amountPaid) > 0;
      const effectiveAmount =
        a.payment.status === 'Paid' || isPartialPaid
          ? Number(a.payment.amountPaid ?? a.payment.amount) || 0
          : Number(a.payment.amount) || 0;
      return {
        id: `ADM-FEE-${a.id}`,
        type: 'admission' as const,
        purpose: isPartialPaid ? `Admission fee (partial) · ${a.id}` : `Admission fee · ${a.id}`,
        amount: effectiveAmount,
        currency: a.payment.currency || 'INR',
        status:
          a.payment.status === 'Paid' || isPartialPaid
            ? ('Paid' as const)
            : a.payment.status === 'Failed'
              ? ('Failed' as const)
              : a.payment.status === 'Free / Waived'
                ? ('Cancelled' as const)
                : ('Initiated' as const),
        method: a.payment.method || '—',
        reference: a.payment.reference,
        source: 'admission-record' as const,
        payer: { name: a.parent.fatherName || a.parent.motherName || a.student.fullName, email: a.parent.email, phone: a.parent.phone },
        paidAt: a.payment.paidAt,
        createdAt: a.submittedAt,
        auditLog: [],
        readOnly: true,
      };
    });
}

export interface AttentionItem {
  id: string;
  tone: 'urgent' | 'warn' | 'info' | 'good';
  title: string;
  detail: string;
  to: string;
  count: number;
}

export function buildAttentionList(
  admissions: Admission[],
  careers: CareerApplication[],
  payments: PaymentRecord[],
  seats: SeatSummaryRow[] = []
): AttentionItem[] {
  const items: AttentionItem[] = [];
  const today = localDateYmd();
  const closed = (a: Admission) => ['Confirmed / Enrolled', 'Approved', 'Rejected'].includes(a.status);

  const untouched = admissions.filter((a) => (a.status === 'New Enquiry' || a.status === 'Pending') && daysAgo(a.submittedAt) >= 2);
  if (untouched.length)
    items.push({
      id: 'adm-untouched',
      tone: 'urgent',
      title: `${untouched.length} admission enquir${untouched.length === 1 ? 'y' : 'ies'} waiting over 2 days`,
      detail: 'Families who have not been contacted yet. Call them first.',
      to: '/admissions?queue=OVERDUE',
      count: untouched.length,
    });

  const overdueFollow = admissions.filter((a) => !closed(a) && a.followUpAt && a.followUpAt.slice(0, 10) < today);
  if (overdueFollow.length)
    items.push({
      id: 'adm-followup',
      tone: 'urgent',
      title: `${overdueFollow.length} follow-up call${overdueFollow.length === 1 ? '' : 's'} overdue`,
      detail: 'Promised callbacks whose date has passed.',
      to: '/admissions?queue=CALLBACKS_DUE',
      count: overdueFollow.length,
    });

  const interviewsToday = admissions.filter((a) => !closed(a) && a.interview?.date === today);
  const upcoming = admissions.filter((a) => !closed(a) && a.interview?.date && a.interview.date >= today);
  if (upcoming.length)
    items.push({
      id: 'adm-interviews',
      tone: interviewsToday.length ? 'warn' : 'info',
      title: interviewsToday.length
        ? `${interviewsToday.length} family interview${interviewsToday.length === 1 ? '' : 's'} today`
        : `${upcoming.length} upcoming family interview${upcoming.length === 1 ? '' : 's'}`,
      detail: 'Scheduled admission interactions.',
      to: '/admissions?queue=UPCOMING_INTERVIEWS',
      count: upcoming.length,
    });

  const docsToCheck = admissions.filter(
    (a) => !closed(a) && (a.documents || []).some((d) => !d.missingFile && (d.verification?.status || 'Pending') === 'Pending')
  );
  if (docsToCheck.length)
    items.push({
      id: 'adm-docs',
      tone: 'warn',
      title: `${docsToCheck.length} application${docsToCheck.length === 1 ? ' has' : 's have'} documents to verify`,
      detail: 'Uploaded certificates and ID proofs waiting for a check.',
      to: '/admissions?docs=TO_REVIEW',
      count: docsToCheck.length,
    });

  const payToVerify = admissions.filter((a) => a.payment?.status === 'Verification Pending');
  if (payToVerify.length)
    items.push({
      id: 'adm-pay-verify',
      tone: 'urgent',
      title: `${payToVerify.length} reported fee payment${payToVerify.length === 1 ? '' : 's'} to confirm`,
      detail: 'Parents entered a payment reference. Match it with the bank statement, then confirm or mark not received.',
      to: '/admissions?payment=To%20Verify',
      count: payToVerify.length,
    });

  const docsRequired = admissions.filter((a) => a.status === 'Documents Required' && daysAgo(a.auditLog?.[0]?.timestamp || a.submittedAt) >= 5);
  if (docsRequired.length)
    items.push({
      id: 'adm-docs-waiting',
      tone: 'info',
      title: `${docsRequired.length} famil${docsRequired.length === 1 ? 'y has' : 'ies have'} not sent requested documents for 5+ days`,
      detail: 'A reminder call may help.',
      to: '/admissions?status=Documents%20Required',
      count: docsRequired.length,
    });

  const nearlyFull = seats.filter((r) => r.limit && r.remaining !== null && r.remaining <= Math.max(2, Math.ceil(r.limit * 0.1)));
  if (nearlyFull.length)
    items.push({
      id: 'adm-seats',
      tone: nearlyFull.some((r) => r.remaining === 0) ? 'urgent' : 'warn',
      title: `${nearlyFull.length} class${nearlyFull.length === 1 ? ' is' : 'es are'} full or nearly full`,
      detail: nearlyFull.map((r) => `${r.grade}: ${r.remaining} seat${r.remaining === 1 ? '' : 's'} left`).join(' · '),
      to: '/admissions',
      count: nearlyFull.length,
    });

  const underReview = admissions.filter((a) => a.status === 'Under Review');
  if (underReview.length)
    items.push({
      id: 'adm-review',
      tone: 'warn',
      title: `${underReview.length} application${underReview.length === 1 ? '' : 's'} under review`,
      detail: 'Need a decision: approve, interview or reject.',
      to: '/admissions',
      count: underReview.length,
    });

  const unpaid = admissions.filter((a) => !closed(a) && (a.payment.status === 'Pending' || a.payment.status === 'Failed'));
  if (unpaid.length)
    items.push({
      id: 'adm-unpaid',
      tone: 'warn',
      title: `${unpaid.length} admission fee${unpaid.length === 1 ? '' : 's'} not paid`,
      detail: 'Pending or failed application-fee payments.',
      to: '/admissions?queue=INCOMPLETE',
      count: unpaid.length,
    });

  const newJobs = careers.filter((c) => c.status === 'New');
  if (newJobs.length) {
    const strong = newJobs.filter((c) => careerFit(c).score >= 75).length;
    items.push({
      id: 'jobs-new',
      tone: strong ? 'warn' : 'info',
      title: `${newJobs.length} new job application${newJobs.length === 1 ? '' : 's'} to review`,
      detail: strong ? `${strong} look like strong matches for the posts we need.` : 'Not yet opened by staff.',
      to: '/careers?status=New',
      count: newJobs.length,
    });
  }

  const stuck = payments.filter((p) => !p.readOnly && p.status === 'Initiated' && daysAgo(p.createdAt) >= 1);
  if (stuck.length)
    items.push({
      id: 'pay-stuck',
      tone: 'info',
      title: `${stuck.length} online payment${stuck.length === 1 ? '' : 's'} started but not confirmed`,
      detail: 'Check with the bank statement and mark Paid or Failed.',
      to: '/payments?status=Initiated',
      count: stuck.length,
    });

  const failed = payments.filter((p) => !p.readOnly && p.status === 'Failed' && daysAgo(p.createdAt) <= 14);
  if (failed.length)
    items.push({
      id: 'pay-failed',
      tone: 'warn',
      title: `${failed.length} failed payment${failed.length === 1 ? '' : 's'} in the last 2 weeks`,
      detail: 'The payer may need help completing their payment.',
      to: '/payments?status=Failed',
      count: failed.length,
    });

  if (items.length === 0)
    items.push({
      id: 'all-clear',
      tone: 'good',
      title: 'All caught up',
      detail: 'No overdue enquiries, follow-ups or unreviewed applications.',
      to: '/admissions',
      count: 0,
    });
  return items;
}
