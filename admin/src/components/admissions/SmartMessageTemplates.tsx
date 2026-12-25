import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Mail, MessageCircle, MessageSquare, Sparkles } from 'lucide-react';
import type { Admission } from '../../types';
import { copyText } from '../../lib/clipboard';
import { normalizeWhatsAppDigits } from '../../lib/sanitize';

interface SmartMessageTemplatesProps {
  admission: Admission;
  missingItems: string[];
  initialTemplateId?: string;
  onSentAction: (channel: 'WhatsApp' | 'Email' | 'SMS' | 'Copied', templateLabel: string) => void;
}

interface TemplateOption {
  id: string;
  label: string;
  subject: string;
  body: string;
}

export function SmartMessageTemplates({
  admission,
  missingItems,
  initialTemplateId = 'ack',
  onSentAction,
}: SmartMessageTemplatesProps) {
  const parentName =
    admission.parent.fatherName || admission.parent.motherName || 'Parent / Guardian';
  const studentName = admission.student.fullName;
  const grade = admission.student.classApplying;
  const appId = admission.id;
  const trackerUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/admission-status?id=${encodeURIComponent(appId)}`
      : '/admission-status';

  const templates = useMemo<TemplateOption[]>(() => {
    const missingText =
      missingItems.length > 0
        ? missingItems.join(', ')
        : 'Birth Certificate, Student Passport Photo, and Previous Report Card';

    const interviewLine = admission.interview?.date
      ? `Date: ${admission.interview.date} at ${admission.interview.time || '10:00 AM'}\nVenue: ${admission.interview.location || 'Principal Office, India Mission Campus, Mirganj, Purnea'}`
      : 'Date & Time: Please reply with your preferred weekday morning slot (9:00 AM – 12:30 PM)\nVenue: Admissions Office, India Mission Campus, Mirganj, Purnea';

    return [
      {
        id: 'ack',
        label: 'Application Received',
        subject: `Admission Application Received — ${studentName} (${appId})`,
        body: `Namaste ${parentName},\n\nThank you for applying to Christ Mission School, Purnea for ${studentName} (${grade}). Your Application ID is ${appId}.\n\nYou can track your live status anytime at: ${trackerUrl}\n\nOur Admissions Desk will contact you shortly regarding document verification and interaction timings.\n\nWarm regards,\nAdmissions Office — Christ Mission School, Mirganj, Purnea`,
      },
      {
        id: 'interview',
        label: 'Interview Invitation',
        subject: `Interaction & Document Verification Slot — ${studentName} (${appId})`,
        body: `Dear ${parentName},\n\nWe are pleased to invite you and ${studentName} (${grade}, Application ID: ${appId}) for a brief family interaction & document verification at Christ Mission School.\n\n${interviewLine}\n\nPlease bring the original Birth Certificate and 2 passport-size photos.\n\nWarm regards,\nAdmissions Office — Christ Mission School, Purnea`,
      },
      {
        id: 'docs',
        label: 'Missing Docs / Photo Reminder',
        subject: `Action Needed: Pending Items for ${studentName} (${appId})`,
        body: `Dear ${parentName},\n\nTo complete the review of ${studentName}'s admission application (${grade}, Application ID: ${appId}), please share the following pending item(s): ${missingText}.\n\nYou may send clear photos right here on WhatsApp or submit copies at the school office (Mon–Sat, 8:30 AM – 2:00 PM).\n\nThank you,\nChrist Mission School Admissions Desk`,
      },
      {
        id: 'confirmed',
        label: 'Admission Confirmed',
        subject: `Congratulations! Admission Confirmed — ${studentName} (${appId})`,
        body: `Dear ${parentName},\n\nCongratulations! We are delighted to confirm that ${studentName} has been officially selected for admission to ${grade} at Christ Mission School, Purnea (Application ID: ${appId}).\n\nDownload your official confirmation slip here: ${trackerUrl}\n\nPlease visit the Admissions Office within 5 working days to complete enrollment formalities, uniform sizing, and transport registration.\n\nWelcome to the Christ Mission School family!\nAdmissions Office, Mirganj, Purnea`,
      },
      {
        id: 'waitlist',
        label: 'Waitlist Update',
        subject: `Admission Waitlist Update — ${studentName} (${appId})`,
        body: `Dear ${parentName},\n\nThank you for applying for ${studentName} (${grade}, Application ID: ${appId}). Seats for ${grade} are currently full, and we have placed ${studentName} on our priority waitlist. We will notify you immediately if a seat opens.\n\nWarm regards,\nAdmissions Office — Christ Mission School, Purnea`,
      },
    ];
  }, [admission, missingItems, parentName, studentName, grade, appId, trackerUrl]);

  const [selectedId, setSelectedId] = useState<string>(initialTemplateId);

  useEffect(() => {
    setSelectedId(initialTemplateId);
  }, [initialTemplateId, admission.id]);

  const activeTemplate = templates.find((t) => t.id === selectedId) || templates[0];
  const [messageText, setMessageText] = useState(activeTemplate.body);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setMessageText(activeTemplate.body);
  }, [activeTemplate]);

  const cleanPhone = (admission.parent.phone || '').replace(/[^\d+]/g, '');
  const waDigits = normalizeWhatsAppDigits(admission.parent.phone);
  const waHref = waDigits ? `https://wa.me/${waDigits}?text=${encodeURIComponent(messageText)}` : '';
  const smsHref = `sms:${cleanPhone}?body=${encodeURIComponent(messageText)}`;
  const mailHref = `mailto:${admission.parent.email || ''}?subject=${encodeURIComponent(
    activeTemplate.subject
  )}&body=${encodeURIComponent(messageText)}`;

  return (
    <div className="rounded-2xl border border-[#D4AF37]/40 bg-[#FDF8E7]/70 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-bold text-[#1E3A5F]">
          <Sparkles className="h-3.5 w-3.5 text-[#B59224]" />
          Quick Communication Templates (WhatsApp · Email · SMS)
        </p>
        <span className="text-[10px] font-medium text-slate-500">
          Auto-filled &amp; logged to Audit Trail
        </span>
      </div>

      {/* Template Pills */}
      <div className="flex flex-wrap gap-1.5">
        {templates.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            onClick={() => setSelectedId(tpl.id)}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold border transition ${
              selectedId === tpl.id
                ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:border-[#1E3A5F]/40'
            }`}
          >
            {tpl.label}
          </button>
        ))}
      </div>

      {/* Editable Auto-Filled Message Body */}
      <textarea
        rows={5}
        value={messageText}
        onChange={(e) => setMessageText(e.target.value)}
        className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-800 leading-relaxed focus:border-[#1E3A5F] focus:outline-none"
      />

      {/* Send Actions */}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            void copyText(messageText);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
            onSentAction('Copied', activeTemplate.label);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Copied!' : 'Copy'}
        </button>

        {cleanPhone && (
          <a
            href={smsHref}
            onClick={() => onSentAction('SMS', activeTemplate.label)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Send SMS
          </a>
        )}

        {admission.parent.email && (
          <a
            href={mailHref}
            onClick={() => onSentAction('Email', activeTemplate.label)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E3A5F]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#1E3A5F] hover:bg-[#1E3A5F]/5"
          >
            <Mail className="h-3.5 w-3.5" />
            Send Email
          </a>
        )}

        {waHref && (
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onSentAction('WhatsApp', activeTemplate.label)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 shadow-xs"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            WhatsApp
          </a>
        )}
      </div>
    </div>
  );
}
