'use client';

import { useRef, type CSSProperties, type HTMLAttributes, type PointerEvent } from 'react';
import { cn } from '@/lib/cn';
import { fraction, keyStep, snap, type Range } from '@/lib/scrub';
import { KNOBS, type KnobKey } from '@/lib/poster/state';
import { SlotValue } from './SlotValue';
import { DragHint, Tile, focusRing } from './ui';

type ScrubOpts = {
  value: number;
  onChange: (v: number) => void;
  range: Range;
  label: string;
  valueText: string;
  /** absolute: pointer x sets the value (meters). relative: vertical drag nudges it (dials, rulers). */
  mode: 'absolute' | 'relative';
  /** relative mode: pixels of drag for the full range. */
  px?: number;
};

/** Turns any element into an ARIA slider driven by pointer drag and the keyboard. */
export function useScrub({ value, onChange, range, label, valueText, mode, px = 240 }: ScrubOpts): HTMLAttributes<HTMLDivElement> {
  const drag = useRef<{ y: number; v: number } | null>(null);
  const fromX = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onChange(snap(range.min + ((e.clientX - r.left) / r.width) * (range.max - range.min), range));
  };
  return {
    role: 'slider',
    tabIndex: 0,
    'aria-label': label,
    'aria-valuemin': range.min,
    'aria-valuemax': range.max,
    'aria-valuenow': value,
    'aria-valuetext': valueText,
    style: { touchAction: 'none' },
    onKeyDown: (e) => {
      const v = keyStep(value, e.key, range);
      if (v === null) return;
      e.preventDefault();
      onChange(v);
    },
    onPointerDown: (e) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { y: e.clientY, v: value };
      if (mode === 'absolute') fromX(e);
    },
    onPointerMove: (e) => {
      const d = drag.current;
      if (!d) return;
      if (mode === 'absolute') fromX(e);
      else onChange(snap(d.v + ((d.y - e.clientY) / px) * (range.max - range.min), range));
    },
    onPointerUp: () => (drag.current = null),
    onPointerCancel: () => (drag.current = null),
  };
}

type Props = { value: number; onChange: (v: number) => void; spinKey: number; index: number; className?: string };

const knob = (k: KnobKey) => KNOBS[k];
const rand = (k: KnobKey, fmt: (v: number) => string) => () => fmt(knob(k).min + Math.random() * (knob(k).max - knob(k).min));
const fmt2 = (v: number) => v.toFixed(2);
const pct = (v: number) => String(Math.round(v * 100));

