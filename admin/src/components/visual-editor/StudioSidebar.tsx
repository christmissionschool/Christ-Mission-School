/** Styling Studio — left sidebar: Add elements (draggable catalog) and Layers (page tree). */
import { useEffect, useState, type ReactNode } from 'react';
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ChevronRight,
  Columns2,
  Columns3,
  Eye,
  EyeOff,
  FileText,
  GripVertical,
  Heading,
  Image as ImageIcon,
  Images,
  LayoutGrid,
  Lock,
  Megaphone,
  Minus,
  MoveVertical,
  PanelLeft,
  PanelTop,
  Pilcrow,
  Quote,
  RectangleHorizontal,
  Square,
  SquareStack,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import type { LayerNode } from './editorFrame';
import { BLOCK_TEMPLATES, type BlockGroup } from './templates';
import { TEMPLATE_MIME } from './editorFrame';
import { isHiddenOn, type Device, type PageStyles } from './styleSchema';

const ICONS: Record<string, LucideIcon> = {
  section: PanelTop,
  container: Square,
  columns2: Columns2,
  columns3: Columns3,
  spacer: MoveVertical,
  divider: Minus,
  heading: Heading,
  text: Pilcrow,
  button: RectangleHorizontal,
  image: ImageIcon,
  card: SquareStack,
  form: FileText,
  imageText: PanelLeft,
  cards: LayoutGrid,
  gallery: Images,
  quote: Quote,
  cta: Megaphone,
};

const GROUPS: Array<{ id: BlockGroup; title: string }> = [
  { id: 'layout', title: 'Layout' },
  { id: 'basic', title: 'Basic elements' },
  { id: 'sections', title: 'Ready-made sections' },
];

