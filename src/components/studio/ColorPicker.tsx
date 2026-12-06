'use client';

import { useId, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/cn';
import { HEX_RE, hexToHsv, hsvToHex } from '@/lib/poster/palettes';
import { useScrub } from './instruments';
import { focusRing } from './ui';

type Props = {
  value: string;
  /** True when the colour is the user's own, not the palette's. */
  custom: boolean;
  onChange: (hex: string) => void;
  onReset: () => void;
  /** One-tap picks: the current palette's stops. */
  swatches: readonly string[];
};

const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1);
const SV_KEYS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };

/** Accent colour row that opens an in-page picker (no OS colour dialog). */
export function AccentPicker({ value, custom, onChange, onReset, swatches }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  // HSV is kept locally so hue survives dragging into greys/black, where hex can't hold it.
  const [hsv, setHsv] = useState(() => hexToHsv(value));
  const [seen, setSeen] = useState(value);
  const [draft, setDraft] = useState<string | null>(null);
  if (value !== seen) {
    setSeen(value);
    if (hsvToHex(...hsv) !== value) setHsv(hexToHsv(value));
  }
  const [h, s, v] = hsv;

  const update = (next: [number, number, number]) => {
    const hex = hsvToHex(...next);
    setHsv(next);
    setSeen(hex);
    onChange(hex);
  };

  const fromPad = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    update([h, clamp01((e.clientX - r.left) / r.width), clamp01(1 - (e.clientY - r.top) / r.height)]);
  };
  const padKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const d = SV_KEYS[e.key];
    if (!d) return;
    e.preventDefault();
    const step = e.shiftKey ? 0.1 : 0.02;
    update([h, clamp01(s + d[0] * step), clamp01(v + d[1] * step)]);
  };

  const hue = useScrub({
    value: Math.round(h),
    onChange: (deg) => update([deg, s, v]),
    range: { min: 0, max: 359, step: 1 },
    label: 'Hue',
    valueText: `${Math.round(h)} degrees`,
    mode: 'absolute',
  });

  const typed = (raw: string) => {
    setDraft(raw);
    const hex = (raw.startsWith('#') ? raw : `#${raw}`).toLowerCase();
    if (HEX_RE.test(hex)) onChange(hex);
  };

  return (
    <div className="mt-3">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className={cn('flex h-12 w-full items-center gap-3 rounded-[18px] bg-glass-2 pl-1.5 pr-3.5 text-left transition-colors hover:bg-[#2e2e36]', focusRing)}
      >
        <span aria-hidden className="size-9 shrink-0 rounded-[13px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]" style={{ background: value }} />
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-[14px] font-medium text-frost">Accent</span>
          <span className="block truncate text-[12px] tabular-nums text-dim">{custom ? value : 'Palette color'}</span>
        </span>
        <ChevronDown size={16} aria-hidden className={cn('ml-auto shrink-0 text-dim transition-transform duration-200', open && 'rotate-180')} />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={id}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
            className="overflow-hidden"
          >
            <div className="space-y-3 pt-3">
              <div
                role="slider"
                tabIndex={0}
                aria-label="Saturation and brightness"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(s * 100)}
                aria-valuetext={`Saturation ${Math.round(s * 100)}%, brightness ${Math.round(v * 100)}%`}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  fromPad(e);
                }}
                onPointerMove={(e) => e.buttons & 1 && fromPad(e)}
                onKeyDown={padKey}
                className={cn('relative h-[124px] cursor-crosshair touch-none rounded-[16px]', focusRing)}
                style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${hsvToHex(h, 1, 1)})` }}
              >
                <span
                  aria-hidden
                  className="pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.4),0_2px_6px_rgba(0,0,0,0.5)]"
                  style={{ left: `${s * 100}%`, top: `${(1 - v) * 100}%`, background: value }}
                />
              </div>

              <div
                {...hue}
                className={cn('relative h-4 cursor-ew-resize rounded-full', focusRing)}
                style={{ ...hue.style, background: 'linear-gradient(90deg, #f00, #ff0 17%, #0f0 33%, #0ff 50%, #00f 67%, #f0f 83%, #f00)' }}
              >
                <span
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 size-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.4)]"
                  style={{ left: `${(h / 359) * 100}%`, background: hsvToHex(h, 1, 1) }}
                />
              </div>

              <div className="flex items-center gap-2">
                <label className="flex h-9 min-w-0 flex-1 items-center gap-1 rounded-full bg-glass-2 px-3 text-[13px] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--e3)]">
                  <span className="sr-only">Hex color</span>
                  <span aria-hidden className="text-dim">#</span>
                  <input
                    value={(draft ?? value).replace('#', '')}
                    onChange={(e) => typed(e.target.value.trim())}
                    onBlur={() => setDraft(null)}
                    maxLength={7}
                    spellCheck={false}
                    autoComplete="off"
                    className="w-full min-w-0 bg-transparent tabular-nums text-frost outline-none"
                  />
                </label>
                {custom && (
                  <button
                    type="button"
                    onClick={onReset}
                    className={cn('flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-glass-2 px-3 text-[13px] font-medium text-dim transition-colors hover:text-frost', focusRing)}
                  >
                    <RotateCcw size={13} aria-hidden />
                    Reset
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2" role="group" aria-label="Palette colors">
                {swatches.map((c, i) => (
                  <button
                    key={`${c}-${i}`}
                    type="button"
                    aria-label={`Use ${c}`}
                    title={c}
                    onClick={() => onChange(c)}
                    className={cn(
                      'size-7 rounded-full shadow-[inset_0_0_0_1px_rgba(255,255,255,0.15)] transition-transform hover:scale-110',
                      c.toLowerCase() === value.toLowerCase() && 'ring-2 ring-frost ring-offset-2 ring-offset-glass',
                      focusRing,
                    )}
                    style={{ background: c }}
                  />
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
