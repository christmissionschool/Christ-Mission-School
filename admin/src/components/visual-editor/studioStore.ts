/**
 * Styling Studio state (Zustand).
 *
 * A snapshot is { region, styles }: the page's editable HTML and its style map. Every change (text edit, move,
 * insert, style change) commits a snapshot. Rapid changes to the same control (dragging a slider, typing a
 * value) are merged into one undo step with a coalesce key.
 */
import { create } from 'zustand';
import type { Device, PageStyles } from './styleSchema';
import type { FrameSelection, LayerNode } from './editorFrame';

export interface Snapshot {
  region: string;
  styles: PageStyles;
}

const HISTORY_MAX = 80;
const COALESCE_MS = 900;

interface StudioState {
  present: Snapshot;
  past: Snapshot[];
  future: Snapshot[];
  baseline: { region: string; stylesJson: string };
  dirty: boolean;
  lastKey: string | null;
  lastAt: number;
  selection: FrameSelection | null;
  layers: LayerNode[];
  device: Device;

  init: (s: Snapshot) => void;
  commit: (s: Snapshot, coalesceKey?: string) => void;
  undo: () => Snapshot | null;
  redo: () => Snapshot | null;
  markSaved: (s?: Snapshot) => void;
  setSelection: (s: FrameSelection | null) => void;
  setLayers: (l: LayerNode[]) => void;
  setDevice: (d: Device) => void;
}

const isDirty = (s: Snapshot, b: { region: string; stylesJson: string }) => s.region !== b.region || JSON.stringify(s.styles) !== b.stylesJson;

export const useStudio = create<StudioState>((set, get) => ({
  present: { region: '', styles: {} },
  past: [],
  future: [],
  baseline: { region: '', stylesJson: '{}' },
  dirty: false,
  lastKey: null,
  lastAt: 0,
  selection: null,
  layers: [],
  device: 'desktop',

  init: (s) =>
    set({
      present: s,
      past: [],
      future: [],
      baseline: { region: s.region, stylesJson: JSON.stringify(s.styles) },
      dirty: false,
      lastKey: null,
      lastAt: 0,
      selection: null,
    }),

  commit: (s, coalesceKey) => {
    const st = get();
    if (s.region === st.present.region && JSON.stringify(s.styles) === JSON.stringify(st.present.styles)) return;
    const now = Date.now();
    const merge = Boolean(coalesceKey && coalesceKey === st.lastKey && now - st.lastAt < COALESCE_MS && st.past.length);
    set({
      past: merge ? st.past : [...st.past, st.present].slice(-HISTORY_MAX),
      present: s,
      future: [],
      dirty: isDirty(s, st.baseline),
      lastKey: coalesceKey || null,
      lastAt: now,
    });
  },

  undo: () => {
    const st = get();
    if (!st.past.length) return null;
    const prev = st.past[st.past.length - 1];
    set({ past: st.past.slice(0, -1), present: prev, future: [st.present, ...st.future], dirty: isDirty(prev, st.baseline), lastKey: null });
    return prev;
  },

  redo: () => {
    const st = get();
    if (!st.future.length) return null;
    const [next, ...rest] = st.future;
    set({ past: [...st.past, st.present].slice(-HISTORY_MAX), present: next, future: rest, dirty: isDirty(next, st.baseline), lastKey: null });
    return next;
  },

  markSaved: (s) => {
    const snap = s || get().present;
    const baseline = { region: snap.region, stylesJson: JSON.stringify(snap.styles) };
    set({ baseline, dirty: isDirty(get().present, baseline), lastKey: null });
  },

  setSelection: (selection) => set({ selection }),
  setLayers: (layers) => set({ layers }),
  setDevice: (device) => set({ device }),
}));