/** Scale: a vertical ruler picker. Drag up/down or use arrow keys. */
export function ScaleRuler({ value, onChange, spinKey, index, className }: Props) {
  const r = knob('scale');
  const scrub = useScrub({ value, onChange, range: r, label: 'Scale', valueText: fmt2(value), mode: 'relative', px: 420 });
  const offset = (((value / 0.02) % 5) + 5) % 5; // ticks repeat every 0.1
  return (
    <Tile label="Scale" hint="y" className={cn('flex flex-col', className)}>
      <div {...scrub} className={cn('relative mt-2 min-h-0 flex-1 cursor-ns-resize select-none rounded-2xl', focusRing)}>
        <div className="flex h-full flex-col justify-center gap-1.5 tabular-nums">
          {[-0.2, -0.1, 0, 0.1, 0.2].map((d) => {
            const v = value + d;
            const inRange = v >= r.min - 1e-6 && v <= r.max + 1e-6;
            return d === 0 ? (
              <span key={d} className="text-[60px] font-light leading-none">
                <SlotValue text={fmt2(value)} spinKey={spinKey} index={index} randomText={rand('scale', fmt2)} />
              </span>
            ) : (
              <span key={d} aria-hidden className={cn('font-normal leading-none', Math.abs(d) > 0.15 ? 'text-[22px] opacity-20' : 'text-[28px] opacity-40', !inRange && 'invisible')}>
                {fmt2(v)}
              </span>
            );
          })}
        </div>
        <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-14 overflow-hidden [mask-image:linear-gradient(transparent,#000_20%,#000_80%,transparent)]">
          <div className="absolute inset-x-0 -top-10 bottom-[-40px] flex flex-col items-end justify-between" style={{ transform: `translateY(${-offset * 8.6}px)` }}>
            {Array.from({ length: 46 }, (_, i) => (
              <span key={i} className={cn('h-[1.5px] rounded-full bg-frost', i % 5 === 0 ? 'w-10 opacity-50' : 'w-7 opacity-20')} />
            ))}
          </div>
        </div>
        <span aria-hidden className="pointer-events-none absolute right-0 top-1/2 h-0.5 w-12 -translate-y-1/2 rounded-full" style={{ background: 'linear-gradient(90deg, var(--e2), var(--e3))' }} />
        <span aria-hidden className="pointer-events-none absolute right-11 top-1/2 size-3 -translate-y-1/2 rounded-full bg-[var(--e3)]" />
      </div>
    </Tile>
  );
}

/** Flow speed: a waveform bar meter. Click or drag across it. */
export function FlowMeter({ value, onChange, spinKey, index, className }: Props) {
  const r = knob('speed');
  const scrub = useScrub({ value, onChange, range: r, label: 'Flow speed', valueText: `${pct(value)} percent`, mode: 'absolute' });
  const lit = Math.round(fraction(value, r) * 44);
  return (
    <Tile
      label="Flow speed"
      hint="x"
      aside={<span className="text-[20px] font-normal tabular-nums text-frost"><SlotValue text={`${pct(value)}%`} spinKey={spinKey} index={index} randomText={rand('speed', (v) => `${pct(v)}%`)} /></span>}
      className={cn('flex flex-col', className)}
    >
      <div {...scrub} className={cn('mt-4 flex min-h-[48px] flex-1 cursor-ew-resize gap-[5px] rounded-xl', focusRing)}>
        {Array.from({ length: 44 }, (_, i) => (
          <span
            key={i}
            aria-hidden
            className={cn('flex-1 rounded-full transition-colors duration-150', i >= lit && 'bg-frost/10')}
            style={i < lit ? { background: 'linear-gradient(180deg, var(--e3), var(--e2))' } : undefined}
          />
        ))}
      </div>
    </Tile>
  );
}

/** Film grain: big numeral plus a thin slider. */
export function GrainTile({ value, onChange, spinKey, index, className }: Props) {
  const r = knob('grain');
  const scrub = useScrub({ value, onChange, range: r, label: 'Film grain', valueText: `${pct(value)} percent`, mode: 'absolute' });
  const f = fraction(value, r);
  return (
    <Tile label="Film grain" hint="x" className={cn('flex flex-col', className)}>
      <div className="mt-auto flex items-end justify-between gap-4">
        <span className="text-[76px] font-thin leading-[0.9] tabular-nums">
          <SlotValue text={pct(value)} spinKey={spinKey} index={index} randomText={rand('grain', pct)} />
        </span>
        <div {...scrub} className={cn('relative mb-4 h-6 w-full max-w-[120px] cursor-ew-resize rounded-full', focusRing)}>
          <span aria-hidden className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-glass-2" />
          <span aria-hidden className="absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full" style={{ width: `${f * 100}%`, background: 'linear-gradient(90deg, var(--e1), var(--e2))' }} />
          <span
            aria-hidden
            className="absolute top-1/2 size-[22px] -translate-x-1/2 -translate-y-1/2 rounded-full shadow-[0_0_10px_var(--e2)]"
            style={{ left: `${f * 100}%`, background: 'radial-gradient(circle at 40% 35%, #fff, var(--e3))' }}
          />
        </div>
      </div>
    </Tile>
  );
}

/** Warp: one huge glowing numeral on the palette glow. Drag up/down to change it. */
export function WarpTile({ value, onChange, spinKey, index, className }: Props) {
  const r = knob('distortion');
  const scrub = useScrub({ value, onChange, range: r, label: 'Warp', valueText: `${pct(value)} percent`, mode: 'relative' });
  const glow: CSSProperties = { background: 'radial-gradient(90% 90% at 35% 45%, var(--e3), var(--e2) 45%, transparent 80%), var(--e1)' };
  return (
    <Tile className={cn('flex flex-col !border-white/10', className)} style={glow}>
      <div className="flex items-center gap-2">
        <h2 className="text-[14px] font-medium text-white/85">Warp</h2>
        <DragHint axis="y" className="border-white/30 bg-black/15 text-white/80 group-hover/tile:text-white" />
      </div>
      <div {...scrub} className={cn('-mx-2 mt-auto cursor-ns-resize select-none rounded-2xl px-2 [container-type:inline-size]', focusRing)}>
        <span className="block text-[min(150px,46cqw)] font-thin leading-[0.85] tabular-nums text-white [text-shadow:0_0_18px_rgba(255,255,255,0.6)]">
          <SlotValue text={pct(value)} spinKey={spinKey} index={index} randomText={rand('distortion', pct)} />
        </span>
      </div>
    </Tile>
  );
}

/** Contrast: a rotary dial. Drag up/down or use arrow keys. */
export function ContrastDial({ value, onChange, spinKey, index, className }: Props) {
  const r = knob('contrast');
  const scrub = useScrub({ value, onChange, range: r, label: 'Contrast', valueText: fmt2(value), mode: 'relative' });
  const f = fraction(value, r);
  const R = 58, C = 2 * Math.PI * R;
  return (
    <Tile
      label="Contrast"
      hint="y"
      aside={<span className="text-[20px] font-normal tabular-nums text-frost"><SlotValue text={fmt2(value)} spinKey={spinKey} index={index} randomText={rand('contrast', fmt2)} /></span>}
      className={cn('flex flex-col', className)}
    >
      <div {...scrub} className={cn('relative mx-auto mt-3 size-[124px] shrink-0 cursor-ns-resize rounded-full', focusRing)}>
        <svg aria-hidden viewBox="0 0 124 124" className="absolute inset-0 rotate-[135deg]">
          <defs>
            <linearGradient id="dial-grad" x1="0" x2="1">
              <stop offset="0" style={{ stopColor: 'var(--e2)' }} />
              <stop offset="1" style={{ stopColor: 'var(--e3)' }} />
            </linearGradient>
          </defs>
          <circle cx="62" cy="62" r={R} fill="none" stroke="rgba(242,242,245,0.12)" strokeWidth="5" strokeLinecap="round" strokeDasharray={`${0.75 * C} ${C}`} />
          <circle cx="62" cy="62" r={R} fill="none" stroke="url(#dial-grad)" strokeWidth="5" strokeLinecap="round" strokeDasharray={`${Math.max(0.001, 0.75 * C * f)} ${C}`} />
        </svg>
        <div
          aria-hidden
          className="absolute inset-[18px] rounded-full shadow-[0_8px_18px_rgba(0,0,0,0.6),inset_0_1px_1px_rgba(255,255,255,0.18)]"
          style={{ background: 'radial-gradient(circle at 40% 30%, #3a3a42, #101014)', transform: `rotate(${-135 + 270 * f}deg)` }}
        >
          <span className="absolute left-1/2 top-3 size-2 -translate-x-1/2 rounded-full bg-[var(--e3)]" />
        </div>
      </div>
    </Tile>
  );
}

type Mini = { label: string; value: number; onChange: (v: number) => void; range: Range; valueText: string; bipolar?: boolean };

/** Thin meter for the playground layers: label, value, and a bar you click or drag across. */
export function MiniMeter({ label, value, onChange, range, valueText, bipolar }: Mini) {
  const scrub = useScrub({ value, onChange, range, label, valueText, mode: 'absolute' });
  const f = fraction(value, range);
  const [from, to] = bipolar ? [Math.min(f, 0.5), Math.max(f, 0.5)] : [0, f];
  return (
    <div>
      <div className="flex items-baseline justify-between text-[13px]">
        <span className="text-dim">{label}</span>
        <span className="tabular-nums text-frost">{valueText}</span>
      </div>
      <div {...scrub} className={cn('relative mt-1.5 h-5 cursor-ew-resize rounded-full', focusRing)}>
        <span aria-hidden className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-glass-2" />
        {bipolar && <span aria-hidden className="absolute left-1/2 top-1/2 h-2.5 w-px -translate-y-1/2 bg-frost/30" />}
        <span
          aria-hidden
          className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full"
          style={{ left: `${from * 100}%`, width: `${(to - from) * 100}%`, background: 'linear-gradient(90deg, var(--e2), var(--e3))' }}
        />
        <span aria-hidden className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--e3)]" style={{ left: `${f * 100}%` }} />
      </div>
    </div>
  );
}

