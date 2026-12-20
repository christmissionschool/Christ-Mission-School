import { useState } from 'react';
import { CheckCircle2, Download, ExternalLink, FileText, RotateCcw, XCircle } from 'lucide-react';
import type { AdmissionDocument, DocumentVerificationStatus } from '../../types';
import { StatusBadge } from '../ui/StatusBadge';

interface DocumentChecklistProps {
  documents: AdmissionDocument[];
  canVerify: boolean;
  onVerify: (docId: string, status: DocumentVerificationStatus, reason?: string) => Promise<void>;
}

function formatBytes(bytes: number) {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const REJECT_REASONS = [
  'Scan is blurred or unreadable — please upload a clear copy',
  'Wrong document uploaded',
  'Document is incomplete (pages missing)',
  'Name / date of birth does not match the application',
];

/** Per-document verification: open the file, verify it, or reject it with a reason parents will see. */
export function DocumentChecklist({ documents, canVerify, onVerify }: DocumentChecklistProps) {
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const verified = documents.filter((d) => d.verification?.status === 'Verified').length;
  const rejected = documents.filter((d) => d.verification?.status === 'Rejected').length;
  const missing = documents.filter((d) => d.missingFile).length;

  async function run(docId: string, status: DocumentVerificationStatus, why = '') {
    setBusy(docId);
    try {
      await onVerify(docId, status, why);
      setRejecting(null);
      setReason('');
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1E3A5F]">
          <FileText className="h-4 w-4 text-[#D4AF37]" />
          Document Verification ({documents.length})
        </div>
        {documents.length > 0 && (
          <p className="text-[11px] text-slate-500">
            <span className="font-semibold text-emerald-700">{verified} verified</span>
            {rejected > 0 && <span className="font-semibold text-rose-700"> · {rejected} rejected</span>}
            {missing > 0 && <span className="font-semibold text-amber-700"> · {missing} not received</span>}
          </p>
        )}
      </div>

      {documents.length === 0 ? (
        <p className="text-xs text-slate-500">No documents uploaded with this application.</p>
      ) : (
        <ul className="space-y-2.5">
          {documents.map((doc) => {
            const status = doc.missingFile ? 'Not received' : doc.verification?.status || 'Pending';
            return (
              <li key={doc.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">{doc.label}</p>
                    <p className="text-[11px] text-slate-500 truncate max-w-[260px]">
                      {doc.fileName} · {formatBytes(doc.size)}
                    </p>
                    {doc.verification?.status === 'Rejected' && doc.verification.reason && (
                      <p className="mt-1 text-[11px] text-rose-700">Reason: {doc.verification.reason}</p>
                    )}
                    {doc.verification?.by && doc.verification.status !== 'Pending' && (
                      <p className="mt-0.5 text-[10.5px] text-slate-400">
                        {doc.verification.status} by {doc.verification.by}
                        {doc.verification.at ? ` · ${new Date(doc.verification.at).toLocaleString('en-IN')}` : ''}
                      </p>
                    )}
                  </div>
                  <StatusBadge status={status} />
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {doc.url && !doc.missingFile ? (
                    <>
                      <a
                        href={doc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#1E3A5F]/40"
                      >
                        <ExternalLink className="h-3.5 w-3.5" /> Open
                      </a>
                      <a
                        href={`${doc.url}${doc.url.includes('?') ? '&' : '?'}download=1`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#1E3A5F]/40"
                      >
                        <Download className="h-3.5 w-3.5" /> Download
                      </a>
                    </>
                  ) : (
                    <span className="text-[11px] text-amber-700">
                      The file itself was not received — ask the parent to upload it from the status page.
                    </span>
                  )}
                  {canVerify && !doc.missingFile && (
                    <>
                      {doc.verification?.status !== 'Verified' && (
                        <button
                          type="button"
                          disabled={busy === doc.id}
                          onClick={() => run(doc.id, 'Verified')}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Verify
                        </button>
                      )}
                      {doc.verification?.status !== 'Rejected' && (
                        <button
                          type="button"
                          disabled={busy === doc.id}
                          onClick={() => {
                            setRejecting(rejecting === doc.id ? null : doc.id);
                            setReason('');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Reject
                        </button>
                      )}
                      {doc.verification && doc.verification.status !== 'Pending' && (
                        <button
                          type="button"
                          disabled={busy === doc.id}
                          onClick={() => run(doc.id, 'Pending')}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 disabled:opacity-60"
                          title="Undo the decision"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Undo
                        </button>
                      )}
                    </>
                  )}
                </div>

                {rejecting === doc.id && (
                  <form
                    className="mt-2 space-y-2 rounded-lg border border-rose-200 bg-white p-2.5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (reason.trim()) void run(doc.id, 'Rejected', reason.trim());
                    }}
                  >
                    <label className="block text-[11px] font-semibold text-slate-700" htmlFor={`reason-${doc.id}`}>
                      Reason (the parent sees this on the status page)
                    </label>
                    <div className="flex flex-wrap gap-1">
                      {REJECT_REASONS.map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setReason(r)}
                          className="rounded-full border border-slate-200 px-2 py-0.5 text-[10.5px] text-slate-600 hover:border-rose-300 hover:text-rose-700"
                        >
                          {r.split(' — ')[0]}
                        </button>
                      ))}
                    </div>
                    <input
                      id={`reason-${doc.id}`}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      maxLength={300}
                      required
                      placeholder="e.g. Scan is blurred — please upload a clear copy"
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-rose-400 focus:outline-none"
                    />
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setRejecting(null)} className="px-2 py-1 text-[11px] text-slate-500">
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={!reason.trim() || busy === doc.id}
                        className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-60"
                      >
                        Reject document
                      </button>
                    </div>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
