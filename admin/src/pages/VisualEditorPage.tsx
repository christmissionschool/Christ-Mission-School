import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  Eye,
  History,
  Layers,
  Loader2,
  Monitor,
  Plus,
  Redo2,
  RefreshCw,
  Rocket,
  RotateCcw,
  Save,
  Smartphone,
  Tablet,
  Undo2,
  X,
} from 'lucide-react';
import { visualPagesApi } from '../services/api';
import type { VisualPageDocument, VisualPageSummary } from '../types';
import { useToast } from '../context/ToastContext';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EditorFrame, buildSrcDoc, type LayerNode } from '../components/visual-editor/editorFrame';
import { BLOCK_TEMPLATES, instantiate } from '../components/visual-editor/templates';
import { MediaPickerModal } from '../components/visual-editor/MediaPickerModal';
import { ImageCropModal } from '../components/visual-editor/ImageCropModal';
import { InspectorPanel, type InspectorAction } from '../components/visual-editor/InspectorPanel';
import { ElementsPanel, LayersPanel } from '../components/visual-editor/StudioSidebar';
import { useStudio } from '../components/visual-editor/studioStore';
import { cleanStyles, compileCss, isValid, patchStyles, type Device, type PageStyles, type StyleProps } from '../components/visual-editor/styleSchema';

const DEVICE_WIDTH: Record<Exclude<Device, 'desktop'>, number> = { tablet: 768, mobile: 375 };
const DESKTOP_MIN = 1200;

const fmtDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';

