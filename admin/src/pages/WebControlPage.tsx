import { useCallback, useEffect, useState } from 'react';
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, verticalListSortingStrategy } from '@dnd-kit/sortable';
import {
  Check,
  Code2,
  Copy,
  Film,
  Image as ImageIcon,
  Layers,
  Monitor,
  Plus,
  Redo2,
  Rocket,
  Save,
  Smartphone,
  Tablet,
  Undo2,
  X,
} from 'lucide-react';
import { mediaApi, newsApi, pagesApi } from '../services/api';
import type {
  MediaAsset,
  NewsPost,
  PageBlock,
  PageBlockStyle,
  PageBlockType,
  PageDocument,
  PageSlug,
  ViewportDevice,
} from '../types';
import { useToast } from '../context/ToastContext';
import { BLOCK_CATALOG, createBlockInstance } from '../components/web-control/blockCatalog';
import { CanvasBlockRenderer } from '../components/web-control/CanvasBlockRenderer';
import { InspectorPanel } from '../components/web-control/InspectorPanel';
import { copyText } from '../lib/clipboard';

const PAGE_OPTIONS: Array<{ slug: PageSlug; label: string }> = [
  { slug: 'home', label: 'Home' },
  { slug: 'about-us', label: 'About Us' },
  { slug: 'academics', label: 'Academics' },
  { slug: 'admissions', label: 'Admissions' },
  { slug: 'gallery', label: 'Gallery' },
  { slug: 'contact', label: 'Contact' },
];

const DEVICE_WIDTH: Record<ViewportDevice, string> = {
  desktop: 'max-w-[1040px]',
  tablet: 'max-w-[768px]',
  mobile: 'max-w-[390px]',
};