type Option<T> = { value: T; label: string; aria?: string };

/** Small radio group of chips. */
export function Segmented<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: Option<T>[]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-full bg-glass-2 p-[3px]">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          aria-label={o.aria}
          onClick={() => onChange(o.value)}
          className={cn('h-7 min-w-0 flex-1 rounded-full px-2 text-[12px] font-medium tabular-nums transition-colors', value === o.value ? 'bg-frost text-black' : 'text-dim hover:text-frost', focusRing)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const foldText = (n: number) => (n === 0 ? 'Off' : n === 1 ? 'Mirror' : `×${n}`);

/** Symmetry: a rosette that shows the mirror lines it will cut. Drag up/down or use arrow keys. */
export function SymmetryDial({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const range = { min: 0, max: 12, step: 1 };
  const scrub = useScrub({ value, onChange, range, label: 'Symmetry', valueText: foldText(value), mode: 'relative', px: 200 });
  const lines = value === 0 ? 0 : value === 1 ? 1 : value;
  return (
    <div {...scrub} className={cn('flex cursor-ns-resize select-none items-center gap-4 rounded-2xl', focusRing)}>
      <svg aria-hidden viewBox="-40 -40 80 80" className="size-[76px] shrink-0">
        <circle r="37" fill="none" stroke="rgba(242,242,245,0.12)" strokeWidth="1.5" />
        {Array.from({ length: lines }, (_, i) => {
          const a = (i / lines) * Math.PI * (lines === 1 ? 1 : 2) - Math.PI / 2;
          const full = lines === 1;
          return (
            <line
              key={i}
              x1={0}
              y1={full ? -37 : 0}
              x2={full ? 0 : Math.cos(a) * 37}
              y2={full ? 37 : Math.sin(a) * 37}
              stroke="var(--e3)"
              strokeOpacity={0.85}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          );
        })}
        <circle r="4" fill={value ? 'var(--e2)' : 'rgba(242,242,245,0.25)'} />
      </svg>
      <span className="text-[44px] font-light leading-none tabular-nums">{foldText(value)}</span>
      <DragHint axis="y" className="ml-auto self-start" />
    </div>
  );
}
