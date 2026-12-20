import { useMemo, useState } from 'react';
import {
  DndContext,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlignLeft,
  ArrowDown,
  ArrowUp,
  Calendar,
  Camera,
  CheckSquare,
  ChevronDown,
  CircleDot,
  Eye,
  EyeOff,
  GitBranch,
  GripVertical,
  Hash,
  Mail,
  Paperclip,
  Phone,
  Plus,
  Sliders,
  Trash2,
  Type,
} from 'lucide-react';
import type {
  AdmissionFieldType,
  AdmissionFormField,
  AdmissionFormSection,
  AdmissionFormSession,
  DocumentRequirementStatus,
  StudentPhotoConfig,
} from '../../types';
import { ConfirmModal } from '../ui/ConfirmModal';

const FIELD_TYPES: Array<{
  type: AdmissionFieldType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { type: 'text', label: 'Short Text', icon: Type },
  { type: 'textarea', label: 'Long Text', icon: AlignLeft },
  { type: 'number', label: 'Number', icon: Hash },
  { type: 'email', label: 'Email', icon: Mail },
  { type: 'phone', label: 'Phone', icon: Phone },
  { type: 'date', label: 'Date Picker', icon: Calendar },
  { type: 'select', label: 'Dropdown', icon: ChevronDown },
  { type: 'radio', label: 'Radio Buttons', icon: CircleDot },
  { type: 'checkbox', label: 'Checkboxes', icon: CheckSquare },
  { type: 'file', label: 'File Upload', icon: Paperclip },
];

const REGEX_PRESETS = [
  { label: '10-Digit Mobile (IN)', pattern: '^(\\+91[\\s\\-]?)?[6-9]\\d{9}$', msg: 'Enter a valid 10-digit mobile number.' },
  { label: '6-Digit PIN Code', pattern: '^\\d{6}$', msg: 'PIN code must be exactly 6 digits.' },
  { label: '12-Digit Aadhaar', pattern: '^\\d{4}\\s?\\d{4}\\s?\\d{4}$', msg: 'Enter a valid 12-digit Aadhaar number.' },
];

