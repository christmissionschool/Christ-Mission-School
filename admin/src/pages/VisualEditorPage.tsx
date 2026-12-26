import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bold,
  Copy,
  Crop,
  Eraser,
  ExternalLink,
  EyeOff,
  GripVertical,
  History,
  Image as ImageIcon,
  Italic,
  Layers,
  LayoutTemplate,
  Link2,
  Loader2,
  Lock,
  Monitor,
  MousePointerClick,
  Plus,
  Redo2,
  RefreshCw,
  Rocket,
  RotateCcw,
  Save,
  Smartphone,
  Tablet,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { visualPagesApi } from '../services/api';
import type { VisualPageDocument, VisualPageSummary } from '../types';
import { useToast } from '../context/ToastContext';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EditorFrame, TEMPLATE_MIME, buildSrcDoc, type FrameSelection, type SectionInfo } from '../components/visual-editor/editorFrame';
import { SECTION_TEMPLATES } from '../components/visual-editor/templates';
import { MediaPickerModal } from '../components/visual-editor/MediaPickerModal';
import { ImageCropModal } from '../components/visual-editor/ImageCropModal';

type Device = 'desktop' | 'tablet' | 'mobile';
const DEVICE_WIDTH: Record<Device, number> = { desktop: 1280, tablet: 820, mobile: 390 };
const HISTORY_MAX = 60;
interface Hist {
  past: string[];
  present: string;
  future: string[];
}

const fmtDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';

