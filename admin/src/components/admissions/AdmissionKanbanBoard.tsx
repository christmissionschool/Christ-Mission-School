import { useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  BellRing,
  Calendar,
  CheckCircle2,
  GripVertical,
  MessageCircle,
  Phone,
} from 'lucide-react';
import type { Admission, AdmissionStatus } from '../../types';
import { PaymentBadge } from '../ui/StatusBadge';
import { isCallbackOverdue } from './SmartDeskPanel';
import { normalizeWhatsAppDigits } from '../../lib/sanitize';

interface KanbanColumnDef {
  id: AdmissionStatus;
  title: string;
  accent: string;
  headerBg: string;
  requiresApprove?: boolean;
  matches: (status: AdmissionStatus) => boolean;
}

const KANBAN_COLUMNS: KanbanColumnDef[] = [
  {
    id: 'New Enquiry',
    title: 'New Enquiry',
    accent: 'border-t-blue-500',
    headerBg: 'bg-blue-50/70 text-blue-900',
    matches: (s) => s === 'New Enquiry' || s === 'Pending',
  },
  {
    id: 'Contacted',
    title: 'Contacted',
    accent: 'border-t-purple-500',
    headerBg: 'bg-purple-50/70 text-purple-900',
    matches: (s) => s === 'Contacted',
  },
  {
    id: 'Under Review',
    title: 'Under Review',
    accent: 'border-t-sky-500',
    headerBg: 'bg-sky-50/70 text-sky-900',
    matches: (s) => s === 'Under Review',
  },
  {
    id: 'Documents Required',
    title: 'Documents Required',
    accent: 'border-t-orange-500',
    headerBg: 'bg-orange-50/70 text-orange-900',
    matches: (s) => s === 'Documents Required',
  },
  {
    id: 'Interview Scheduled',
    title: 'Interview Scheduled',
    accent: 'border-t-indigo-500',
    headerBg: 'bg-indigo-50/70 text-indigo-900',
    matches: (s) => s === 'Interview Scheduled',
  },
  {
    id: 'Waitlisted',
    title: 'Waitlisted',
    accent: 'border-t-slate-500',
    headerBg: 'bg-slate-100 text-slate-800',
    matches: (s) => s === 'Waitlisted',
  },
  {
    id: 'Confirmed / Enrolled',
    title: 'Confirmed / Enrolled',
    accent: 'border-t-emerald-500',
    headerBg: 'bg-emerald-50/70 text-emerald-900',
    requiresApprove: true,
    matches: (s) => s === 'Confirmed / Enrolled' || s === 'Approved',
  },
  {
    id: 'Rejected',
    title: 'Rejected',
    accent: 'border-t-rose-500',
    headerBg: 'bg-rose-50/70 text-rose-900',
    requiresApprove: true,
    matches: (s) => s === 'Rejected',
  },
];

function getInitials(name: string): string {
  const parts = (name || 'S').trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || parts[0]?.[1] || '')).toUpperCase();
}

function getStudentPhoto(adm: Admission): string {
  if (adm.student.photoUrl) return adm.student.photoUrl;
  const doc = (adm.documents || []).find((d) => /photo/i.test(d.label || '') && Boolean(d.url));
  return doc?.url || '';
}

function formatFollowUpLabel(raw?: string): string {
  if (!raw) return '';
  if (raw.includes('T')) {
    const [d, t] = raw.split('T');
    return `${d} ${t.slice(0, 5)}`;
  }
  return raw;
}

interface KanbanCardContentProps {
  adm: Admission;
  isDragging?: boolean;
  canApprove?: boolean;
  onSelect: (id: string) => void;
  onQuickConfirm: (adm: Admission) => void;
}