function PaletteBlockButton({
  type,
  label,
  description,
  onClickAdd,
}: {
  type: PageBlockType;
  label: string;
  description: string;
  onClickAdd: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `palette-${type}`,
    data: { fromPalette: true, blockType: type },
  });

  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={onClickAdd}
      className={`group rounded-xl border border-slate-200 bg-white p-2.5 cursor-grab active:cursor-grabbing hover:border-[#1E3A5F] hover:shadow-xs transition ${
        isDragging ? 'opacity-50 ring-2 ring-blue-500 z-50' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-900 group-hover:text-[#1E3A5F]">{label}</p>
        <span className="rounded-md bg-slate-100 p-1 text-slate-500 group-hover:bg-[#1E3A5F] group-hover:text-white transition">
          <Plus className="h-3 w-3" />
        </span>
      </div>
      <p className="mt-0.5 text-[11px] text-slate-500 leading-snug">{description}</p>
    </div>
  );
}

export function WebControlPage() {
  const { notify } = useToast();

  const [pagesMap, setPagesMap] = useState<Record<PageSlug, PageDocument> | null>(null);
  const [loadError, setLoadError] = useState('');
  const [activeSlug, setActiveSlug] = useState<PageSlug>('home');
  const [history, setHistory] = useState<{
    past: PageBlock[][];
    present: PageBlock[];
    future: PageBlock[][];
  }>({ past: [], present: [], future: [] });
  const blocks = history.present;
  const historyPast = history.past;
  const historyFuture = history.future;
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [device, setDevice] = useState<ViewportDevice>('desktop');
  const [leftTab, setLeftTab] = useState<'blocks' | 'media'>('blocks');
  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>([]);
  const [liveNews, setLiveNews] = useState<NewsPost[]>([]);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [jsonModalOpen, setJsonModalOpen] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const { setNodeRef: setCanvasDropRef, isOver: isCanvasOver } = useDroppable({
    id: 'canvas-dropzone',
  });

  const loadStudio = useCallback(() => {
    setLoadError('');
    Promise.all([pagesApi.list(), mediaApi.list(), newsApi.list()])
      .then(([pages, media, news]) => {
        setPagesMap(pages);
        setMediaAssets(media);
        setLiveNews(news);
        const initial = pages.home?.blocks || [];
        setHistory({ past: [], present: initial, future: [] });
        setSelectedId(initial[0]?.id || null);
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : 'Could not load Web Control Studio.';
        setLoadError(msg);
        notify('Could not load pages', msg, 'error');
      });
  }, [notify]);

  useEffect(() => {
    loadStudio();
  }, [loadStudio]);

  const currentDoc = pagesMap?.[activeSlug] || null;
  const selectedBlock = blocks.find((b) => b.id === selectedId) || null;

  const commitBlocks = useCallback((updater: (prev: PageBlock[]) => PageBlock[]) => {
    setHistory((h) => ({
      past: [...h.past.slice(-24), h.present],
      present: updater(h.present),
      future: [],
    }));
    setDirty(true);
  }, []);

  const undo = useCallback(() => {
    setHistory((h) => {
      if (h.past.length === 0) return h;
      const previous = h.past[h.past.length - 1];
      return {
        past: h.past.slice(0, -1),
        present: previous,
        future: [h.present, ...h.future],
      };
    });
    setDirty(true);
  }, []);

  const redo = useCallback(() => {
    setHistory((h) => {
      if (h.future.length === 0) return h;
      const [next, ...rest] = h.future;
      return {
        past: [...h.past, h.present],
        present: next,
        future: rest,
      };
    });
    setDirty(true);
  }, []);

  // Keyboard shortcuts Ctrl+Z / Ctrl+Y (skip when typing inside an input/textarea/contentEditable)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (e.shiftKey) {
          e.preventDefault();
          redo();
        } else {
          e.preventDefault();
          undo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  function handleSwitchPage(slug: PageSlug) {
    if (!pagesMap || slug === activeSlug) return;
    if (dirty && !window.confirm('You have unsaved changes on this page. Discard them and switch pages?')) {
      return;
    }
    setActiveSlug(slug);
    const nextBlocks = pagesMap[slug]?.blocks || [];
    setHistory({ past: [], present: nextBlocks, future: [] });
    setSelectedId(nextBlocks[0]?.id || null);
    setDirty(false);
  }

  function handleAddBlock(type: PageBlockType, customImage?: string) {
    const instance = createBlockInstance(type, customImage);
    commitBlocks((prev) => [...prev, instance]);
    setSelectedId(instance.id);
  }

  function handleApplyMediaFromSidebar(asset: MediaAsset) {
    if (selectedBlock && 'imageUrl' in selectedBlock.content) {
      handleUpdateContent(selectedBlock.id, {
        imageUrl: asset.type === 'video' ? asset.thumbnailUrl : asset.url,
        ...(asset.type === 'video' && 'videoUrl' in selectedBlock.content
          ? { videoUrl: asset.embedUrl || asset.url }
          : {}),
      });
      notify('Media applied', `Updated "${selectedBlock.name}" with ${asset.title}.`, 'success');
    } else {
      const blk = createBlockInstance('image-text', asset.type === 'video' ? asset.thumbnailUrl : asset.url);
      blk.name = asset.title;
      blk.content.heading = asset.title;
      blk.content.body = asset.caption || 'Featured visual from Christ Mission School Media Library.';
      if (asset.type === 'video') {
        blk.content.videoUrl = asset.embedUrl || asset.url;
      }
      commitBlocks((prev) => [...prev, blk]);
      setSelectedId(blk.id);
      notify('Section added', `Inserted "${asset.title}" onto ${currentDoc?.title} canvas.`, 'success');
    }
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over) return;

    const data = active.data.current as { fromPalette?: boolean; blockType?: PageBlockType } | undefined;
    if (data?.fromPalette && data.blockType) {
      const instance = createBlockInstance(data.blockType);
      commitBlocks((prev) => {
        const overIdx = prev.findIndex((b) => b.id === over.id);
        if (overIdx === -1) return [...prev, instance];
        const copy = [...prev];
        copy.splice(overIdx, 0, instance);
        return copy;
      });
      setSelectedId(instance.id);
      return;
    }

    if (active.id !== over.id) {
      commitBlocks((prev) => {
        const oldIdx = prev.findIndex((b) => b.id === active.id);
        const newIdx = prev.findIndex((b) => b.id === over.id);
        if (oldIdx === -1 || newIdx === -1) return prev;
        return arrayMove(prev, oldIdx, newIdx);
      });
    }
  }

  function handleUpdateBlock(id: string, patch: Partial<PageBlock>) {
    commitBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  }

  function handleUpdateContent(id: string, contentPatch: Record<string, unknown>) {
    commitBlocks((prev) =>
      prev.map((b) => (b.id === id ? { ...b, content: { ...b.content, ...contentPatch } } : b))
    );
  }

  function handleUpdateStyle(id: string, stylePatch: Partial<PageBlockStyle>) {
    commitBlocks((prev) =>
      prev.map((b) => (b.id === id ? { ...b, style: { ...b.style, ...stylePatch } } : b))
    );
  }

  function handleMoveBlock(id: string, direction: 'up' | 'down') {
    commitBlocks((prev) => {
      const idx = prev.findIndex((b) => b.id === id);
      if (idx === -1) return prev;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      return arrayMove(prev, idx, targetIdx);
    });
  }

  function handleDuplicateBlock(block: PageBlock) {
    const clone: PageBlock = {
      ...JSON.parse(JSON.stringify(block)),
      id: `blk-${block.type}-${Date.now()}`,
      name: `${block.name} (Copy)`,
    };
    commitBlocks((prev) => {
      const idx = prev.findIndex((b) => b.id === block.id);
      const copy = [...prev];
      copy.splice(idx + 1, 0, clone);
      return copy;
    });
    setSelectedId(clone.id);
  }

  function handleDeleteBlock(id: string) {
    commitBlocks((prev) => prev.filter((b) => b.id !== id));
    if (selectedId === id) setSelectedId(null);
  }

  async function handleSaveDraft() {
    if (!currentDoc) return;
    setSaving(true);
    try {
      const updated = await pagesApi.saveDraft(activeSlug, { ...currentDoc, blocks });
      setPagesMap((prev) => (prev ? { ...prev, [activeSlug]: updated } : prev));
      setDirty(false);
      notify('Draft saved', `${updated.title} page JSON schema saved as draft.`, 'info');
    } catch (err) {
      notify('Save failed', err instanceof Error ? err.message : 'Could not save draft.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handlePublishLive() {
    if (!currentDoc) return;
    setPublishing(true);
    try {
      const updated = await pagesApi.publish(activeSlug, { ...currentDoc, blocks });
      setPagesMap((prev) => (prev ? { ...prev, [activeSlug]: updated } : prev));
      setDirty(false);
      notify(
        'Published Live!',
        `${updated.title} layout is now live on the Christ Mission School website.`,
        'success'
      );
    } catch (err) {
      notify('Publish failed', err instanceof Error ? err.message : 'Could not publish page.', 'error');
    } finally {
      setPublishing(false);
    }
  }

  if (loadError) {
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        <div className="max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm space-y-3">
          <p className="text-sm font-semibold text-slate-900">Could not load Web Control Studio</p>
          <p className="text-xs text-slate-500">{loadError}</p>
          <button
            type="button"
            onClick={loadStudio}
            className="rounded-xl bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#142845]"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const pageSchemaJson = JSON.stringify(
    {
      slug: activeSlug,
      title: currentDoc?.title,
      status: currentDoc?.status,
      blocks,
    },
    null,
    2
  );

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden bg-slate-100">
      {/* Studio Top Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5 shrink-0 z-10">
        {/* Left: Page Selector & Status */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Page:
            </span>
            <select
              value={activeSlug}
              onChange={(e) => handleSwitchPage(e.target.value as PageSlug)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[#1E3A5F] focus:border-[#1E3A5F] focus:outline-none"
              aria-label="Select website page"
            >
              {PAGE_OPTIONS.map((p) => (
                <option key={p.slug} value={p.slug}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div className="hidden md:flex items-center gap-2 text-[11px] text-slate-500">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${
                dirty
                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                  : currentDoc?.status === 'Published'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-slate-100 text-slate-600'
              }`}
            >
              {dirty ? 'Unsaved changes' : currentDoc?.status || 'Draft'}
            </span>
            {currentDoc?.lastSavedAt && (
              <span>
                Saved{' '}
                {new Date(currentDoc.lastSavedAt).toLocaleTimeString('en-IN', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            )}
          </div>
        </div>

        {/* Center: Viewport Switcher & Undo/Redo */}
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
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
                title={label}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                  device === d
                    ? 'bg-[#1E3A5F] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">{label}</span>
              </button>
            ))}
          </div>

          <div className="h-5 w-px bg-slate-200 mx-1" />

          <button
            type="button"
            disabled={historyPast.length === 0}
            onClick={undo}
            title="Undo (Ctrl+Z)"
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-35"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={historyFuture.length === 0}
            onClick={redo}
            title="Redo (Ctrl+Y)"
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-35"
          >
            <Redo2 className="h-4 w-4" />
          </button>
        </div>

        {/* Right: JSON Schema, Save Draft, Publish Live */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setJsonModalOpen(true)}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            title="Inspect Page JSON Schema"
          >
            <Code2 className="h-3.5 w-3.5" />
            JSON
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveDraft}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5 text-[#1E3A5F]" />
            {saving ? 'Saving…' : 'Save Draft'}
          </button>
          <button
            type="button"
            disabled={publishing}
            onClick={handlePublishLive}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#142845] shadow-xs disabled:opacity-50"
          >
            <Rocket className="h-3.5 w-3.5 text-[#D4AF37]" />
            {publishing ? 'Publishing…' : 'Publish Live'}
          </button>
        </div>
      </div>

      {/* 3-Panel Canva-Style Workspace */}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <div className="flex flex-1 min-h-0 overflow-hidden">
          {/* PANEL 1: Left Elements & Media Panel */}
          <aside className="flex h-full w-64 xl:w-72 shrink-0 flex-col border-r border-slate-200 bg-white">
            <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50 p-1.5 gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setLeftTab('blocks')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                  leftTab === 'blocks'
                    ? 'bg-white text-[#1E3A5F] shadow-xs border border-slate-200'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                School Blocks
              </button>
              <button
                type="button"
                onClick={() => setLeftTab('media')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                  leftTab === 'media'
                    ? 'bg-white text-[#1E3A5F] shadow-xs border border-slate-200'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                Media Library
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {leftTab === 'blocks' ? (
                <>
                  <p className="text-[11px] text-slate-500 px-1">
                    Drag any block onto the canvas or click to insert.
                  </p>
                  {BLOCK_CATALOG.map((item) => (
                    <PaletteBlockButton
                      key={item.type}
                      type={item.type}
                      label={item.label}
                      description={item.description}
                      onClickAdd={() => handleAddBlock(item.type)}
                    />
                  ))}
                </>
              ) : (
                <>
                  <p className="text-[11px] text-slate-500 px-1">
                    Click any Media Manager asset to place into the selected section or append a showcase block.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {mediaAssets.map((asset) => (
                      <button
                        key={asset.id}
                        type="button"
                        onClick={() => handleApplyMediaFromSidebar(asset)}
                        className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50 text-left hover:border-[#1E3A5F] transition"
                      >
                        <img
                          src={asset.thumbnailUrl}
                          alt={asset.altText}
                          className="h-20 w-full object-cover group-hover:scale-105 transition"
                        />
                        {asset.type === 'video' && (
                          <span className="absolute top-1.5 right-1.5 rounded-md bg-slate-900/80 px-1.5 py-0.5 text-[9px] font-bold text-white flex items-center gap-0.5">
                            <Film className="h-2.5 w-2.5" /> VID
                          </span>
                        )}
                        <p className="p-1.5 text-[10px] font-medium text-slate-700 truncate">
                          {asset.title}
                        </p>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </aside>

          {/* PANEL 2: Center Interactive WYSIWYG Canvas */}
          <div
            onClick={() => setSelectedId(null)}
            className="flex-1 overflow-y-auto p-6 sm:p-10 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:18px_18px]"
          >
            <div
              ref={setCanvasDropRef}
              className={`mx-auto w-full ${DEVICE_WIDTH[device]} transition-all duration-300 rounded-2xl bg-white shadow-xl border ${
                isCanvasOver ? 'border-blue-500 ring-4 ring-blue-500/20' : 'border-slate-200'
              } min-h-[620px] overflow-hidden`}
            >
              {/* Simulated School Website Browser Bar */}
              <div className="flex items-center justify-between border-b border-slate-200 bg-[#1E3A5F] px-4 py-2.5 text-white">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-300" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  <span className="ml-2 rounded-md bg-white/10 px-2.5 py-0.5 text-[11px] font-mono text-white/85">
                    christmissionschool.com{currentDoc?.route || '/index.html'}
                  </span>
                </div>
                <span className="text-[11px] text-[#F6DF8F] font-medium">
                  Double-click any text to edit inline
                </span>
              </div>

              <div className="p-5 sm:p-7 space-y-4">
                {blocks.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 py-24 px-6 text-center">
                    <Layers className="h-10 w-10 text-slate-300" />
                    <h3 className="mt-3 text-base font-semibold text-slate-800">
                      This page canvas is empty
                    </h3>
                    <p className="mt-1 text-xs text-slate-500 max-w-sm">
                      Drag or click any school section from the left panel to start designing{' '}
                      <strong>{currentDoc?.title}</strong>.
                    </p>
                  </div>
                ) : (
                  <SortableContext
                    items={blocks.map((b) => b.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    {blocks.map((block, idx) => (
                      <CanvasBlockRenderer
                        key={block.id}
                        block={block}
                        index={idx}
                        total={blocks.length}
                        selected={selectedId === block.id}
                        device={device}
                        liveNews={liveNews}
                        onSelect={() => setSelectedId(block.id)}
                        onUpdateContent={(patch) => handleUpdateContent(block.id, patch)}
                        onMove={(dir) => handleMoveBlock(block.id, dir)}
                        onDuplicate={() => handleDuplicateBlock(block)}
                        onToggleHidden={() =>
                          handleUpdateBlock(block.id, { hidden: !block.hidden })
                        }
                        onDelete={() => handleDeleteBlock(block.id)}
                      />
                    ))}
                  </SortableContext>
                )}
              </div>
            </div>
          </div>

          {/* PANEL 3: Right Inspector Panel */}
          <InspectorPanel
            blocks={blocks}
            selectedBlock={selectedBlock}
            mediaAssets={mediaAssets}
            onSelectBlock={(id) => setSelectedId(id)}
            onUpdateBlock={handleUpdateBlock}
            onUpdateContent={handleUpdateContent}
            onUpdateStyle={handleUpdateStyle}
            onMoveBlock={handleMoveBlock}
          />
        </div>
      </DndContext>

      {/* JSON Schema Preview Modal */}
      {jsonModalOpen && (
        <div className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px]">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-[#1E3A5F] text-white">
              <h3 className="text-sm font-semibold">
                Structured Page JSON Schema — {currentDoc?.title}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void copyText(pageSchemaJson);
                    setCopiedJson(true);
                    setTimeout(() => setCopiedJson(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-xs font-medium hover:bg-white/25"
                >
                  {copiedJson ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedJson ? 'Copied' : 'Copy JSON'}
                </button>
                <button
                  type="button"
                  onClick={() => setJsonModalOpen(false)}
                  className="rounded-lg p-1 text-white/80 hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <pre className="max-h-[65vh] overflow-auto bg-slate-950 p-5 text-[11px] leading-relaxed text-emerald-300 font-mono">
              {pageSchemaJson}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