function SortableSection({
  info,
  active,
  onSelect,
}: {
  info: SectionInfo;
  active: boolean;
  onSelect: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: `sec-${info.index}` });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`group flex items-center gap-1.5 rounded-lg border px-1.5 py-1.5 text-xs ${
        active ? 'border-[#D4AF37] bg-amber-50' : 'border-transparent hover:border-slate-200 hover:bg-white'
      } ${isDragging ? 'z-10 shadow-lg ring-2 ring-[#1E3A5F]' : ''}`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Drag to reorder ${info.label}`}
        className="cursor-grab rounded p-0.5 text-slate-400 hover:bg-slate-100 active:cursor-grabbing"
      >
        <GripVertical className="h-3.5 w-3.5" />
      </button>
      <button type="button" onClick={onSelect} className="min-w-0 flex-1 truncate text-left font-medium text-slate-700" title={info.label}>
        {info.label}
      </button>
      {info.hidden && <EyeOff className="h-3 w-3 shrink-0 text-slate-400" aria-label="Shown automatically when there is content" />}
      {info.locked && <Lock className="h-3 w-3 shrink-0 text-slate-400" aria-label="Filled automatically" />}
    </li>
  );
}

/**
 * Visual Page Editor (Super Admin): edit the real public pages in place, with drafts, publishing,
 * version history, undo/redo, media swapping/cropping and Mobile / Tablet / Desktop previews.
 */
export function VisualEditorPage() {
  const { notify } = useToast();
  const [pages, setPages] = useState<VisualPageSummary[]>([]);
  const [slug, setSlug] = useState('home');
  const [doc, setDoc] = useState<VisualPageDocument | null>(null);
  const [srcDoc, setSrcDoc] = useState('');
  const [frameKey, setFrameKey] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [frameReady, setFrameReady] = useState(false);

  const [hist, setHist] = useState<Hist>({ past: [], present: '', future: [] });
  const histRef = useRef<Hist>(hist);
  const [baseline, setBaseline] = useState('');
  const expectedRef = useRef<string | null>(null);

  const [selection, setSelection] = useState<FrameSelection | null>(null);
  const [sections, setSections] = useState<SectionInfo[]>([]);
  const [device, setDevice] = useState<Device>('desktop');
  const [leftTab, setLeftTab] = useState<'sections' | 'add'>('sections');
  const [busy, setBusy] = useState<null | 'save' | 'publish' | 'discard' | 'reset' | 'version'>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [cropOpen, setCropOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [confirm, setConfirm] = useState<null | 'publish' | 'reset' | 'discard'>(null);
  const [linkDraft, setLinkDraft] = useState('');
  const [altDraft, setAltDraft] = useState('');

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const frameRef = useRef<EditorFrame | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState({ w: 1000, h: 700 });

  const dirty = frameReady && hist.present !== baseline;
  const summary = pages.find((p) => p.slug === slug) || doc;

  /* ---------------------------------------------------------------- loading */

  const loadPage = useCallback(
    async (target: string) => {
      setLoadError('');
      setFrameReady(false);
      setSelection(null);
      frameRef.current?.dispose();
      frameRef.current = null;
      try {
        const [list, d] = await Promise.all([visualPagesApi.list(), visualPagesApi.get(target)]);
        setPages(list);
        setDoc(d);
        expectedRef.current = d.draftUpdatedAt;
        const region = d.draftRegion ?? d.publishedRegion ?? d.originalRegion;
        setSrcDoc(buildSrcDoc(d.before, region, d.after));
        setFrameKey((k) => k + 1);
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : 'Could not load this page.');
      }
    },
    []
  );

  useEffect(() => {
    void loadPage(slug);
  }, [slug, loadPage]);

  useEffect(() => () => frameRef.current?.dispose(), []);

  /* ---------------------------------------------------------------- history */

  const setHistory = useCallback((next: Hist) => {
    histRef.current = next;
    setHist(next);
  }, []);

  const commitFromFrame = useCallback(() => {
    const f = frameRef.current;
    if (!f) return;
    const html = f.serialize();
    const h = histRef.current;
    if (html === h.present) return;
    setHistory({ past: [...h.past, h.present].slice(-HISTORY_MAX), present: html, future: [] });
  }, [setHistory]);

  const undo = useCallback(() => {
    const f = frameRef.current;
    if (!f) return;
    f.finishEdit(); // commits a pending text edit first
    const h = histRef.current;
    if (!h.past.length) return;
    const prev = h.past[h.past.length - 1];
    setHistory({ past: h.past.slice(0, -1), present: prev, future: [h.present, ...h.future] });
    f.setRegion(prev);
  }, [setHistory]);

  const redo = useCallback(() => {
    const f = frameRef.current;
    if (!f) return;
    f.finishEdit();
    const h = histRef.current;
    if (!h.future.length) return;
    const [next, ...rest] = h.future;
    setHistory({ past: [...h.past, h.present].slice(-HISTORY_MAX), present: next, future: rest });
    f.setRegion(next);
  }, [setHistory]);

  /* ---------------------------------------------------------------- save / publish */

  const applySummary = useCallback((s: VisualPageSummary) => {
    setPages((list) => list.map((p) => (p.slug === s.slug ? { ...p, ...s } : p)));
    setDoc((d) => (d && d.slug === s.slug ? { ...d, ...s } : d));
  }, []);

  const handleError = useCallback(
    (e: unknown, title: string) => {
      const err = e as Error & { status?: number };
      notify(title, err?.message || 'Please try again.', 'error');
    },
    [notify]
  );

  const saveDraft = useCallback(async () => {
    const f = frameRef.current;
    if (!f || busy) return;
    f.finishEdit();
    const region = histRef.current.present;
    setBusy('save');
    try {
      const res = await visualPagesApi.saveDraft(slug, region, expectedRef.current);
      expectedRef.current = res.draftUpdatedAt;
      setBaseline(region);
      applySummary(res);
      notify('Draft saved', 'Visitors still see the live version until you press Publish.', 'info');
    } catch (e) {
      handleError(e, 'Could not save the draft');
    } finally {
      setBusy(null);
    }
  }, [busy, slug, applySummary, notify, handleError]);

  const publish = useCallback(async () => {
    const f = frameRef.current;
    if (!f) return;
    f.finishEdit();
    const region = histRef.current.present;
    setBusy('publish');
    try {
      const res = await visualPagesApi.publish(slug, region, expectedRef.current);
      expectedRef.current = null;
      setBaseline(region);
      applySummary(res);
      notify('Published', `Version ${res.published?.version} of ${res.title} is now live on the website.`, 'success');
    } catch (e) {
      handleError(e, 'Could not publish');
    } finally {
      setBusy(null);
      setConfirm(null);
    }
  }, [slug, applySummary, notify, handleError]);

  const discardDraft = useCallback(async () => {
    setBusy('discard');
    try {
      await visualPagesApi.discardDraft(slug);
      notify('Draft discarded', 'The editor now shows the live version of the page.', 'info');
      await loadPage(slug);
    } catch (e) {
      handleError(e, 'Could not discard the draft');
    } finally {
      setBusy(null);
      setConfirm(null);
    }
  }, [slug, loadPage, notify, handleError]);

  const resetToOriginal = useCallback(async () => {
    setBusy('reset');
    try {
      await visualPagesApi.resetToOriginal(slug);
      notify('Page reset', 'Visitors now see the original page. Your edited versions are kept in Version history.', 'info');
      await loadPage(slug);
    } catch (e) {
      handleError(e, 'Could not reset the page');
    } finally {
      setBusy(null);
      setConfirm(null);
    }
  }, [slug, loadPage, notify, handleError]);

  const loadVersion = useCallback(
    async (version: number) => {
      const f = frameRef.current;
      if (!f) return;
      setBusy('version');
      try {
        const v = await visualPagesApi.getVersion(slug, version);
        f.setRegion(v.region);
        commitFromFrame();
        setHistoryOpen(false);
        notify(`Version ${version} loaded`, 'Check it, then press Publish to make it live again. Undo returns to your previous work.', 'info');
      } catch (e) {
        handleError(e, 'Could not load that version');
      } finally {
        setBusy(null);
      }
    },
    [slug, commitFromFrame, notify, handleError]
  );

  /* ---------------------------------------------------------------- frame wiring */

  const actionsRef = useRef({ undo, redo, saveDraft });
  actionsRef.current = { undo, redo, saveDraft };

  function onFrameLoad() {
    const iframe = iframeRef.current;
    if (!iframe || !srcDoc) return;
    try {
      frameRef.current?.dispose();
      const f = new EditorFrame(iframe, {
        onChange: () => commitFromFrame(),
        onSelect: (sel) => setSelection(sel),
        onSectionsChange: (list) => setSections(list),
        onDropTemplate: (id, refIndex, position) => {
          const t = SECTION_TEMPLATES.find((x) => x.id === id);
          if (t) frameRef.current?.insertTemplate(t.inner, refIndex, position);
        },
        onShortcut: (k) => {
          if (k === 'undo') actionsRef.current.undo();
          if (k === 'redo') actionsRef.current.redo();
          if (k === 'save') void actionsRef.current.saveDraft();
        },
        onNotice: (m) => notify('Note', m, 'info'),
      });
      frameRef.current = f;
      const html = f.serialize();
      setHistory({ past: [], present: html, future: [] });
      setBaseline(html);
      setFrameReady(true);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'The editor could not start for this page.');
    }
  }

  // Keyboard shortcuts in the admin window (the iframe forwards its own)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const k = e.key.toLowerCase();
      if (k === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (k === 'y') {
        e.preventDefault();
        redo();
      } else if (k === 's') {
        e.preventDefault();
        void saveDraft();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, saveDraft]);

  // Warn before closing the tab with unsaved work
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  useEffect(() => {
    setLinkDraft(selection?.href || '');
    setAltDraft(selection?.alt || '');
  }, [selection]);

  /* ---------------------------------------------------------------- viewport scaling */

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setStage({ w: entry.contentRect.width, h: entry.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const frameW = DEVICE_WIDTH[device];
  const scale = Math.min(1, (stage.w - 32) / frameW);
  const frameH = Math.max(400, (stage.h - 24) / scale);

  /* ---------------------------------------------------------------- UI helpers */

  function switchPage(next: string) {
    if (next === slug) return;
    if (dirty && !window.confirm('You have unsaved changes on this page. Leave without saving?')) return;
    setSlug(next);
  }

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  function onSectionsDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return;
    const from = Number(String(e.active.id).slice(4));
    const to = Number(String(e.over.id).slice(4));
    frameRef.current?.moveSectionTo(from, to);
  }

  function insertTemplate(id: string) {
    const t = SECTION_TEMPLATES.find((x) => x.id === id);
    if (!t) return;
    frameRef.current?.insertTemplate(t.inner, selection ? selection.sectionIndex : null, 'after');
  }

  const status = useMemo(() => {
    if (!frameReady) return { text: 'Loading…', cls: 'bg-slate-100 text-slate-600' };
    if (dirty) return { text: 'Unsaved changes', cls: 'bg-amber-100 text-amber-800' };
    if (summary?.hasDraft) return { text: `Draft saved ${fmtDate(summary.draftUpdatedAt)} · not live yet`, cls: 'bg-blue-100 text-blue-800' };
    if (summary?.published) return { text: `Live · edited version ${summary.published.version}`, cls: 'bg-emerald-100 text-emerald-800' };
    return { text: 'Live · original page', cls: 'bg-emerald-50 text-emerald-700' };
  }, [frameReady, dirty, summary]);

  const canPublish = frameReady && (dirty || Boolean(summary?.hasDraft));
  const stale = doc && (doc.draftStale || doc.publishedStale);

  /* ---------------------------------------------------------------- render */

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-slate-100">
      {/* Top bar */}
      <div className="z-10 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <select
            value={slug}
            onChange={(e) => switchPage(e.target.value)}
            aria-label="Page to edit"
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[#1E3A5F] focus:border-[#1E3A5F] focus:outline-none"
          >
            {(pages.length ? pages : [{ slug: 'home', title: 'Home' } as VisualPageSummary]).map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.title}
                {p.hasDraft ? ' • draft' : ''}
              </option>
            ))}
          </select>
          <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${status.cls}`}>{status.text}</span>
          {summary && (
            <a
              href={summary.path}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-500 hover:bg-slate-100 hover:text-[#1E3A5F]"
            >
              <ExternalLink className="h-3 w-3" /> View live page
            </a>
          )}
        </div>

        <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1" role="group" aria-label="Preview size">
          {(
            [
              ['desktop', Monitor, 'Desktop'],
              ['tablet', Tablet, 'Tablet'],
              ['mobile', Smartphone, 'Mobile'],
            ] as const
          ).map(([d, Icon, label]) => (
            <button
              key={d}
              type="button"
              onClick={() => setDevice(d)}
              aria-pressed={device === d}
              title={`${label} (${DEVICE_WIDTH[d]}px)`}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                device === d ? 'bg-white text-[#1E3A5F] shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={undo}
            disabled={!hist.past.length}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={!hist.future.length}
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
          >
            <Redo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            title="Version history"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
          >
            <History className="h-3.5 w-3.5" /> History
          </button>
          <button
            type="button"
            onClick={() => void saveDraft()}
            disabled={!frameReady || !dirty || busy !== null}
            title="Save draft (Ctrl+S) — not visible to visitors"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            {busy === 'save' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save draft
          </button>
          <button
            type="button"
            onClick={() => setConfirm('publish')}
            disabled={!canPublish || busy !== null}
            className="inline-flex items-center gap-1 rounded-lg bg-[#1E3A5F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#142845] disabled:opacity-40"
          >
            {busy === 'publish' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Rocket className="h-3.5 w-3.5" />} Publish
          </button>
        </div>
      </div>

      {stale && (
        <div className="flex shrink-0 items-start gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-[11px] text-amber-900">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            The original page file was updated by a developer after this page was edited here. Visitors still see your edited version. To bring
            in the developer's update, use <strong>Reset to original</strong> in History (your edited versions stay in History).
          </span>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        {/* Left: sections + catalog */}
        <aside className="flex w-60 shrink-0 flex-col border-r border-slate-200 bg-slate-50">
          <div className="flex border-b border-slate-200 p-1.5">
            {(
              [
                ['sections', Layers, 'Sections'],
                ['add', LayoutTemplate, 'Add section'],
              ] as const
            ).map(([id, Icon, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setLeftTab(id)}
                className={`flex flex-1 items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold ${
                  leftTab === id ? 'bg-white text-[#1E3A5F] shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {label}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {leftTab === 'sections' ? (
              <>
                <p className="px-1 pb-2 text-[10.5px] leading-snug text-slate-500">Drag to reorder. Click a section to select it on the page.</p>
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onSectionsDragEnd}>
                  <SortableContext items={sections.map((s) => `sec-${s.index}`)} strategy={verticalListSortingStrategy}>
                    <ul className="space-y-0.5">
                      {sections.map((s) => (
                        <SortableSection
                          key={`${s.index}-${s.label}`}
                          info={s}
                          active={selection?.sectionIndex === s.index}
                          onSelect={() => frameRef.current?.selectSection(s.index)}
                        />
                      ))}
                    </ul>
                  </SortableContext>
                </DndContext>
              </>
            ) : (
              <>
                <p className="px-1 pb-2 text-[10.5px] leading-snug text-slate-500">
                  Drag onto the page, or click to add below the selected section.
                </p>
                <ul className="space-y-1.5">
                  {SECTION_TEMPLATES.map((t) => (
                    <li key={t.id}>
                      <button
                        type="button"
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData(TEMPLATE_MIME, t.id);
                          e.dataTransfer.effectAllowed = 'copy';
                        }}
                        onClick={() => insertTemplate(t.id)}
                        disabled={!frameReady}
                        className="group w-full cursor-grab rounded-xl border border-slate-200 bg-white p-2.5 text-left hover:border-[#1E3A5F] hover:shadow-sm active:cursor-grabbing disabled:opacity-50"
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 group-hover:text-[#1E3A5F]">{t.label}</span>
                          <Plus className="h-3.5 w-3.5 text-slate-400 group-hover:text-[#1E3A5F]" />
                        </span>
                        <span className="mt-0.5 block text-[10.5px] leading-snug text-slate-500">{t.description}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </aside>

        {/* Canvas */}
        <div ref={stageRef} className="relative min-w-0 flex-1 overflow-hidden">
          {loadError ? (
            <div className="flex h-full items-center justify-center p-8">
              <div className="max-w-md space-y-3 rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm">
                <p className="text-sm font-semibold text-slate-900">Could not open this page</p>
                <p className="text-xs text-slate-500">{loadError}</p>
                <button
                  type="button"
                  onClick={() => void loadPage(slug)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#142845]"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Try again
                </button>
              </div>
            </div>
          ) : (
            <div className="flex h-full justify-center overflow-hidden pt-3">
              <div style={{ width: frameW * scale, height: frameH * scale }} className="relative shrink-0">
                {srcDoc && (
                  <iframe
                    key={frameKey}
                    ref={iframeRef}
                    title={`Editing ${summary?.title || 'page'}`}
                    srcDoc={srcDoc}
                    onLoad={onFrameLoad}
                    style={{ width: frameW, height: frameH, transform: `scale(${scale})`, transformOrigin: 'top left' }}
                    className={`absolute left-0 top-0 rounded-t-xl border border-slate-300 bg-white shadow-xl ${frameReady ? '' : 'opacity-0'}`}
                  />
                )}
                {!frameReady && (
                  <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-500">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Opening page…
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Inspector */}
        <aside className="hidden w-72 shrink-0 flex-col overflow-y-auto border-l border-slate-200 bg-white lg:flex">
          {!selection ? (
            <div className="space-y-3 p-4 text-xs text-slate-600">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <MousePointerClick className="h-4 w-4 text-[#D4AF37]" /> How to edit
              </div>
              <ul className="list-disc space-y-1.5 pl-4 leading-relaxed">
                <li>
                  <strong>Click any text</strong> to type over it. Enter finishes; Esc cancels.
                </li>
                <li>
                  <strong>Click a photo</strong> to replace or crop it.
                </li>
                <li>
                  <strong>Click empty space</strong> in a section to move, copy or delete it.
                </li>
                <li>
                  Use <strong>Add section</strong> for new content.
                </li>
                <li>
                  <strong>Save draft</strong> keeps your work private. <strong>Publish</strong> puts it on the website.
                </li>
              </ul>
              <p className="rounded-lg bg-slate-50 p-2.5 text-[11px] text-slate-500">
                The header, footer and menu are shared by every page and are not edited here. News and gallery lists fill in automatically.
              </p>
            </div>
          ) : (
            <div className="space-y-4 p-4">
              <div>
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                  {selection.kind === 'text' ? `Text · <${selection.tag}>` : selection.kind === 'image' ? 'Photo' : 'Section'}
                </p>
                <p className="truncate text-sm font-semibold text-slate-900" title={selection.sectionLabel}>
                  {selection.sectionLabel || 'Section'}
                </p>
              </div>

              {selection.kind === 'text' && (
                <div className="space-y-2">
                  <p className="text-[11px] text-slate-500">Type directly on the page. Select words, then:</p>
                  <div className="flex gap-1.5">
                    {(
                      [
                        ['bold', Bold, 'Bold'],
                        ['italic', Italic, 'Italic'],
                        ['removeFormat', Eraser, 'Clear formatting'],
                      ] as const
                    ).map(([cmd, Icon, label]) => (
                      <button
                        key={cmd}
                        type="button"
                        title={label}
                        aria-label={label}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => frameRef.current?.format(cmd)}
                        className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50"
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {selection.href !== null && selection.kind !== 'section' && (
                <label className="block">
                  <span className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                    <Link2 className="h-3 w-3" /> Link goes to
                  </span>
                  <input
                    value={linkDraft}
                    onChange={(e) => setLinkDraft(e.target.value)}
                    onBlur={() => frameRef.current?.setSelectedLink(linkDraft)}
                    onKeyDown={(e) => e.key === 'Enter' && frameRef.current?.setSelectedLink(linkDraft)}
                    placeholder="admissions.html or https://…"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
                  />
                </label>
              )}

              {selection.kind === 'image' && (
                <div className="space-y-3">
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                    <img src={selection.src} alt="" className="max-h-40 w-full object-contain" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPickerOpen(true)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1E3A5F] px-3 py-2 text-xs font-semibold text-white hover:bg-[#142845]"
                    >
                      <ImageIcon className="h-3.5 w-3.5" /> Replace
                    </button>
                    <button
                      type="button"
                      onClick={() => setCropOpen(true)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Crop className="h-3.5 w-3.5" /> Crop
                    </button>
                  </div>
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-semibold text-slate-600">Description (for screen readers & Google)</span>
                    <input
                      value={altDraft}
                      onChange={(e) => setAltDraft(e.target.value)}
                      onBlur={() => frameRef.current?.setSelectedAlt(altDraft)}
                      onKeyDown={(e) => e.key === 'Enter' && frameRef.current?.setSelectedAlt(altDraft)}
                      placeholder="e.g. Students in the science lab"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#1E3A5F] focus:outline-none"
                    />
                  </label>
                </div>
              )}

              <div className="space-y-2 border-t border-slate-100 pt-3">
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">Section</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!selection.canMoveUp}
                    onClick={() => frameRef.current?.moveSection(selection.sectionIndex, 'up')}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 px-2 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ArrowUp className="h-3.5 w-3.5" /> Move up
                  </button>
                  <button
                    type="button"
                    disabled={!selection.canMoveDown}
                    onClick={() => frameRef.current?.moveSection(selection.sectionIndex, 'down')}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 px-2 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ArrowDown className="h-3.5 w-3.5" /> Move down
                  </button>
                  <button
                    type="button"
                    onClick={() => frameRef.current?.duplicateSection(selection.sectionIndex)}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 px-2 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Copy className="h-3.5 w-3.5" /> Duplicate
                  </button>
                  <button
                    type="button"
                    onClick={() => frameRef.current?.deleteSection(selection.sectionIndex)}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-200 px-2 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
                {selection.kind !== 'section' && (
                  <button
                    type="button"
                    onClick={() => frameRef.current?.removeSelectedElement()}
                    className="w-full rounded-xl px-2 py-1.5 text-[11px] font-semibold text-slate-500 hover:bg-slate-50 hover:text-rose-700"
                  >
                    Remove only this {selection.kind === 'image' ? 'photo' : 'text'}
                  </button>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Version history drawer */}
      {historyOpen && (
        <div className="fixed inset-0 z-[70] flex justify-end bg-slate-900/40" onMouseDown={() => setHistoryOpen(false)}>
          <div className="flex h-full w-full max-w-sm flex-col bg-white shadow-2xl" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Version history">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <History className="h-4 w-4 text-[#D4AF37]" /> Version history · {summary?.title}
              </h2>
              <button type="button" onClick={() => setHistoryOpen(false)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto p-4 text-xs">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                <p className="font-semibold text-emerald-900">Live now</p>
                <p className="text-emerald-800">
                  {summary?.published
                    ? `Version ${summary.published.version} · ${fmtDate(summary.published.publishedAt)} · ${summary.published.publishedBy}`
                    : 'The original page (no published edits)'}
                </p>
              </div>
              {summary?.hasDraft && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50 p-3">
                  <div>
                    <p className="font-semibold text-blue-900">Saved draft</p>
                    <p className="text-blue-800">
                      {fmtDate(summary.draftUpdatedAt)} · {summary.draftUpdatedBy}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirm('discard')}
                    className="rounded-lg border border-blue-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-800 hover:bg-blue-100"
                  >
                    Discard
                  </button>
                </div>
              )}
              <p className="pt-2 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">Earlier versions</p>
              {summary?.history?.length ? (
                summary.history.map((h) => (
                  <div key={h.version} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-3">
                    <div>
                      <p className="font-semibold text-slate-900">Version {h.version}</p>
                      <p className="text-slate-500">
                        {fmtDate(h.publishedAt)} · {h.publishedBy}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy === 'version'}
                      onClick={() => void loadVersion(h.version)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Load
                    </button>
                  </div>
                ))
              ) : (
                <p className="text-slate-500">No earlier versions yet. Each time you publish, the previous version is kept here.</p>
              )}
            </div>
            <div className="border-t border-slate-200 p-4">
              <button
                type="button"
                disabled={!summary?.published && !summary?.hasDraft}
                onClick={() => setConfirm('reset')}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset to original page
              </button>
            </div>
          </div>
        </div>
      )}

      <MediaPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPick={(url) => {
          frameRef.current?.replaceSelectedImage(url);
          setPickerOpen(false);
        }}
      />
      <ImageCropModal
        open={cropOpen}
        src={selection?.src || ''}
        onClose={() => setCropOpen(false)}
        onCropped={(url) => {
          frameRef.current?.replaceSelectedImage(url);
          setCropOpen(false);
          notify('Photo cropped', 'The cropped photo was saved to the Media Library and placed on the page.', 'success');
        }}
      />

      <ConfirmModal
        open={confirm === 'publish'}
        title={`Publish ${summary?.title || 'this page'}?`}
        description="Visitors will see these changes on the website right away."
        warningItems={[
          'The current live version is kept in Version history, so you can bring it back.',
          'Check Mobile and Tablet views before publishing.',
        ]}
        confirmLabel="Publish now"
        busy={busy === 'publish'}
        onCancel={() => setConfirm(null)}
        onConfirm={() => void publish()}
      />
      <ConfirmModal
        open={confirm === 'discard'}
        title="Discard the saved draft?"
        description="The editor goes back to the version visitors see now. This cannot be undone."
        confirmLabel="Discard draft"
        destructive
        busy={busy === 'discard'}
        onCancel={() => setConfirm(null)}
        onConfirm={() => void discardDraft()}
      />
      <ConfirmModal
        open={confirm === 'reset'}
        title="Reset to the original page?"
        description="Visitors will see the page as it was built, without edits made here."
        warningItems={['Your published edits stay in Version history.', 'Any unsaved changes and the saved draft are removed.']}
        confirmLabel="Reset page"
        destructive
        busy={busy === 'reset'}
        onCancel={() => setConfirm(null)}
        onConfirm={() => void resetToOriginal()}
      />
    </div>
  );
}