export function ElementsPanel({ disabled, onInsert, onDragKind }: { disabled: boolean; onInsert: (id: string) => void; onDragKind: (kind: 'section' | 'element') => void }) {
  return (
    <div className="space-y-4 p-3">
      <p className="text-[10.5px] leading-snug text-slate-500">Drag onto the page, or click to add next to the selected element.</p>
      {GROUPS.map((g) => (
        <div key={g.id}>
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{g.title}</p>
          <div className="grid grid-cols-2 gap-1.5">
            {BLOCK_TEMPLATES.filter((t) => t.group === g.id).map((t) => {
              const Icon = ICONS[t.icon] || Square;
              return (
                <button
                  key={t.id}
                  type="button"
                  draggable={!disabled}
                  disabled={disabled}
                  title={t.description}
                  onDragStart={(e) => {
                    e.dataTransfer.setData(TEMPLATE_MIME, t.id);
                    e.dataTransfer.effectAllowed = 'copy';
                    onDragKind(t.kind);
                  }}
                  onClick={() => onInsert(t.id)}
                  className="group flex cursor-grab flex-col items-center gap-1.5 rounded-xl border border-white/[0.07] bg-white/[0.025] px-1.5 py-2.5 text-center hover:border-cyan-400/50 hover:bg-cyan-400/[0.07] active:cursor-grabbing disabled:opacity-40"
                >
                  <Icon className="h-4 w-4 text-slate-400 group-hover:text-cyan-300" />
                  <span className="text-[10.5px] font-medium leading-tight text-slate-300 group-hover:text-slate-50">{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

interface LayersProps {
  layers: LayerNode[];
  selectedPath: string | null;
  styles: PageStyles;
  device: Device;
  onSelect: (path: string) => void;
  onHover: (path: string | null) => void;
  onToggleHidden: (node: LayerNode, hidden: boolean) => void;
  onDelete: (path: string) => void;
  onReorder: (from: number, to: number) => void;
}

export function LayersPanel(props: LayersProps) {
  const { layers, selectedPath, onReorder } = props;
  const [open, setOpen] = useState<Set<string>>(new Set());
  // Reveal the selected element in the tree
  useEffect(() => {
    if (!selectedPath) return;
    const parts = selectedPath.split('.');
    setOpen((prev) => {
      const next = new Set(prev);
      for (let i = 1; i < parts.length; i++) next.add(parts.slice(0, i).join('.'));
      return next;
    });
  }, [selectedPath]);
  const toggle = (p: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(p)) next.delete(p);
      else next.add(p);
      return next;
    });
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    onReorder(Number(String(e.active.id).slice(4)), Number(String(e.over.id).slice(4)));
  };
  return (
    <div className="p-2" onMouseLeave={() => props.onHover(null)}>
      <p className="px-1.5 pb-2 text-[10.5px] leading-snug text-slate-500">Drag sections to reorder. Click to select; the eye hides on the current screen size.</p>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={layers.map((l) => `sec-${l.path}`)} strategy={verticalListSortingStrategy}>
          <ul role="tree" aria-label="Page layers">
            {layers.map((l) => (
              <SortableRoot key={`${l.path}-${l.cmsId || l.label}`} node={l} open={open} toggle={toggle} {...props} />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
    </div>
  );
}

function SortableRoot(props: LayersProps & { node: LayerNode; open: Set<string>; toggle: (p: string) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: `sec-${props.node.path}` });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={isDragging ? 'relative z-10 rounded-lg bg-[#13203A] shadow-xl ring-1 ring-cyan-400/50' : ''} role="treeitem" aria-expanded={props.open.has(props.node.path)}>
      <Row {...props} depth={0} handle={<span {...attributes} {...listeners} aria-label={`Drag to reorder ${props.node.label}`} className="cursor-grab rounded p-0.5 text-slate-600 hover:text-slate-300 active:cursor-grabbing"><GripVertical className="h-3.5 w-3.5" /></span>} />
    </li>
  );
}

function Row(props: LayersProps & { node: LayerNode; depth: number; open: Set<string>; toggle: (p: string) => void; handle?: ReactNode }) {
  const { node, depth, open, toggle, selectedPath, styles, device, onSelect, onHover, onToggleHidden, onDelete, handle } = props;
  const isOpen = open.has(node.path);
  const hiddenByStyle = Boolean(node.cmsId && isHiddenOn(styles[node.cmsId], device));
  const active = selectedPath === node.path;
  return (
    <>
      <div
        className={`group flex items-center gap-1 rounded-md py-1 pr-1 text-[11px] ${active ? 'bg-cyan-400/15 text-cyan-100 ring-1 ring-cyan-400/40' : 'text-slate-300 hover:bg-white/[0.05]'}`}
        style={{ paddingLeft: depth * 12 + 4 }}
        onMouseEnter={() => onHover(node.path)}
      >
        {handle || <span className="w-[18px]" />}
        {node.children.length ? (
          <button type="button" onClick={() => toggle(node.path)} aria-label={isOpen ? 'Collapse' : 'Expand'} className="rounded p-0.5 text-slate-500 hover:text-slate-200">
            <ChevronRight className={`h-3 w-3 transition ${isOpen ? 'rotate-90' : ''}`} />
          </button>
        ) : (
          <span className="w-4" />
        )}
        <button type="button" onClick={() => onSelect(node.path)} className={`min-w-0 flex-1 truncate text-left ${depth === 0 ? 'font-semibold' : ''} ${hiddenByStyle || node.hiddenAttr ? 'opacity-50' : ''}`} title={node.label}>
          {node.label}
        </button>
        {node.locked && <Lock className="h-3 w-3 shrink-0 text-slate-500" aria-label="Filled automatically" />}
        <button
          type="button"
          onClick={() => onToggleHidden(node, !hiddenByStyle)}
          title={hiddenByStyle ? `Show on ${device}` : `Hide on ${device}`}
          aria-label={hiddenByStyle ? 'Show' : 'Hide'}
          className={`rounded p-0.5 ${hiddenByStyle ? 'text-pink-300' : 'text-slate-500 opacity-0 hover:text-slate-200 group-hover:opacity-100'}`}
        >
          {hiddenByStyle ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
        </button>
        <button type="button" onClick={() => onDelete(node.path)} title="Delete" aria-label="Delete" className="rounded p-0.5 text-slate-500 opacity-0 hover:text-rose-300 group-hover:opacity-100">
          <Trash2 className="h-3 w-3" />
        </button>
      </div>
      {isOpen && node.children.length > 0 && (
        <ul role="group">
          {node.children.map((c) => (
            <li key={`${c.path}-${c.cmsId || ''}`} role="treeitem" aria-expanded={open.has(c.path)}>
              <Row {...props} node={c} depth={depth + 1} handle={undefined} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