/**
 * Styling Studio (Super Admin): edit, rearrange, restyle and publish the real public pages.
 * Left: elements catalog and layers. Centre: the live page. Right: the inspector.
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
  const [leftTab, setLeftTab] = useState<'add' | 'layers'>('add');
  const [busy, setBusy] = useState<null | 'save' | 'publish' | 'discard' | 'reset' | 'version' | 'preview'>(null);
  const [picker, setPicker] = useState<null | 'image' | 'bg'>(null);
  const [cropOpen, setCropOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [confirm, setConfirm] = useState<null | 'publish' | 'reset' | 'discard'>(null);

  const present = useStudio((s) => s.present);
  const canUndo = useStudio((s) => s.past.length > 0);
  const canRedo = useStudio((s) => s.future.length > 0);
  const dirty = useStudio((s) => s.dirty);
  const selection = useStudio((s) => s.selection);
  const layers = useStudio((s) => s.layers);
  const device = useStudio((s) => s.device);
  const { init, commit, setSelection, setLayers, setDevice, markSaved } = useStudio.getState();

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const frameRef = useRef<EditorFrame | null>(null);
  const stylesRef = useRef<PageStyles>({});
  const initialStylesRef = useRef<PageStyles>({});
  const expectedRef = useRef<string | null>(null);
  const canvasWritten = useRef(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState({ w: 1000, h: 700 });

  const summary = pages.find((p) => p.slug === slug) || doc;

  /* ---------------------------------------------------------------- loading */

  const loadPage = useCallback(async (target: string) => {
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
      initialStylesRef.current = cleanStyles(d.draftRegion !== null ? d.draftStyles : d.publishedRegion !== null ? d.publishedStyles : {});
      canvasWritten.current = false;
      setSrcDoc(buildSrcDoc(d.before, region, d.after));
      setFrameKey((k) => k + 1);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Could not load this page.');
    }
  }, [setSelection]);

  useEffect(() => {
    void loadPage(slug);
  }, [slug, loadPage]);

  useEffect(() => () => frameRef.current?.dispose(), []);

  // Styles -> canvas (and keep the working copy in step after undo/redo)
  useEffect(() => {
    stylesRef.current = present.styles;
    frameRef.current?.applyCss(compileCss(present.styles, true));
  }, [present.styles]);

  /* ---------------------------------------------------------------- history */

  const commitFromFrame = useCallback(
    (coalesceKey?: string) => {
      const f = frameRef.current;
      if (!f) return;
      commit({ region: f.serialize(), styles: stylesRef.current }, coalesceKey);
    },
    [commit]
  );

  const undo = useCallback(() => {
    const f = frameRef.current;
    if (!f) return;
    f.finishEdit(); // a pending text edit becomes its own step first
    const snap = useStudio.getState().undo();
    if (snap) f.setRegion(snap.region);
  }, []);

  const redo = useCallback(() => {
    const f = frameRef.current;
    if (!f) return;
    f.finishEdit();
    const snap = useStudio.getState().redo();
    if (snap) f.setRegion(snap.region);
  }, []);

  /* ---------------------------------------------------------------- styling */

  const applyStyle = useCallback(
    (patch: StyleProps, coalesceKey: string, targetDevice?: Device, path?: string) => {
      const f = frameRef.current;
      if (!f) return;
      const before = useStudio.getState().present.region;
      const id = path ? f.ensureIdForPath(path) : f.ensureSelectedId();
      if (!id) return;
      const next = patchStyles(stylesRef.current, id, targetDevice || useStudio.getState().device, patch);
      stylesRef.current = next;
      const region = f.serialize();
      commit({ region: region === before ? before : region, styles: next }, coalesceKey);
    },
    [commit]
  );

  /* ---------------------------------------------------------------- save / publish */

  const applySummary = useCallback((s: VisualPageSummary) => {
    setPages((list) => list.map((p) => (p.slug === s.slug ? { ...p, ...s } : p)));
    setDoc((d) => (d && d.slug === s.slug ? { ...d, ...s } : d));
  }, []);

  const handleError = useCallback((e: unknown, title: string) => notify(title, (e as Error)?.message || 'Please try again.', 'error'), [notify]);

  const snapshot = useCallback(() => {
    frameRef.current?.finishEdit();
    return useStudio.getState().present;
  }, []);

  const saveDraft = useCallback(async () => {
    if (!frameRef.current || busy) return;
    const snap = snapshot();
    setBusy('save');
    try {
      const res = await visualPagesApi.saveDraft(slug, snap.region, snap.styles, expectedRef.current);
      expectedRef.current = res.draftUpdatedAt;
      markSaved(snap);
      applySummary(res);
      notify('Draft saved', 'Visitors still see the live version until you press Publish Live.', 'info');
    } catch (e) {
      handleError(e, 'Could not save the draft');
    } finally {
      setBusy(null);
    }
  }, [busy, slug, snapshot, markSaved, applySummary, notify, handleError]);

  const publish = useCallback(async () => {
    if (!frameRef.current) return;
    const snap = snapshot();
    setBusy('publish');
    try {
      const res = await visualPagesApi.publish(slug, snap.region, snap.styles, expectedRef.current);
      expectedRef.current = null;
      markSaved(snap);
      applySummary(res);
      notify('Published', `Version ${res.published?.version} of ${res.title} is now live on the website.`, 'success');
    } catch (e) {
      handleError(e, 'Could not publish');
    } finally {
      setBusy(null);
      setConfirm(null);
    }
  }, [slug, snapshot, markSaved, applySummary, notify, handleError]);

  const preview = useCallback(async () => {
    if (!frameRef.current) return;
    const snap = snapshot();
    const win = window.open('about:blank', '_blank'); // open now, so the browser does not block the pop-up
    setBusy('preview');
    try {
      const { url } = await visualPagesApi.preview(slug, snap.region, snap.styles);
      if (win) win.location.href = url;
      else window.location.assign(url);
    } catch (e) {
      win?.close();
      handleError(e, 'Could not open the preview');
    } finally {
      setBusy(null);
    }
  }, [slug, snapshot, handleError]);

  const discardDraft = useCallback(async () => {
    setBusy('discard');
    try {
      await visualPagesApi.discardDraft(slug);
      notify('Draft discarded', 'The studio now shows the live version of the page.', 'info');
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
      notify('Page reset', 'Visitors now see the original page. Your published versions are kept in Revision history.', 'info');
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
        stylesRef.current = cleanStyles(v.styles);
        commitFromFrame();
        setHistoryOpen(false);
        notify(`Version ${version} loaded`, 'Check it, then press Publish Live to roll back. Undo returns to your previous work.', 'info');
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
    // 1st load: the blank root-level canvas page -> write the editing document into it.
    // (A srcdoc iframe would resolve relative links against /admin/… before <base> applies.)
    if (!canvasWritten.current) {
      const d = iframe.contentDocument;
      if (!d) return;
      canvasWritten.current = true;
      d.open();
      d.write(srcDoc);
      d.close();
    } else if (frameRef.current) return; // later load events (images finished) — already running
    try {
      frameRef.current?.dispose();
      const f = new EditorFrame(iframe, {
        onChange: () => commitFromFrame(),
        onSelect: (sel) => setSelection(sel),
        onLayers: (l) => setLayers(l),
        resolveBlock: (id) => {
          const t = BLOCK_TEMPLATES.find((x) => x.id === id);
          if (!t) return null;
          const inst = instantiate(t);
          return { html: inst.html, styles: inst.styles, kind: t.kind, wrap: t.id !== 'section' };
        },
        addStyles: (st) => {
          stylesRef.current = { ...stylesRef.current, ...st };
        },
        cloneStyles: (pairs) => {
          const next = { ...stylesRef.current };
          for (const [from, to] of pairs) if (next[from]) next[to] = JSON.parse(JSON.stringify(next[from]));
          stylesRef.current = next;
        },
        onShortcut: (k) => {
          if (k === 'undo') actionsRef.current.undo();
          if (k === 'redo') actionsRef.current.redo();
          if (k === 'save') void actionsRef.current.saveDraft();
        },
        onNotice: (m) => notify('Note', m, 'info'),
      });
      frameRef.current = f;
      const styles = initialStylesRef.current;
      stylesRef.current = styles;
      init({ region: f.serialize(), styles });
      f.applyCss(compileCss(styles, true));
      setFrameReady(true);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'The studio could not start for this page.');
    }
  }

  // Keyboard shortcuts in the admin window (the canvas forwards its own)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (!(e.ctrlKey || e.metaKey)) return;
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

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  /* ---------------------------------------------------------------- viewport */

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setStage({ w: entry.contentRect.width, h: entry.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const frameW = device === 'desktop' ? Math.max(DESKTOP_MIN, Math.round(stage.w - 32)) : DEVICE_WIDTH[device];
  const scale = Math.min(1, (stage.w - 32) / frameW);
  const frameH = Math.max(400, (stage.h - 20) / scale);

  /* ---------------------------------------------------------------- actions */

  function switchPage(next: string) {
    if (next === slug) return;
    if (dirty && !window.confirm('You have unpublished changes on this page that are not saved. Leave without saving?')) return;
    setSlug(next);
  }

  function insertBlock(id: string) {
    const t = BLOCK_TEMPLATES.find((x) => x.id === id);
    const f = frameRef.current;
    if (!t || !f) return;
    const inst = instantiate(t);
    f.insertBlock({ html: inst.html, styles: inst.styles, kind: t.kind, wrap: t.id !== 'section' });
  }

  function onInspectorAction(a: InspectorAction) {
    const f = frameRef.current;
    if (!f) return;
    if (a === 'parent') f.selectParent();
    else if (a === 'up') f.moveSelected('up');
    else if (a === 'down') f.moveSelected('down');
    else if (a === 'dup') f.duplicateSelected();
    else if (a === 'del') f.deleteSelected();
    else if (a === 'replaceImage') setPicker('image');
    else if (a === 'pickBgImage') setPicker('bg');
    else if (a === 'cropImage') setCropOpen(true);
    else f.format(a);
  }

  function toggleLayerHidden(node: LayerNode, hidden: boolean) {
    applyStyle({ hidden: hidden ? '1' : '' }, `hide:${node.path}`, device, node.path);
  }

  const anchors = useMemo(() => (frameReady && frameRef.current ? frameRef.current.anchors() : []), [frameReady, present.region]); // eslint-disable-line react-hooks/exhaustive-deps

  const status = useMemo(() => {
    if (!frameReady) return { text: 'Loading…', detail: '', cls: 'bg-white/5 text-slate-400 ring-white/10' };
    if (dirty) return { text: 'Unpublished changes', detail: 'Not saved yet', cls: 'bg-amber-400/10 text-amber-300 ring-amber-400/30' };
    if (summary?.hasDraft) return { text: 'Draft', detail: `Saved ${fmtDate(summary.draftUpdatedAt)} · not live`, cls: 'bg-sky-400/10 text-sky-300 ring-sky-400/30' };
    return {
      text: 'Live',
      detail: summary?.published ? `Version ${summary.published.version} · ${fmtDate(summary.published.publishedAt)}` : 'Original page',
      cls: 'bg-emerald-400/10 text-emerald-300 ring-emerald-400/30',
    };
  }, [frameReady, dirty, summary]);

  const canPublish = frameReady && (dirty || Boolean(summary?.hasDraft));
  const stale = doc && (doc.draftStale || doc.publishedStale);
  const selectedNode = selection?.cmsId ? present.styles[selection.cmsId] : undefined;
  const topBtn =
    'inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-200 hover:border-cyan-400/50 hover:bg-cyan-400/10 disabled:opacity-35 disabled:hover:border-white/10 disabled:hover:bg-white/[0.04]';

  /* ---------------------------------------------------------------- render */

  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden bg-[#070B14] text-slate-200">
      {/* Top action bar */}
      <div className="z-10 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] bg-[#0B1220] px-3 py-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="hidden items-center gap-1.5 pr-1 text-[11px] font-bold uppercase tracking-[0.18em] text-cyan-300 xl:flex">
            <span className="h-2 w-2 rounded-full bg-cyan-400 shadow-[0_0_10px_2px_rgba(34,211,238,.6)]" /> Studio
          </span>
          <select
            value={slug}
            onChange={(e) => switchPage(e.target.value)}
            aria-label="Page to edit"
            className="rounded-lg border border-white/10 bg-[#0A1020] px-2.5 py-1.5 text-xs font-semibold text-slate-100 focus:border-cyan-400/70 focus:outline-none"
          >
            {(pages.length ? pages : [{ slug: 'home', title: 'Home' } as VisualPageSummary]).map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.title}
                {p.hasDraft ? ' • draft' : ''}
              </option>
            ))}
          </select>
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ${status.cls}`} title={status.detail}>
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            {status.text}
            {status.detail && <span className="hidden font-normal opacity-75 2xl:inline">· {status.detail}</span>}
          </span>
        </div>

        <div className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-[#0A1020] p-0.5" role="group" aria-label="Screen size">
          {(
            [
              ['desktop', Monitor, 'Desktop', 'Full width'],
              ['tablet', Tablet, 'Tablet', '768px'],
              ['mobile', Smartphone, 'Mobile', '375px'],
            ] as const
          ).map(([d, Icon, label, size]) => (
            <button
              key={d}
              type="button"
              onClick={() => setDevice(d)}
              aria-pressed={device === d}
              title={`${label} (${size})`}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                device === d ? 'bg-cyan-400/15 text-cyan-200 ring-1 ring-cyan-400/40' : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden md:inline">{label}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)" aria-label="Undo" className={`${topBtn} px-2`}>
            <Undo2 className="h-4 w-4" />
          </button>
          <button type="button" onClick={redo} disabled={!canRedo} title="Redo (Ctrl+Y)" aria-label="Redo" className={`${topBtn} px-2`}>
            <Redo2 className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => setHistoryOpen(true)} title="Revision history & rollback" className={topBtn}>
            <History className="h-3.5 w-3.5" /> <span className="hidden lg:inline">History</span>
          </button>
          <button type="button" onClick={() => void preview()} disabled={!frameReady || busy !== null} title="Preview in a new tab (with the site's scripts running)" className={topBtn}>
            {busy === 'preview' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Eye className="h-3.5 w-3.5" />} <span className="hidden lg:inline">Preview</span>
          </button>
          <button type="button" onClick={() => void saveDraft()} disabled={!frameReady || !dirty || busy !== null} title="Save draft (Ctrl+S): not visible to visitors" className={topBtn}>
            {busy === 'save' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save draft
          </button>
          <button
            type="button"
            onClick={() => setConfirm('publish')}
            disabled={!canPublish || busy !== null}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-400 to-sky-500 px-3 py-1.5 text-[11.5px] font-bold text-slate-950 shadow-[0_0_18px_rgba(34,211,238,.35)] hover:from-cyan-300 hover:to-sky-400 disabled:opacity-35 disabled:shadow-none"
          >
            {busy === 'publish' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Rocket className="h-3.5 w-3.5" />} Publish Live
          </button>
        </div>
      </div>

      {stale && (
        <div className="flex shrink-0 items-start gap-2 border-b border-amber-400/20 bg-amber-400/10 px-4 py-2 text-[11px] text-amber-200">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            The original page file was updated by a developer after this page was edited here. Visitors still see your edited version. To bring in the developer's update, use{' '}
            <strong>Reset to original</strong> in History (your versions stay in History).
          </span>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        {/* Left sidebar */}
        <aside className="flex w-64 shrink-0 flex-col border-r border-white/[0.07] bg-[#0B1220]" aria-label="Elements and layers">
          <div className="flex gap-1 border-b border-white/[0.07] p-1.5">
            {(
              [
                ['add', Plus, 'Add elements'],
                ['layers', Layers, 'Layers'],
              ] as const
            ).map(([id, Icon, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setLeftTab(id)}
                aria-pressed={leftTab === id}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-[11px] font-semibold ${
                  leftTab === id ? 'bg-cyan-400/15 text-cyan-200 ring-1 ring-cyan-400/40' : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {label}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {leftTab === 'add' ? (
              <ElementsPanel disabled={!frameReady} onInsert={insertBlock} onDragKind={(k) => frameRef.current?.setDragKind(k)} />
            ) : (
              <LayersPanel
                layers={layers}
                selectedPath={selection?.path || null}
                styles={present.styles}
                device={device}
                onSelect={(p) => frameRef.current?.selectPath(p)}
                onHover={(p) => frameRef.current?.hoverPath(p)}
                onToggleHidden={toggleLayerHidden}
                onDelete={(p) => {
                  frameRef.current?.selectPath(p, false);
                  frameRef.current?.deleteSelected();
                }}
                onReorder={(from, to) => frameRef.current?.moveSectionTo(from, to)}
              />
            )}
          </div>
        </aside>

        {/* Canvas */}
        <div
          ref={stageRef}
          className="relative min-w-0 flex-1 overflow-hidden"
          style={{ backgroundImage: 'radial-gradient(rgba(148,163,184,.12) 1px, transparent 1px)', backgroundSize: '18px 18px' }}
        >
          {loadError ? (
            <div className="flex h-full items-center justify-center p-8">
              <div className="max-w-md space-y-3 rounded-2xl border border-rose-400/30 bg-[#0B1220] p-6 text-center">
                <p className="text-sm font-semibold text-slate-100">Could not open this page</p>
                <p className="text-xs text-slate-400">{loadError}</p>
                <button type="button" onClick={() => void loadPage(slug)} className={topBtn}>
                  <RefreshCw className="h-3.5 w-3.5" /> Try again
                </button>
              </div>
            </div>
          ) : (
            <div className="flex h-full justify-center overflow-hidden pt-2.5">
              <div style={{ width: frameW * scale, height: frameH * scale }} className="relative shrink-0">
                {srcDoc && (
                  <iframe
                    key={frameKey}
                    ref={iframeRef}
                    title={`Editing ${summary?.title || 'page'}`}
                    src="/studio-canvas.html"
                    onLoad={onFrameLoad}
                    style={{ width: frameW, height: frameH, transform: `scale(${scale})`, transformOrigin: 'top left' }}
                    className={`absolute left-0 top-0 rounded-t-xl bg-white shadow-[0_0_0_1px_rgba(34,211,238,.25),0_30px_80px_rgba(0,0,0,.6)] ${frameReady ? '' : 'opacity-0'}`}
                  />
                )}
                {!frameReady && (
                  <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-400">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin text-cyan-400" /> Opening page…
                  </div>
                )}
              </div>
            </div>
          )}
          <span className="pointer-events-none absolute bottom-2 left-3 rounded bg-black/40 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
            {frameW}px · {Math.round(scale * 100)}%
          </span>
        </div>

        {/* Inspector */}
        <aside className="hidden w-[300px] shrink-0 flex-col overflow-y-auto border-l border-white/[0.07] bg-[#0B1220] lg:flex" aria-label="Inspector">
          <InspectorPanel
            selection={selection}
            node={selectedNode}
            device={device}
            anchors={anchors}
            onStyle={(patch, key) => applyStyle(patch, key)}
            onAction={onInspectorAction}
            onSelectPath={(p) => frameRef.current?.selectPath(p)}
            onSetAlt={(alt) => frameRef.current?.setSelectedAlt(alt)}
            onSetLink={(href, newTab) => frameRef.current?.setSelectedLink(href, newTab)}
            onSetAnchor={(id) => frameRef.current?.setSelectedAnchor(id) ?? null}
            onToggleHidden={(d, hidden) => applyStyle({ hidden: hidden ? '1' : '' }, `hide:${selection?.path}:${d}`, d)}
          />
        </aside>
      </div>

      {/* Revision history drawer */}
      {historyOpen && (
        <div className="fixed inset-0 z-[70] flex justify-end bg-black/60" onMouseDown={() => setHistoryOpen(false)}>
          <div className="flex h-full w-full max-w-sm flex-col border-l border-white/10 bg-[#0B1220] text-slate-200 shadow-2xl" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Revision history">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <History className="h-4 w-4 text-cyan-400" /> Revision history · {summary?.title}
              </h2>
              <button type="button" onClick={() => setHistoryOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto p-4 text-xs">
              <div className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 p-3">
                <p className="font-semibold text-emerald-200">Live now</p>
                <p className="text-emerald-300/80">
                  {summary?.published ? `Version ${summary.published.version} · ${fmtDate(summary.published.publishedAt)} · ${summary.published.publishedBy}` : 'The original page (no published edits)'}
                </p>
              </div>
              {summary?.hasDraft && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-400/30 bg-sky-400/10 p-3">
                  <div>
                    <p className="font-semibold text-sky-200">Saved draft</p>
                    <p className="text-sky-300/80">
                      {fmtDate(summary.draftUpdatedAt)} · {summary.draftUpdatedBy}
                    </p>
                  </div>
                  <button type="button" onClick={() => setConfirm('discard')} className={topBtn}>
                    Discard
                  </button>
                </div>
              )}
              <p className="pt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Earlier published versions</p>
              {summary?.history?.length ? (
                summary.history.map((h) => (
                  <div key={h.version} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                    <div>
                      <p className="font-semibold text-slate-100">Version {h.version}</p>
                      <p className="text-slate-400">
                        {fmtDate(h.publishedAt)} · {h.publishedBy}
                      </p>
                    </div>
                    <button type="button" disabled={busy === 'version'} onClick={() => void loadVersion(h.version)} className={topBtn}>
                      Load
                    </button>
                  </div>
                ))
              ) : (
                <p className="text-slate-500">No earlier versions yet. Each time you publish, the previous version is kept here (last 10).</p>
              )}
              <p className="pt-2 text-[10.5px] text-slate-500">Every publish and reset is also recorded in Audit Logs with who did it and when.</p>
            </div>
            <div className="border-t border-white/[0.07] p-4">
              <button
                type="button"
                disabled={!summary?.published && !summary?.hasDraft}
                onClick={() => setConfirm('reset')}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-400/30 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/10 disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset to original page
              </button>
            </div>
          </div>
        </div>
      )}

      {summary && (
        <a
          href={summary.path}
          target="_blank"
          rel="noopener noreferrer"
          className="absolute bottom-3 right-[316px] z-10 hidden items-center gap-1 rounded-lg border border-white/10 bg-[#0B1220]/90 px-2 py-1 text-[10.5px] font-semibold text-slate-400 hover:text-cyan-200 lg:inline-flex"
        >
          <ExternalLink className="h-3 w-3" /> Live page
        </a>
      )}

      <MediaPickerModal
        open={picker !== null}
        onClose={() => setPicker(null)}
        onPick={(url) => {
          if (picker === 'bg') {
            if (isValid('bg-image', url)) applyStyle({ 'bg-image': url, 'bg-gradient': '' }, `bgimg:${Date.now()}`);
            else notify('This image cannot be used as a background', 'Choose an image from the Media Library.', 'error');
          } else frameRef.current?.replaceSelectedImage(url);
          setPicker(null);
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
        title={`Publish ${summary?.title || 'this page'} live?`}
        description="Visitors will see these changes on the website right away."
        warningItems={['The current live version is kept in Revision history, so you can roll back.', 'Check Tablet and Mobile before publishing.']}
        confirmLabel="Publish Live"
        busy={busy === 'publish'}
        onCancel={() => setConfirm(null)}
        onConfirm={() => void publish()}
      />
      <ConfirmModal
        open={confirm === 'discard'}
        title="Discard the saved draft?"
        description="The studio goes back to the version visitors see now. This cannot be undone."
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
        warningItems={['Your published versions stay in Revision history.', 'Any unsaved changes and the saved draft are removed.']}
        confirmLabel="Reset page"
        destructive
        busy={busy === 'reset'}
        onCancel={() => setConfirm(null)}
        onConfirm={() => void resetToOriginal()}
      />
    </div>
  );
}