function KanbanCardContent({
  adm,
  isDragging = false,
  canApprove = true,
  onSelect,
  onQuickConfirm,
}: KanbanCardContentProps) {
  const photo = getStudentPhoto(adm);
  const isConfirmed = adm.status === 'Confirmed / Enrolled' || adm.status === 'Approved';
  const overdue = isCallbackOverdue(adm);
  const cleanPhone = (adm.parent.phone || '').replace(/[^\d+]/g, '');
  const waDigits = normalizeWhatsAppDigits(adm.parent.phone);
  const waMsg = encodeURIComponent(
    `Hello ${adm.parent.fatherName || 'Parent'}, Christ Mission School Admissions Office regarding ${adm.student.fullName} (${adm.id}, ${adm.student.classApplying}).`
  );

  return (
    <div
      onClick={() => onSelect(adm.id)}
      className={`group rounded-xl border bg-white p-3 text-left transition cursor-pointer select-none ${
        isDragging
          ? 'border-[#1E3A5F] shadow-xl ring-2 ring-[#1E3A5F]/20 rotate-[1deg]'
          : 'border-slate-200 hover:border-[#1E3A5F]/45 hover:shadow-sm'
      }`}
    >
      {/* Top row: Avatar, Name, Drag Grip */}
      <div className="flex items-start gap-2.5">
        {photo ? (
          <img
            src={photo}
            alt={adm.student.fullName}
            className="h-9 w-9 rounded-full object-cover border border-slate-200 shrink-0"
          />
        ) : (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1E3A5F] text-[11px] font-bold text-[#F6DF8F] border border-[#D4AF37]/40">
            {getInitials(adm.student.fullName)}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-slate-900 truncate leading-tight">
            {adm.student.fullName}
          </p>
          <p className="font-mono text-[10px] font-semibold text-[#1E3A5F] mt-0.5">{adm.id}</p>
        </div>
        <GripVertical className="h-3.5 w-3.5 text-slate-300 group-hover:text-slate-500 shrink-0 mt-0.5" />
      </div>

      {/* Grade + Payment + Source Pills */}
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <span className="rounded-md bg-[#1E3A5F]/10 px-2 py-0.5 text-[10.5px] font-bold text-[#1E3A5F]">
          {adm.student.classApplying}
        </span>
        <PaymentBadge payment={adm.payment} compact />
      </div>

      {/* Parent + Source */}
      <div className="mt-2 text-[11px] text-slate-600 space-y-0.5">
        <p className="truncate font-medium text-slate-700">
          {adm.parent.fatherName || adm.parent.motherName || 'Parent / Guardian'}
        </p>
        <p className="text-[10px] text-slate-500 flex items-center justify-between gap-1">
          <span className="truncate">{adm.parent.phone || '—'}</span>
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9.5px] font-medium text-slate-500 shrink-0">
            {adm.enquiryType === 'Walk-in Enquiry'
              ? 'Walk-in'
              : adm.enquiryType === 'Phone / WhatsApp Enquiry'
                ? 'Phone'
                : 'Online'}
          </span>
        </p>
      </div>

      {/* Interview or Follow-Up Reminder Tag */}
      {(adm.followUpAt || adm.interview?.date) && (
        <div className="mt-2 flex flex-wrap gap-1">
          {adm.followUpAt && (
            <span
              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold border ${
                overdue
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              <BellRing className="h-2.5 w-2.5" />
              {overdue ? 'Overdue ' : ''}
              {formatFollowUpLabel(adm.followUpAt)}
            </span>
          )}
          {adm.interview?.date && (
            <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-800">
              <Calendar className="h-2.5 w-2.5" />
              {adm.interview.date}
            </span>
          )}
        </div>
      )}

      {/* Footer Quick Actions */}
      <div
        className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between gap-1.5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-1">
          {cleanPhone && (
            <a
              href={`tel:${cleanPhone}`}
              title={`Call ${adm.parent.phone}`}
              className="rounded-lg border border-slate-200 p-1 text-slate-500 hover:border-[#1E3A5F] hover:text-[#1E3A5F] transition"
            >
              <Phone className="h-3 w-3" />
            </a>
          )}
          {waDigits && (
            <a
              href={`https://wa.me/${waDigits}?text=${waMsg}`}
              target="_blank"
              rel="noopener noreferrer"
              title="Message parent on WhatsApp"
              className="rounded-lg border border-emerald-200 bg-emerald-50 p-1 text-emerald-700 hover:bg-emerald-600 hover:text-white transition"
            >
              <MessageCircle className="h-3 w-3" />
            </a>
          )}
        </div>

        {canApprove && !isConfirmed && adm.status !== 'Rejected' && (
          <button
            type="button"
            onClick={() => onQuickConfirm(adm)}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-emerald-700 transition"
            title="Confirm admission immediately"
          >
            <CheckCircle2 className="h-3 w-3" /> Confirm
          </button>
        )}
      </div>
    </div>
  );
}

function DraggableKanbanCard({
  adm,
  canEdit,
  canApprove,
  onSelect,
  onQuickConfirm,
}: {
  adm: Admission;
  canEdit: boolean;
  canApprove: boolean;
  onSelect: (id: string) => void;
  onQuickConfirm: (adm: Admission) => void;
}) {
  const isDecisionLocked =
    !canApprove && ['Confirmed / Enrolled', 'Approved', 'Rejected'].includes(adm.status);
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: adm.id,
    disabled: !canEdit || isDecisionLocked,
  });

  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      className={isDragging ? 'opacity-35' : ''}
    >
      <KanbanCardContent
        adm={adm}
        canApprove={canApprove}
        onSelect={onSelect}
        onQuickConfirm={onQuickConfirm}
      />
    </div>
  );
}

