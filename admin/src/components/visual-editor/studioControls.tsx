/** Small dark-theme controls for the Styling Studio inspector. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, RotateCcw } from 'lucide-react';

export const ui = {
  input:
    'w-full rounded-lg border border-white/10 bg-[#0A1020] px-2 py-1.5 text-[11.5px] text-slate-100 placeholder:text-slate-500 focus:border-cyan-400/70 focus:outline-none focus:ring-1 focus:ring-cyan-400/40',
  label: 'text-[10.5px] font-medium text-slate-400',
  btn: 'inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-cyan-400/50 hover:bg-cyan-400/10 disabled:opacity-40',
};

export function Group({ title, children, defaultOpen = true, right }: { title: string; children: ReactNode; defaultOpen?: boolean; right?: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border-b border-white/[0.06]">
      <div className="flex items-center justify-between px-3.5 py-2.5">
        <button type="button" onClick={() => setOpen((o) => !o)} className="flex flex-1 items-center gap-1.5 text-left">
          <ChevronDown className={`h-3.5 w-3.5 text-slate-500 transition ${open ? '' : '-rotate-90'}`} />
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-300">{title}</span>
        </button>
        {right}
      </div>
      {open && <div className="space-y-2.5 px-3.5 pb-3.5">{children}</div>}
    </section>
  );
}

/** A labelled field with an "overridden on this device" marker and a reset button. */
export function Field({
  label,
  overridden,
  onReset,
  children,
  hint,
}: {
  label: string;
  overridden?: boolean;
  onReset?: () => void;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className={`${ui.label} flex items-center gap-1`} title={hint}>
          {overridden && <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" aria-label="Set on this screen size" />}
          {label}
        </span>
        {overridden && onReset && (
          <button type="button" onClick={onReset} title="Reset to inherited value" className="rounded p-0.5 text-slate-500 hover:bg-white/10 hover:text-slate-200">
            <RotateCcw className="h-3 w-3" />
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

/** Text input that commits valid values while typing (via `parse`) and resyncs when the outside value changes. */
export function SmartInput({
  value,
  placeholder,
  parse,
  onCommit,
  className = '',
  ariaLabel,
}: {
  value: string;
  placeholder?: string;
  parse: (raw: string) => string | null;
  onCommit: (v: string) => void;
  className?: string;
  ariaLabel?: string;
}) {
  const [text, setText] = useState(value);
  const [bad, setBad] = useState(false);
  // While the field has focus, what the person types wins: live commits come back as `value` ("2" -> "2px")
  // and must not be written into the field mid-typing. Outside changes (undo, another element) apply otherwise.
  const focused = useRef(false);
  useEffect(() => {
    if (focused.current) return;
    setText(value);
    setBad(false);
  }, [value]);
  const commit = (raw: string, final: boolean) => {
    const v = parse(raw);
    if (v === null) {
      setBad(final);
      return;
    }
    setBad(false);
    if (final) setText(v); // tidy the text once typing is done ("22" -> "22px")
    if (v !== value) onCommit(v);
  };
  return (
    <input
      value={text}
      aria-label={ariaLabel}
      placeholder={placeholder}
      onChange={(e) => {
        setText(e.target.value);
        commit(e.target.value, false);
      }}
      onFocus={() => {
        focused.current = true;
      }}
      onBlur={(e) => {
        focused.current = false;
        commit(e.target.value, true);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit((e.target as HTMLInputElement).value, true);
      }}
      className={`${ui.input} ${bad ? 'border-rose-500/70' : ''} ${className}`}
    />
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T | undefined;
  options: Array<{ value: T; label: ReactNode; title?: string }>;
  onChange: (v: T) => void;
  ariaLabel?: string;
}) {
  return (
    <div className="flex rounded-lg border border-white/10 bg-[#0A1020] p-0.5" role="group" aria-label={ariaLabel}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          title={o.title}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`flex flex-1 items-center justify-center rounded-md px-1.5 py-1 text-[10.5px] font-semibold transition ${
            value === o.value ? 'bg-cyan-400/15 text-cyan-300 ring-1 ring-cyan-400/40' : 'text-slate-400 hover:text-slate-100'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Select({
  value,
  onChange,
  options,
  placeholder,
  ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
  placeholder?: string;
  ariaLabel?: string;
}) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={ariaLabel} className={`${ui.input} pr-6`}>
      <option value="">{placeholder || 'Default'}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

const SWATCHES = ['#1E3A5F', '#0F2341', '#D4AF37', '#F5E6B8', '#FFFFFF', '#F8FAFC', '#0F172A', '#64748B', 'transparent'];

export function toHex(c: string): string {
  if (!c) return '#000000';
  if (c.startsWith('#')) return c.length === 4 ? `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}` : c.slice(0, 7);
  const m = c.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (!m) return '#000000';
  return `#${[m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`;
}

const COLOR_RE = /^(#[0-9a-fA-F]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d{1,3})\s*)?\)|transparent)$/;

export function ColorInput({ value, placeholder, onChange, ariaLabel }: { value: string; placeholder?: string; onChange: (v: string) => void; ariaLabel?: string }) {
  const shown = value || placeholder || '';
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5">
        <label
          className="relative h-7 w-7 shrink-0 cursor-pointer overflow-hidden rounded-md border border-white/15"
          style={{ background: shown && shown !== 'transparent' ? shown : 'repeating-conic-gradient(#334155 0 25%, #1e293b 0 50%) 0 0/8px 8px' }}
          title="Pick a colour"
        >
          <input
            type="color"
            value={toHex(shown)}
            aria-label={ariaLabel ? `${ariaLabel} picker` : 'Colour picker'}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
        <SmartInput
          value={value}
          placeholder={placeholder}
          ariaLabel={ariaLabel}
          parse={(raw) => (raw.trim() === '' ? '' : COLOR_RE.test(raw.trim()) ? raw.trim() : null)}
          onCommit={onChange}
        />
      </div>
      <div className="flex flex-wrap gap-1">
        {SWATCHES.map((c) => (
          <button
            key={c}
            type="button"
            title={c}
            onClick={() => onChange(c)}
            className="h-4 w-4 rounded border border-white/20"
            style={{ background: c === 'transparent' ? 'repeating-conic-gradient(#334155 0 25%, #1e293b 0 50%) 0 0/6px 6px' : c }}
          />
        ))}
      </div>
    </div>
  );
}

export function Slider({
  value,
  min,
  max,
  step,
  onChange,
  format,
  ariaLabel,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  ariaLabel?: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={ariaLabel}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1 flex-1 cursor-pointer accent-cyan-400"
      />
      <span className="w-10 text-right text-[10.5px] tabular-nums text-slate-400">{format ? format(value) : value}</span>
    </div>
  );
}
