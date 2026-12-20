import { useState } from 'react';
import { FileCheck2, Plus, Trash2 } from 'lucide-react';
import type {
  AdmissionFormSession,
  DocumentChecklistItem,
  DocumentRequirementStatus,
} from '../../types';
import { ConfirmModal } from '../ui/ConfirmModal';

const FORMAT_OPTIONS = ['PDF', 'JPG', 'PNG', 'WEBP'];

interface DocumentChecklistTabProps {
  session: AdmissionFormSession;
  onChange: (next: AdmissionFormSession) => void;
}

export function DocumentChecklistTab({ session, onChange }: DocumentChecklistTabProps) {
  const [newLabel, setNewLabel] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<DocumentChecklistItem | null>(null);

  const docs = session.documents;

  const updateDocs = (nextDocs: DocumentChecklistItem[]) => {
    onChange({ ...session, documents: nextDocs });
  };

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!newLabel.trim()) return;
    const item: DocumentChecklistItem = {
      id: `doc-${Date.now()}`,
      key: `doc_${newLabel
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')}`,
      label: newLabel.trim(),
      description: newDesc.trim() || 'Clear scanned copy of document',
      status: 'optional',
      maxSizeMb: 5,
      acceptedFormats: ['PDF', 'JPG', 'PNG'],
    };
    updateDocs([...docs, item]);
    setNewLabel('');
    setNewDesc('');
  }

  function patchDoc(id: string, patch: Partial<DocumentChecklistItem>) {
    updateDocs(docs.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  }

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div>
          <h3 className="text-sm font-bold text-[#1E3A5F] flex items-center gap-2">
            <FileCheck2 className="h-4 w-4 text-[#D4AF37]" />
            Applicant Document Upload Checklist ({docs.filter((d) => d.status !== 'hidden').length} Active)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure which documents are Mandatory, Optional, or Hidden, along with maximum file size and allowed file formats.
          </p>
        </div>

        <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            type="text"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="Document name (e.g. Caste Certificate / Medical Fitness)"
            className="sm:col-span-5 rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
          />
          <input
            type="text"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Short guidance for parents…"
            className="sm:col-span-5 rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
          />
          <button
            type="submit"
            className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-xl bg-[#1E3A5F] px-3 py-2 text-xs font-semibold text-white hover:bg-[#142845]"
          >
            <Plus className="h-3.5 w-3.5 text-[#D4AF37]" /> Add
          </button>
        </form>
      </section>

      <div className="space-y-3">
        {docs.map((doc) => (
          <article
            key={doc.id}
            className={`rounded-2xl border bg-white p-4 shadow-xs transition ${
              doc.status === 'hidden' ? 'border-slate-200 opacity-60 bg-slate-50' : 'border-slate-200'
            }`}
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex-1 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={doc.label}
                    onChange={(e) => patchDoc(doc.id, { label: e.target.value })}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-900 focus:border-[#1E3A5F] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={doc.description}
                    onChange={(e) => patchDoc(doc.id, { description: e.target.value })}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-600 focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-slate-500">Max Size:</span>
                    <input
                      type="number"
                      min={1}
                      max={25}
                      value={doc.maxSizeMb}
                      onChange={(e) =>
                        patchDoc(doc.id, { maxSizeMb: Math.max(1, Number(e.target.value) || 2) })
                      }
                      className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-800"
                    />
                    <span className="text-[11px] text-slate-500">MB</span>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-semibold text-slate-500">Accepted:</span>
                    {FORMAT_OPTIONS.map((fmt) => {
                      const active = doc.acceptedFormats.includes(fmt);
                      return (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => {
                            const next = active
                              ? doc.acceptedFormats.filter((x) => x !== fmt)
                              : [...doc.acceptedFormats, fmt];
                            if (next.length > 0) patchDoc(doc.id, { acceptedFormats: next });
                          }}
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-bold transition ${
                            active
                              ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white'
                              : 'border-slate-200 bg-white text-slate-400'
                          }`}
                        >
                          {fmt}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
                  {(
                    [
                      ['mandatory', 'Mandatory', 'bg-rose-600 text-white'],
                      ['optional', 'Optional', 'bg-[#1E3A5F] text-white'],
                      ['hidden', 'Hidden', 'bg-slate-600 text-white'],
                    ] as Array<[DocumentRequirementStatus, string, string]>
                  ).map(([st, label, activeCls]) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => patchDoc(doc.id, { status: st })}
                      className={`rounded-lg px-2.5 py-1.5 font-semibold transition ${
                        doc.status === st ? activeCls : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(doc)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  title="Delete document item"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Remove "${deleteTarget?.label}"?`}
        description="This document upload slot will be removed from the checklist for this session."
        confirmLabel="Remove Document"
        onConfirm={() => {
          if (deleteTarget) {
            updateDocs(docs.filter((d) => d.id !== deleteTarget.id));
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