function DroppableKanbanColumn({
  column,
  items,
  canEdit,
  canApprove,
  onSelect,
  onQuickConfirm,
}: {
  column: KanbanColumnDef;
  items: Admission[];
  canEdit: boolean;
  canApprove: boolean;
  onSelect: (id: string) => void;
  onQuickConfirm: (adm: Admission) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: column.id,
    disabled: !canEdit || (Boolean(column.requiresApprove) && !canApprove),
  });

  return (
    <div
      ref={setNodeRef}
      className={`flex flex-col rounded-2xl border border-t-4 ${column.accent} bg-slate-50/80 min-w-[272px] w-[272px] shrink-0 transition ${
        isOver
          ? 'border-[#1E3A5F] bg-[#1E3A5F]/5 ring-2 ring-[#1E3A5F]/20'
          : 'border-slate-200'
      }`}
    >
      <div
        className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-t-xl border-b border-slate-200/70 ${column.headerBg}`}
      >
        <h3 className="text-xs font-bold tracking-tight truncate">{column.title}</h3>
        <span className="rounded-full bg-white/90 border border-slate-200/80 px-2 py-0.5 text-[11px] font-bold text-slate-700">
          {items.length}
        </span>
      </div>

      <div className="flex-1 p-2.5 space-y-2.5 min-h-[260px] max-h-[640px] overflow-y-auto">
        {items.length === 0 ? (
          <div className="flex h-28 items-center justify-center rounded-xl border border-dashed border-slate-300 text-[11px] text-slate-400 text-center px-3">
            Drag an applicant card here
          </div>
        ) : (
          items.map((adm) => (
            <DraggableKanbanCard
              key={adm.id}
              adm={adm}
              canEdit={canEdit}
              canApprove={canApprove}
              onSelect={onSelect}
              onQuickConfirm={onQuickConfirm}
            />
          ))
        )}
      </div>
    </div>
  );
}

interface AdmissionKanbanBoardProps {
  admissions: Admission[];
  canEdit?: boolean;
  canApprove?: boolean;
  onMoveStatus: (id: string, nextStatus: AdmissionStatus) => Promise<void>;
  onSelect: (id: string) => void;
  onQuickConfirm: (adm: Admission) => void;
}

export function AdmissionKanbanBoard({
  admissions,
  canEdit = true,
  canApprove = true,
  onMoveStatus,
  onSelect,
  onQuickConfirm,
}: AdmissionKanbanBoardProps) {
  const [activeId, setActiveId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  );

  const columnsWithItems = useMemo(
    () =>
      KANBAN_COLUMNS.map((col) => ({
        col,
        items: admissions.filter((a) => col.matches(a.status)),
      })),
    [admissions]
  );

  const activeAdmission = useMemo(
    () => admissions.find((a) => a.id === activeId) || null,
    [admissions, activeId]
  );

  function handleDragStart(event: DragStartEvent) {
    setActiveId(String(event.active.id));
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveId(null);
    if (!canEdit) return;
    const { active, over } = event;
    if (!over) return;
    const targetStatus = String(over.id) as AdmissionStatus;
    const dragged = admissions.find((a) => a.id === String(active.id));
    if (!dragged) return;
    const targetCol = KANBAN_COLUMNS.find((c) => c.id === targetStatus);
    if (!targetCol || targetCol.matches(dragged.status)) return;
    if (targetCol.requiresApprove && !canApprove) return;
    void onMoveStatus(dragged.id, targetStatus);
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 px-0.5">
        <span>
          Drag and drop any applicant card across columns to update pipeline stage &amp; automatically log to the Audit Trail.
        </span>
        <span className="font-semibold text-[#1E3A5F] whitespace-nowrap">
          {admissions.length} visible
        </span>
      </div>

      <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
        <div className="flex gap-3.5 overflow-x-auto pb-3">
          {columnsWithItems.map(({ col, items }) => (
            <DroppableKanbanColumn
              key={col.id}
              column={col}
              items={items}
              canEdit={canEdit}
              canApprove={canApprove}
              onSelect={onSelect}
              onQuickConfirm={onQuickConfirm}
            />
          ))}
        </div>

        <DragOverlay>
          {activeAdmission ? (
            <div className="w-[252px]">
              <KanbanCardContent
                adm={activeAdmission}
                isDragging
                onSelect={() => {}}
                onQuickConfirm={() => {}}
              />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