function createField(type: AdmissionFieldType): AdmissionFormField {
  const id = `fld-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const meta = FIELD_TYPES.find((f) => f.type === type);
  const label = `New ${meta?.label || 'Field'}`;
  const key = `custom_${type}_${Date.now().toString().slice(-4)}`;
  return {
    id,
    key,
    type,
    label,
    placeholder: type === 'date' || type === 'file' ? '' : `Enter ${label.toLowerCase()}`,
    helperText: '',
    required: false,
    visible: true,
    width: type === 'textarea' ? 'full' : 'half',
    options:
      type === 'select' || type === 'radio' || type === 'checkbox'
        ? ['Option 1', 'Option 2']
        : undefined,
    validation:
      type === 'file'
        ? { maxFileSizeMb: 5, acceptedFormats: ['PDF', 'JPG', 'PNG'] }
        : {},
  };
}

function SortableFieldCard({
  field,
  sectionId,
  selected,
  onSelect,
  onToggleVisible,
  onDelete,
}: {
  field: AdmissionFormField;
  sectionId: string;
  selected: boolean;
  onSelect: () => void;
  onToggleVisible: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: field.id,
    data: { type: 'field', sectionId },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const Icon = FIELD_TYPES.find((f) => f.type === field.type)?.icon || Type;

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={onSelect}
      className={`group flex items-center justify-between gap-3 rounded-xl border p-3 transition cursor-pointer ${
        isDragging ? 'opacity-45 z-40 shadow-lg' : ''
      } ${
        selected
          ? 'border-[#1E3A5F] bg-[#1E3A5F]/5 ring-2 ring-[#1E3A5F]/15'
          : 'border-slate-200 bg-white hover:border-slate-300'
      } ${!field.visible ? 'opacity-55' : ''}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          {...attributes}
          {...listeners}
          onClick={(e) => e.stopPropagation()}
          className="cursor-grab active:cursor-grabbing rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          title="Drag to reorder or move to another section"
        >
          <GripVertical className="h-4 w-4" />
        </button>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[#1E3A5F]">
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <p className="text-xs font-semibold text-slate-900 truncate">{field.label}</p>
            {field.required && (
              <span className="rounded bg-rose-50 px-1.5 py-0.2 text-[10px] font-bold text-rose-600">
                Required
              </span>
            )}
            <span className="rounded bg-slate-100 px-1.5 py-0.2 text-[10px] font-medium text-slate-500">
              {field.width === 'full' ? 'Full Width' : 'Half Width'}
            </span>
            {field.condition?.enabled && (
              <span className="inline-flex items-center gap-0.5 rounded bg-indigo-50 px-1.5 py-0.2 text-[10px] font-semibold text-indigo-700">
                <GitBranch className="h-2.5 w-2.5" /> Conditional
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-500 font-mono truncate">
            {field.key} · {field.type}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={onToggleVisible}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          title={field.visible ? 'Hide field' : 'Show field'}
        >
          {field.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 text-amber-600" />}
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
          title="Delete field"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

interface PhotoSlotControl {
  id: string;
  title: string;
  subtitle: string;
  config: StudentPhotoConfig;
  onUpdate: (patch: Partial<StudentPhotoConfig>) => void;
}

function DroppableSectionContainer({
  section,
  idx,
  total,
  photoSlots,
  selectedFieldId,
  onSelectField,
  onRenameSection,
  onMoveSection,
  onAddField,
  onToggleFieldVisible,
  onDeleteField,
  onDeleteSection,
}: {
  section: AdmissionFormSection;
  idx: number;
  total: number;
  photoSlots?: PhotoSlotControl[];
  selectedFieldId: string | null;
  onSelectField: (fieldId: string) => void;
  onRenameSection: (patch: Partial<AdmissionFormSection>) => void;
  onMoveSection: (dir: -1 | 1) => void;
  onAddField: (type: AdmissionFieldType) => void;
  onToggleFieldVisible: (fieldId: string) => void;
  onDeleteField: (field: AdmissionFormField) => void;
  onDeleteSection: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `section-${section.id}`,
    data: { type: 'section', sectionId: section.id },
  });
  const [showAddMenu, setShowAddMenu] = useState(false);

  return (
    <section
      ref={setNodeRef}
      className={`rounded-2xl border bg-white shadow-xs transition ${
        isOver ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-slate-200'
      }`}
    >
      {/* Section Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 bg-slate-50/75 px-4 py-3 rounded-t-2xl">
        <div className="flex-1 min-w-[220px] space-y-1">
          <div className="flex items-center gap-2">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#1E3A5F] text-[10px] font-bold text-[#D4AF37]">
              {idx + 1}
            </span>
            <input
              type="text"
              value={section.title}
              onChange={(e) => onRenameSection({ title: e.target.value })}
              className="bg-transparent text-sm font-bold text-[#1E3A5F] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E3A5F] rounded px-1.5 py-0.5 w-full max-w-xs"
              aria-label="Section title"
            />
          </div>
          <input
            type="text"
            value={section.description}
            onChange={(e) => onRenameSection({ description: e.target.value })}
            placeholder="Section subtitle / helper description…"
            className="bg-transparent text-[11px] text-slate-500 focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-300 rounded px-1.5 py-0.5 w-full"
          />
        </div>

        <div className="flex items-center gap-1 shrink-0 relative">
          <button
            type="button"
            onClick={() => setShowAddMenu((s) => !s)}
            className="inline-flex items-center gap-1 rounded-lg bg-[#1E3A5F] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#142845]"
          >
            <Plus className="h-3.5 w-3.5 text-[#D4AF37]" /> Add Field
          </button>
          <button
            type="button"
            disabled={idx === 0}
            onClick={() => onMoveSection(-1)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-white disabled:opacity-30"
            title="Move section up"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={idx === total - 1}
            onClick={() => onMoveSection(1)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-white disabled:opacity-30"
            title="Move section down"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onDeleteSection}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
            title="Delete section"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>

          {showAddMenu && (
            <div className="absolute right-0 top-9 z-30 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl grid grid-cols-1 gap-0.5">
              {FIELD_TYPES.map((ft) => {
                const Icon = ft.icon;
                return (
                  <button
                    key={ft.type}
                    type="button"
                    onClick={() => {
                      onAddField(ft.type);
                      setShowAddMenu(false);
                    }}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-[#1E3A5F]/8 hover:text-[#1E3A5F] text-left"
                  >
                    <Icon className="h-3.5 w-3.5 text-[#1E3A5F]" />
                    {ft.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Dedicated Passport Photo Config Panels (Student Details & Parent / Guardian Info) */}
      {photoSlots && photoSlots.length > 0 && (
        <div className="mx-3.5 mt-3.5 space-y-2.5">
          {photoSlots.map((slot) => (
            <div
              key={slot.id}
              className="rounded-xl border border-[#D4AF37]/45 bg-[#FDF8E7]/70 p-3.5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#1E3A5F] text-[#D4AF37]">
                    <Camera className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-[#1E3A5F]">{slot.title}</p>
                    <p className="text-[10.5px] text-slate-600">{slot.subtitle}</p>
                  </div>
                </div>
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px]">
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
                      onClick={() => slot.onUpdate({ status: st })}
                      className={`rounded-md px-2.5 py-1 font-semibold transition ${
                        slot.config.status === st
                          ? activeCls
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {slot.config.status !== 'hidden' && (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1 text-xs">
                  <div className="sm:col-span-4">
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                      Upload Label
                    </label>
                    <input
                      type="text"
                      value={slot.config.label}
                      onChange={(e) => slot.onUpdate({ label: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                      Helper Instructions
                    </label>
                    <input
                      type="text"
                      value={slot.config.helperText}
                      onChange={(e) => slot.onUpdate({ helperText: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                      Max Size (MB)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={slot.config.maxSizeMb}
                      onChange={(e) =>
                        slot.onUpdate({ maxSizeMb: Math.max(1, Number(e.target.value) || 2) })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-12">
                    <label className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={slot.config.enableCropZoom}
                        onChange={(e) => slot.onUpdate({ enableCropZoom: e.target.checked })}
                        className="h-3.5 w-3.5 rounded accent-[#1E3A5F]"
                      />
                      Enable built-in Passport Crop &amp; Zoom modal on photo upload
                    </label>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Sortable Fields List */}
      <div className="p-3.5 space-y-2 min-h-[72px]">
        <SortableContext
          items={section.fields.map((f) => f.id)}
          strategy={verticalListSortingStrategy}
        >
          {section.fields.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400">
              Drag a field here or click <strong>Add Field</strong> above.
            </div>
          ) : (
            section.fields.map((field) => (
              <SortableFieldCard
                key={field.id}
                field={field}
                sectionId={section.id}
                selected={selectedFieldId === field.id}
                onSelect={() => onSelectField(field.id)}
                onToggleVisible={() => onToggleFieldVisible(field.id)}
                onDelete={() => onDeleteField(field)}
              />
            ))
          )}
        </SortableContext>
      </div>
    </section>
  );
}

interface FormFieldBuilderTabProps {
  session: AdmissionFormSession;
  onChange: (next: AdmissionFormSession) => void;
}

export function FormFieldBuilderTab({ session, onChange }: FormFieldBuilderTabProps) {
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(
    session.sections[0]?.fields[0]?.id || null
  );
  const [newSectionTitle, setNewSectionTitle] = useState('');
  const [newOptionText, setNewOptionText] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState<
    | { kind: 'section'; section: AdmissionFormSection }
    | { kind: 'field'; sectionId: string; field: AdmissionFormField }
    | null
  >(null);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const sections = session.sections;

  const updateSections = (nextSections: AdmissionFormSection[]) => {
    onChange({ ...session, sections: nextSections });
  };

  const selectedRef = useMemo(() => {
    for (const sec of sections) {
      const f = sec.fields.find((item) => item.id === selectedFieldId);
      if (f) return { section: sec, field: f };
    }
    return null;
  }, [sections, selectedFieldId]);

  const allFieldKeys = useMemo(() => {
    const list: Array<{ key: string; label: string }> = [
      { key: 'class_applying', label: 'Grade / Class Applying For' },
    ];
    sections.forEach((sec) => {
      sec.fields.forEach((f) => {
        if (f.id !== selectedFieldId) {
          list.push({ key: f.key, label: `${f.label} (${f.key})` });
        }
      });
    });
    return list;
  }, [sections, selectedFieldId]);

  function findSectionIdForItem(itemId: string): string | null {
    if (itemId.startsWith('section-')) {
      return itemId.replace(/^section-/, '');
    }
    for (const sec of sections) {
      if (sec.fields.some((f) => f.id === itemId)) return sec.id;
    }
    return null;
  }

  function handleDragOver(event: DragOverEvent) {
    const { active, over } = event;
    if (!over) return;
    const activeId = String(active.id);
    const overId = String(over.id);

    const sourceSecId = findSectionIdForItem(activeId);
    const destSecId = findSectionIdForItem(overId);
    if (!sourceSecId || !destSecId || sourceSecId === destSecId) return;

    const sourceSec = sections.find((s) => s.id === sourceSecId);
    const destSec = sections.find((s) => s.id === destSecId);
    if (!sourceSec || !destSec) return;

    const movingField = sourceSec.fields.find((f) => f.id === activeId);
    if (!movingField) return;

    const overFieldIdx = destSec.fields.findIndex((f) => f.id === overId);
    const nextSections = sections.map((sec) => {
      if (sec.id === sourceSecId) {
        return { ...sec, fields: sec.fields.filter((f) => f.id !== activeId) };
      }
      if (sec.id === destSecId) {
        const copy = [...sec.fields];
        const insertAt = overFieldIdx === -1 ? copy.length : overFieldIdx;
        copy.splice(insertAt, 0, movingField);
        return { ...sec, fields: copy };
      }
      return sec;
    });
    updateSections(nextSections);
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const activeId = String(active.id);
    const overId = String(over.id);

    const sourceSecId = findSectionIdForItem(activeId);
    const destSecId = findSectionIdForItem(overId);
    if (!sourceSecId || sourceSecId !== destSecId) return;

    updateSections(
      sections.map((sec) => {
        if (sec.id !== sourceSecId) return sec;
        const oldIdx = sec.fields.findIndex((f) => f.id === activeId);
        const newIdx = sec.fields.findIndex((f) => f.id === overId);
        if (oldIdx === -1 || newIdx === -1) return sec;
        return { ...sec, fields: arrayMove(sec.fields, oldIdx, newIdx) };
      })
    );
  }

  function handleAddSection(e: React.FormEvent) {
    e.preventDefault();
    const title = newSectionTitle.trim() || `Section ${sections.length + 1}`;
    const created: AdmissionFormSection = {
      id: `sec-${Date.now()}`,
      title,
      description: 'Additional admission details.',
      fields: [],
    };
    updateSections([...sections, created]);
    setNewSectionTitle('');
  }

  function patchSelectedField(patch: Partial<AdmissionFormField>) {
    if (!selectedRef) return;
    updateSections(
      sections.map((sec) =>
        sec.id === selectedRef.section.id
          ? {
              ...sec,
              fields: sec.fields.map((f) =>
                f.id === selectedRef.field.id ? { ...f, ...patch } : f
              ),
            }
          : sec
      )
    );
  }

  function moveFieldToSection(targetSectionId: string) {
    if (!selectedRef || selectedRef.section.id === targetSectionId) return;
    const fieldToMove = selectedRef.field;
    updateSections(
      sections.map((sec) => {
        if (sec.id === selectedRef.section.id) {
          return { ...sec, fields: sec.fields.filter((f) => f.id !== fieldToMove.id) };
        }
        if (sec.id === targetSectionId) {
          return { ...sec, fields: [...sec.fields, fieldToMove] };
        }
        return sec;
      })
    );
  }

  function confirmDelete() {
    if (!deleteConfirm) return;
    if (deleteConfirm.kind === 'section') {
      updateSections(sections.filter((s) => s.id !== deleteConfirm.section.id));
    } else {
      updateSections(
        sections.map((s) =>
          s.id === deleteConfirm.sectionId
            ? { ...s, fields: s.fields.filter((f) => f.id !== deleteConfirm.field.id) }
            : s
        )
      );
      if (selectedFieldId === deleteConfirm.field.id) setSelectedFieldId(null);
    }
    setDeleteConfirm(null);
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* LEFT: Multi-Section Drag-and-Drop Canvas (7 cols) */}
      <div className="xl:col-span-7 space-y-4">
        <form
          onSubmit={handleAddSection}
          className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs"
        >
          <input
            type="text"
            value={newSectionTitle}
            onChange={(e) => setNewSectionTitle(e.target.value)}
            placeholder="New section name (e.g. Hostel / Scholarship / Sibling Info)…"
            className="flex-1 min-w-[200px] rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#142845]"
          >
            <Plus className="h-3.5 w-3.5 text-[#D4AF37]" /> Add Section
          </button>
        </form>

        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
        >
          <div className="space-y-4">
            {sections.map((sec, idx) => {
              const isStudentSec = sec.id === 'sec-student' || idx === 0;
              const isParentSec =
                sec.id === 'sec-parent' || /parent|guardian/i.test(sec.title || '');
              const slots: PhotoSlotControl[] = [];

              if (isStudentSec) {
                const cur = session.studentPhoto || {
                  status: 'mandatory' as const,
                  maxSizeMb: 2,
                  label: 'Upload Passport-Size Photo',
                  helperText: 'JPG/PNG/WEBP, Max 2MB',
                  enableCropZoom: true,
                };
                slots.push({
                  id: 'student-photo',
                  title: 'Student Passport-Size Photo Box (3.5 × 4.5)',
                  subtitle: 'Displayed at the top-right of Student Details with instant preview',
                  config: cur,
                  onUpdate: (patch) =>
                    onChange({ ...session, studentPhoto: { ...cur, ...patch } }),
                });
              }

              if (isParentSec) {
                const curFather = session.parentPhoto || {
                  status: 'optional' as const,
                  maxSizeMb: 2,
                  label: "Father's / Guardian's Photo",
                  helperText: 'JPG/PNG/WEBP, Max 2MB · Passport-size portrait',
                  enableCropZoom: true,
                };
                const curMother = session.motherPhoto || {
                  status: 'optional' as const,
                  maxSizeMb: 2,
                  label: "Mother's Photo",
                  helperText: 'JPG/PNG/WEBP, Max 2MB · Passport-size portrait',
                  enableCropZoom: true,
                };
                slots.push(
                  {
                    id: 'father-photo',
                    title: "Father's / Guardian's Passport-Size Photo (3.5 × 4.5)",
                    subtitle: 'Displayed in Parent / Guardian Info with instant preview & crop',
                    config: curFather,
                    onUpdate: (patch) =>
                      onChange({ ...session, parentPhoto: { ...curFather, ...patch } }),
                  },
                  {
                    id: 'mother-photo',
                    title: "Mother's Passport-Size Photo (3.5 × 4.5)",
                    subtitle: 'Optional second parent photo box in Parent / Guardian Info',
                    config: curMother,
                    onUpdate: (patch) =>
                      onChange({ ...session, motherPhoto: { ...curMother, ...patch } }),
                  }
                );
              }

              return (
                <DroppableSectionContainer
                  key={sec.id}
                  section={sec}
                  idx={idx}
                  total={sections.length}
                  photoSlots={slots.length > 0 ? slots : undefined}
                  selectedFieldId={selectedFieldId}
                onSelectField={setSelectedFieldId}
                onRenameSection={(patch) =>
                  updateSections(sections.map((s) => (s.id === sec.id ? { ...s, ...patch } : s)))
                }
                onMoveSection={(dir) => {
                  const target = idx + dir;
                  if (target < 0 || target >= sections.length) return;
                  updateSections(arrayMove(sections, idx, target));
                }}
                onAddField={(type) => {
                  const created = createField(type);
                  updateSections(
                    sections.map((s) =>
                      s.id === sec.id ? { ...s, fields: [...s.fields, created] } : s
                    )
                  );
                  setSelectedFieldId(created.id);
                }}
                onToggleFieldVisible={(fieldId) =>
                  updateSections(
                    sections.map((s) =>
                      s.id === sec.id
                        ? {
                            ...s,
                            fields: s.fields.map((f) =>
                              f.id === fieldId ? { ...f, visible: !f.visible } : f
                            ),
                          }
                        : s
                    )
                  )
                }
                onDeleteField={(field) =>
                  setDeleteConfirm({ kind: 'field', sectionId: sec.id, field })
                }
                onDeleteSection={() => setDeleteConfirm({ kind: 'section', section: sec })}
              />
              );
            })}
          </div>
        </DndContext>
      </div>

      {/* RIGHT: Field Configuration Inspector (5 cols, sticky) */}
      <aside className="xl:col-span-5 xl:sticky xl:top-4 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="bg-[#1E3A5F] px-5 py-3.5 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-[#D4AF37]" />
            <h3 className="text-sm font-semibold">Field Properties &amp; Rules</h3>
          </div>
          {selectedRef && (
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase">
              {selectedRef.field.type}
            </span>
          )}
        </div>

        {!selectedRef ? (
          <div className="p-10 text-center text-xs text-slate-500">
            Select any field on the left to configure its label, layout width, options, validation rules, and conditional display logic.
          </div>
        ) : (
          <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
            {/* Label & Key */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Field Label *</label>
                <input
                  type="text"
                  value={selectedRef.field.label}
                  onChange={(e) => patchSelectedField({ label: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Field Key</label>
                <input
                  type="text"
                  value={selectedRef.field.key}
                  onChange={(e) =>
                    patchSelectedField({
                      key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>
            </div>

            {/* Type & Section Move */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Input Type</label>
                <select
                  value={selectedRef.field.type}
                  onChange={(e) => {
                    const nextType = e.target.value as AdmissionFieldType;
                    patchSelectedField({
                      type: nextType,
                      options:
                        nextType === 'select' || nextType === 'radio' || nextType === 'checkbox'
                          ? selectedRef.field.options?.length
                            ? selectedRef.field.options
                            : ['Option 1', 'Option 2']
                          : undefined,
                    });
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                >
                  {FIELD_TYPES.map((ft) => (
                    <option key={ft.type} value={ft.type}>
                      {ft.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Assigned Section</label>
                <select
                  value={selectedRef.section.id}
                  onChange={(e) => moveFieldToSection(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                >
                  {sections.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Placeholder & Helper Text */}
            <div className="grid grid-cols-1 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Placeholder Text</label>
                <input
                  type="text"
                  value={selectedRef.field.placeholder}
                  onChange={(e) => patchSelectedField({ placeholder: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Helper Text / Tooltip</label>
                <input
                  type="text"
                  value={selectedRef.field.helperText}
                  onChange={(e) => patchSelectedField({ helperText: e.target.value })}
                  placeholder="Optional guidance displayed beneath the input"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>
            </div>

            {/* Required, Visibility & Column Width */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedRef.field.required}
                    onChange={(e) => patchSelectedField({ required: e.target.checked })}
                    className="h-4 w-4 rounded accent-[#1E3A5F]"
                  />
                  Required Field
                </label>
                <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedRef.field.visible}
                    onChange={(e) => patchSelectedField({ visible: e.target.checked })}
                    className="h-4 w-4 rounded accent-emerald-600"
                  />
                  Visible on Form
                </label>
              </div>

              <div>
                <p className="text-[11px] font-semibold text-slate-500 mb-1.5">Column Layout Width</p>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ['half', 'Half Width (2-Column)'],
                      ['full', 'Full Width (1-Column)'],
                    ] as const
                  ).map(([w, label]) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => patchSelectedField({ width: w })}
                      className={`rounded-lg border py-1.5 text-[11px] font-semibold transition ${
                        selectedRef.field.width === w
                          ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Custom Options List (for Dropdown / Radio / Checkbox) */}
            {(selectedRef.field.type === 'select' ||
              selectedRef.field.type === 'radio' ||
              selectedRef.field.type === 'checkbox') && (
              <div className="rounded-xl border border-slate-200 p-3 space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Options List
                </p>
                <div className="space-y-1.5">
                  {(selectedRef.field.options || []).map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) => {
                          const next = [...(selectedRef.field.options || [])];
                          next[idx] = e.target.value;
                          patchSelectedField({ options: next });
                        }}
                        className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          patchSelectedField({
                            options: (selectedRef.field.options || []).filter((_, i) => i !== idx),
                          })
                        }
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newOptionText}
                    onChange={(e) => setNewOptionText(e.target.value)}
                    placeholder="Add new option…"
                    className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newOptionText.trim()) return;
                      patchSelectedField({
                        options: [...(selectedRef.field.options || []), newOptionText.trim()],
                      });
                      setNewOptionText('');
                    }}
                    className="rounded-lg bg-[#1E3A5F] px-3 py-1.5 text-[11px] font-semibold text-white"
                  >
                    Add
                  </button>
                </div>
              </div>
            )}

            {/* Validation Rules */}
            <div className="rounded-xl border border-slate-200 p-3 space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Validation Rules
              </p>

              {selectedRef.field.type === 'file' ? (
                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">Max File Size (MB)</label>
                    <input
                      type="number"
                      min={1}
                      max={25}
                      value={selectedRef.field.validation.maxFileSizeMb || 5}
                      onChange={(e) =>
                        patchSelectedField({
                          validation: {
                            ...selectedRef.field.validation,
                            maxFileSizeMb: Number(e.target.value) || 5,
                          },
                        })
                      }
                      className="w-28 rounded-lg border border-slate-200 px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">Allowed Formats</label>
                    <div className="flex flex-wrap gap-1.5">
                      {['PDF', 'JPG', 'PNG', 'WEBP'].map((fmt) => {
                        const cur = selectedRef.field.validation.acceptedFormats || ['PDF', 'JPG', 'PNG'];
                        const active = cur.includes(fmt);
                        return (
                          <button
                            key={fmt}
                            type="button"
                            onClick={() => {
                              const next = active ? cur.filter((x) => x !== fmt) : [...cur, fmt];
                              patchSelectedField({
                                validation: { ...selectedRef.field.validation, acceptedFormats: next },
                              });
                            }}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                              active
                                ? 'border-[#1E3A5F] bg-[#1E3A5F] text-white'
                                : 'border-slate-200 text-slate-500'
                            }`}
                          >
                            {fmt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">Min Length</label>
                      <input
                        type="number"
                        min={0}
                        value={selectedRef.field.validation.minLength ?? ''}
                        onChange={(e) =>
                          patchSelectedField({
                            validation: {
                              ...selectedRef.field.validation,
                              minLength: e.target.value ? Number(e.target.value) : undefined,
                            },
                          })
                        }
                        placeholder="None"
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">Max Length</label>
                      <input
                        type="number"
                        min={1}
                        value={selectedRef.field.validation.maxLength ?? ''}
                        onChange={(e) =>
                          patchSelectedField({
                            validation: {
                              ...selectedRef.field.validation,
                              maxLength: e.target.value ? Number(e.target.value) : undefined,
                            },
                          })
                        }
                        placeholder="None"
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">
                      Regex Pattern (Phone / PIN / Aadhaar)
                    </label>
                    <input
                      type="text"
                      value={selectedRef.field.validation.pattern || ''}
                      onChange={(e) =>
                        patchSelectedField({
                          validation: { ...selectedRef.field.validation, pattern: e.target.value },
                        })
                      }
                      placeholder="e.g. ^\\d{6}$"
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-[11px]"
                    />
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {REGEX_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() =>
                            patchSelectedField({
                              validation: {
                                ...selectedRef.field.validation,
                                pattern: preset.pattern,
                                patternMessage: preset.msg,
                              },
                            })
                          }
                          className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-[#1E3A5F] hover:text-white transition"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {selectedRef.field.validation.pattern && (
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">
                        Validation Error Message
                      </label>
                      <input
                        type="text"
                        value={selectedRef.field.validation.patternMessage || ''}
                        onChange={(e) =>
                          patchSelectedField({
                            validation: {
                              ...selectedRef.field.validation,
                              patternMessage: e.target.value,
                            },
                          })
                        }
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                      />
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Conditional Display Logic */}
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-900">
                  <GitBranch className="h-3.5 w-3.5" /> Conditional Logic
                </p>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(selectedRef.field.condition?.enabled)}
                    onChange={(e) =>
                      patchSelectedField({
                        condition: {
                          enabled: e.target.checked,
                          dependsOnFieldKey:
                            selectedRef.field.condition?.dependsOnFieldKey || 'class_applying',
                          operator: selectedRef.field.condition?.operator || 'not_equals',
                          value: selectedRef.field.condition?.value || 'Nursery',
                        },
                      })
                    }
                    className="h-3.5 w-3.5 rounded accent-indigo-600"
                  />
                  Enable Rule
                </label>
              </div>

              {selectedRef.field.condition?.enabled && (
                <div className="space-y-2 pt-1">
                  <p className="text-[11px] text-indigo-800">Show this field ONLY when:</p>
                  <select
                    value={selectedRef.field.condition.dependsOnFieldKey}
                    onChange={(e) =>
                      patchSelectedField({
                        condition: {
                          ...selectedRef.field.condition!,
                          dependsOnFieldKey: e.target.value,
                        },
                      })
                    }
                    className="w-full rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs"
                  >
                    {allFieldKeys.map((fk) => (
                      <option key={fk.key} value={fk.key}>
                        {fk.label}
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={selectedRef.field.condition.operator}
                      onChange={(e) =>
                        patchSelectedField({
                          condition: {
                            ...selectedRef.field.condition!,
                            operator: e.target.value as 'equals' | 'not_equals' | 'contains' | 'not_empty',
                          },
                        })
                      }
                      className="rounded-lg border border-indigo-200 bg-white px-2 py-1.5 text-xs"
                    >
                      <option value="equals">Equals (=)</option>
                      <option value="not_equals">Not Equals (≠)</option>
                      <option value="contains">Contains</option>
                      <option value="not_empty">Is Not Empty</option>
                    </select>
                    {selectedRef.field.condition.operator !== 'not_empty' && (
                      <input
                        type="text"
                        value={selectedRef.field.condition.value}
                        onChange={(e) =>
                          patchSelectedField({
                            condition: {
                              ...selectedRef.field.condition!,
                              value: e.target.value,
                            },
                          })
                        }
                        placeholder="e.g. Nursery or Yes"
                        className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs"
                      />
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </aside>

      <ConfirmModal
        open={Boolean(deleteConfirm)}
        title={
          deleteConfirm?.kind === 'section'
            ? `Delete Section "${deleteConfirm.section.title}"?`
            : `Delete Field "${deleteConfirm?.field.label}"?`
        }
        description={
          deleteConfirm?.kind === 'section'
            ? `This removes the section and its ${deleteConfirm.section.fields.length} field(s) from this draft. Already submitted applications remain safely preserved in version history.`
            : 'This field will be removed from this form draft. Previously submitted records will remain intact.'
        }
        confirmLabel="Confirm Delete"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteConfirm(null)}
      />
    </div>
  );
}
