import { useState } from 'react';
import { ArrowDown, ArrowUp, GraduationCap, Plus, Trash2 } from 'lucide-react';
import type { AdmissionFormSession, AdmissionGradeConfig } from '../../types';
import { ConfirmModal } from '../ui/ConfirmModal';

interface GradesManagerTabProps {
  session: AdmissionFormSession;
  onChange: (next: AdmissionFormSession) => void;
}

export function GradesManagerTab({ session, onChange }: GradesManagerTabProps) {
  const [newGradeName, setNewGradeName] = useState('');
  const [newFee, setNewFee] = useState(session.submission.defaultFeeAmount || 150);
  const [newSeatLimit, setNewSeatLimit] = useState('40');
  const [deleteTarget, setDeleteTarget] = useState<AdmissionGradeConfig | null>(null);

  const grades = session.grades;

  function updateGrades(nextGrades: AdmissionGradeConfig[]) {
    onChange({
      ...session,
      grades: nextGrades.map((g, idx) => ({ ...g, order: idx })),
    });
  }

  function handleAddGrade(e: React.FormEvent) {
    e.preventDefault();
    const clean = newGradeName.trim();
    if (!clean) return;
    if (grades.some((g) => g.name.toLowerCase() === clean.toLowerCase())) return;
    const item: AdmissionGradeConfig = {
      id: `grd-${Date.now()}`,
      name: clean,
      enabled: true,
      order: grades.length,
      seatLimit: newSeatLimit ? Math.max(1, Number(newSeatLimit)) : null,
      minDob: '',
      maxDob: '',
      fee: Math.max(0, Number(newFee) || 0),
    };
    updateGrades([...grades, item]);
    setNewGradeName('');
  }

  function moveGrade(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= grades.length) return;
    const copy = [...grades];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    updateGrades(copy);
  }

  function patchGrade(id: string, patch: Partial<AdmissionGradeConfig>) {
    updateGrades(grades.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  }

  return (
    <div className="space-y-5">
      {/* Add New Grade Strip */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#1E3A5F] flex items-center gap-2">
              <GraduationCap className="h-4 w-4 text-[#D4AF37]" />
              Classes / Grades Configuration ({grades.filter((g) => g.enabled).length} Enabled)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Enable, reorder, set seat limits, DOB age eligibility windows, and per-class application fees.
            </p>
          </div>
        </div>

        <form onSubmit={handleAddGrade} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            type="text"
            value={newGradeName}
            onChange={(e) => setNewGradeName(e.target.value)}
            placeholder="New grade name (e.g. Class 10, Class 11 Science)"
            className="sm:col-span-5 rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
          />
          <input
            type="number"
            min={0}
            value={newFee}
            onChange={(e) => setNewFee(Number(e.target.value))}
            placeholder="Fee (₹)"
            className="sm:col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
            title="Application Fee in INR"
          />
          <input
            type="number"
            min={1}
            value={newSeatLimit}
            onChange={(e) => setNewSeatLimit(e.target.value)}
            placeholder="Seat limit"
            className="sm:col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
            title="Optional Seat Limit"
          />
          <button
            type="submit"
            className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#142845]"
          >
            <Plus className="h-3.5 w-3.5 text-[#D4AF37]" /> Add Grade
          </button>
        </form>
      </section>

      {/* Grades Table */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-3 py-3 w-16">Order</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3">Grade / Class</th>
                <th className="px-3 py-3 w-28">Seat Limit</th>
                <th className="px-3 py-3">Min DOB (Oldest)</th>
                <th className="px-3 py-3">Max DOB (Youngest)</th>
                <th className="px-3 py-3 w-28">App Fee (₹)</th>
                <th className="px-3 py-3 text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {grades.map((grade, idx) => (
                <tr
                  key={grade.id}
                  className={`transition ${grade.enabled ? 'bg-white' : 'bg-slate-50/75 opacity-65'}`}
                >
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <div className="inline-flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveGrade(idx, -1)}
                        className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                        title="Move up"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === grades.length - 1}
                        onClick={() => moveGrade(idx, 1)}
                        className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                        title="Move down"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={grade.enabled}
                      onClick={() => patchGrade(grade.id, { enabled: !grade.enabled })}
                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition ${
                        grade.enabled ? 'bg-emerald-600' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition ${
                          grade.enabled ? 'translate-x-4.5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="text"
                      value={grade.name}
                      onChange={(e) => patchGrade(grade.id, { name: e.target.value })}
                      className="w-32 rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-900 focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="number"
                      min={1}
                      value={grade.seatLimit ?? ''}
                      placeholder="Unlimited"
                      onChange={(e) =>
                        patchGrade(grade.id, {
                          seatLimit: e.target.value ? Math.max(1, Number(e.target.value)) : null,
                        })
                      }
                      className="w-24 rounded-lg border border-slate-200 px-2.5 py-1.5 text-slate-800 focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="date"
                      value={grade.minDob}
                      onChange={(e) => patchGrade(grade.id, { minDob: e.target.value })}
                      className="rounded-lg border border-slate-200 px-2 py-1.5 text-slate-700 focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="date"
                      value={grade.maxDob}
                      onChange={(e) => patchGrade(grade.id, { maxDob: e.target.value })}
                      className="rounded-lg border border-slate-200 px-2 py-1.5 text-slate-700 focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="number"
                      min={0}
                      value={grade.fee}
                      onChange={(e) =>
                        patchGrade(grade.id, { fee: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="w-24 rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-[#1E3A5F] focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(grade)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      title={`Delete ${grade.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Remove "${deleteTarget?.name}"?`}
        description="This grade will be removed from the selectable classes on this academic session's admission form. Past submitted applications will remain unaffected."
        confirmLabel="Remove Grade"
        onConfirm={() => {
          if (deleteTarget) {
            updateGrades(grades.filter((g) => g.id !== deleteTarget.id));
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
