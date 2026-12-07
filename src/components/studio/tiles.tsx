'use client';

import { useEffect, useState, type RefObject } from 'react';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { AlignCenter, AlignLeft, AlignRight, ArrowRight, ChevronLeft, ChevronRight, Dices, Link2, Shuffle, Sparkles, Undo2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import { PALETTES } from '@/lib/poster/palettes';
import {
  BLENDS, MAPPINGS, MAX_HEADLINE, MAX_SUB, MODS, STYLES, VIDEO_SIZE, blendAllowed,
  type Aspect, type Mapping, type PosterState, type StyleId,
} from '@/lib/poster/state';
import type { FrameStats } from '@/lib/webgl/ShaderEngine';
import { GLSL_BYTES } from '@/lib/webgl/shader';
import { AccentPicker } from './ColorPicker';
import { SlotValue } from './SlotValue';
import { MiniMeter, Segmented, SymmetryDial } from './instruments';
import { CircleButton, EMBER, Tile, focusRing } from './ui';

type Set = (patch: Partial<PosterState>) => void;
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const sentence = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();
const pct = (v: number) => `${Math.round(v * 100)}%`;

const pill = cn('flex h-10 items-center justify-center rounded-full bg-glass-2 px-4 text-[14px] font-medium text-frost transition-colors hover:bg-[#2e2e36]', focusRing);

/** Studio title, share link and author credit, across the top of the page. */
export function StudioHeader({ note, onCopy }: { note: string | null; onCopy: () => void }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-1">
      <div className="flex min-w-0 items-center gap-3">
        <span aria-hidden className="size-7 shrink-0 rounded-full" style={{ background: EMBER }} />
        <div className="min-w-0">
          <h1 className="text-[22px] font-medium leading-tight tracking-[-0.01em]">Lumen Poster Studio</h1>
          <output aria-live="polite" className="block truncate text-[13px] text-dim">
            {note ?? 'Designed and built by Marn'}
          </output>
        </div>
      </div>
      <nav aria-label="Share and credits" className="flex items-center gap-2">
        <CircleButton aria-label="Copy share link" onClick={onCopy}>
          <Link2 size={16} />
        </CircleButton>
        {/* shortcut: placeholder link, swap in the real URL when the site is live */}
        <a href="https://marn.works/" target="_blank" rel="noopener noreferrer" className={pill}>Website</a>
        <a href="https://github.com/marnggo" target="_blank" rel="noopener noreferrer" className={pill}>GitHub</a>
      </nav>
    </header>
  );
}

/** The fastest way into the long tail: every layer rolls independently, so combinations multiply. */
export function ExploreTile({ onSurprise, onRemix, onUndo, canUndo }: { onSurprise: () => void; onRemix: () => void; onUndo: () => void; canUndo: boolean }) {
  return (
    <Tile label="Explore" className="shrink-0">
      <button
        type="button"
        onClick={onSurprise}
        className={cn('mt-4 flex h-[52px] w-full items-center justify-center gap-2 rounded-full text-[16px] font-medium text-white transition hover:brightness-110', focusRing)}
        style={{ background: 'linear-gradient(90deg, var(--e1), var(--e2) 60%, var(--e3))' }}
      >
        <Sparkles size={17} aria-hidden />
        Surprise me
      </button>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={onRemix}
          className={cn('flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-glass-2 text-[14px] font-medium text-frost transition-colors hover:bg-[#2e2e36]', focusRing)}
        >
          <Shuffle size={15} aria-hidden />
          Remix
        </button>
        <CircleButton aria-label="Undo" title="Undo (Ctrl+Z)" onClick={onUndo} disabled={!canUndo}>
          <Undo2 size={16} />
        </CircleButton>
      </div>
    </Tile>
  );
}

const SLUGS = ['grain', 'flow', 'halftone', 'chrome', 'contour', 'cells', 'ripple', 'truchet'] as const;

/** Previews are greyscale-luminance captures re-coloured by the live palette underneath. */
export function StyleTile({ state, setStyle, set, className }: { state: PosterState; setStyle: (s: StyleId) => void; set: Set; className?: string }) {
  const nextHybrid = ((state.hybrid + 1) % STYLES.length) as StyleId;
  return (
    <Tile label="Style" className={className}>
      <div role="radiogroup" aria-label="Shader style" className="mt-4 grid grid-cols-2 gap-x-2 gap-y-2.5">
        {STYLES.map((name, i) => {
          const on = state.style === i;
          return (
            <button key={name} type="button" role="radio" aria-checked={on} aria-label={sentence(name)} onClick={() => setStyle(i as StyleId)} className={cn('group rounded-[20px] text-left', focusRing)}>
              <span
                className={cn('relative block aspect-[104/66] overflow-hidden rounded-[18px] outline-2 outline-offset-2 transition-[outline-color]', on ? 'outline outline-frost' : 'outline-transparent group-hover:outline group-hover:outline-white/25')}
                style={{ background: EMBER }}
              >
                <Image src={`${process.env.NEXT_PUBLIC_BASE_PATH}/styles/${SLUGS[i]}.webp`} alt="" fill sizes="110px" className="object-cover mix-blend-luminosity" />
              </span>
              <span className={cn('mt-1.5 block truncate text-[13px]', on ? 'font-medium text-frost' : 'text-dim')}>{sentence(name)}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-4 flex items-center justify-between gap-2 text-[13px]">
        <span className="text-dim">Mix with</span>
        <button
          type="button"
          onClick={() => set({ hybrid: nextHybrid, hybridMix: state.hybridMix || 0.4 })}
          aria-label={`Mix with ${sentence(STYLES[state.hybrid])}. Switch to ${sentence(STYLES[nextHybrid])}`}
          className={cn('inline-flex h-8 min-w-0 items-center gap-1 rounded-full bg-glass-2 pl-3 pr-2 font-medium text-frost transition-colors hover:bg-[#2e2e36]', focusRing)}
        >
          <span className="truncate">{sentence(STYLES[state.hybrid])}</span>
          <ChevronRight size={14} className="shrink-0 text-dim" />
        </button>
      </div>
      <div className="mt-2">
        <MiniMeter
          label="Amount"
          value={state.hybridMix}
          onChange={(v) => set({ hybridMix: v })}
          range={MODS.hybridMix}
          valueText={state.hybrid === state.style ? 'Same style' : pct(state.hybridMix)}
        />
      </div>
    </Tile>
  );
}

const SPINS = [-2, -1, 0, 1, 2].map((v) => ({ value: v, label: v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0', aria: `${v} turns per loop` }));

/** Space: how the plane is folded before any style samples it. Works on every style. */
export function SpaceTile({ state, set }: { state: PosterState; set: Set }) {
  return (
    <Tile label="Space" className="shrink-0">
      <div className="mt-3">
        <SymmetryDial value={state.fold} onChange={(fold) => set({ fold })} />
      </div>
      <div className="mt-4 space-y-3.5">
        <Segmented
          label="Mapping"
          value={state.mapping}
          options={MAPPINGS.map((m, i) => ({ value: i as Mapping, label: m }))}
          onChange={(mapping) => set({ mapping })}
        />
        <MiniMeter label="Twist" value={state.twist} onChange={(twist) => set({ twist })} range={MODS.twist} valueText={state.twist.toFixed(2)} bipolar />
        <div>
          <div className="mb-1.5 flex items-baseline justify-between text-[13px]">
            <span className="text-dim">Spin</span>
            <span className="text-dim">turns per loop</span>
          </div>
          <Segmented label="Spin" value={state.spin} options={SPINS} onChange={(spin) => set({ spin })} />
        </div>
      </div>
    </Tile>
  );
}

const CYCLES = [0, 1, 2, 3].map((v) => ({ value: v, label: v === 0 ? 'Off' : String(v), aria: v === 0 ? 'No hue cycling' : `${v} hue cycles per loop` }));

/** Texture: post-processing on the final colour. */
export function TextureTile({ state, set }: { state: PosterState; set: Set }) {
  return (
    <Tile label="Texture" className="shrink-0">
      <div className="mt-3 space-y-3.5">
        <MiniMeter label="Pixelate" value={state.pixel} onChange={(pixel) => set({ pixel })} range={MODS.pixel} valueText={state.pixel ? pct(state.pixel) : 'Off'} />
        <MiniMeter
          label="Posterize"
          value={state.levels}
          onChange={(levels) => set({ levels })}
          range={MODS.levels}
          valueText={state.levels > 0.001 ? `${Math.floor(12 - 10 * state.levels)} levels` : 'Off'}
        />
        <MiniMeter label="Hue shift" value={state.hue} onChange={(hue) => set({ hue })} range={MODS.hue} valueText={`${Math.round(state.hue * 360)}°`} />
        <div>
          <div className="mb-1.5 text-[13px] text-dim">Hue cycles per loop</div>
          <Segmented label="Hue cycles per loop" value={state.cycle} options={CYCLES} onChange={(cycle) => set({ cycle })} />
        </div>
      </div>
    </Tile>
  );
}

export function SeedTile({ seed, set, spinKey, index }: { seed: number; set: Set; spinKey: number; index: number }) {
  return (
    <Tile label="Seed" className="shrink-0">
      <div className="mt-1 flex items-center justify-between gap-3">
        <span className="truncate text-[40px] font-light leading-none tabular-nums">
          <SlotValue text={String(seed)} spinKey={spinKey} index={index} randomText={() => String(randomSeed())} />
        </span>
        <CircleButton aria-label="New random seed" onClick={() => set({ seed: randomSeed() })} className="size-12">
          <Dices size={20} />
        </CircleButton>
      </div>
    </Tile>
  );
}

export function AspectToggle({ aspect, set }: { aspect: Aspect; set: Set }) {
  return (
    <div role="radiogroup" aria-label="Aspect ratio" className="flex gap-0.5 rounded-full bg-black/35 p-[3px] backdrop-blur-xl">
      {(['landscape', 'poster'] as const).map((a) => (
        <button
          key={a}
          type="button"
          role="radio"
          aria-checked={aspect === a}
          onClick={() => set({ aspect: a })}
          className={cn('h-[30px] rounded-full px-3 text-[13px] font-medium transition-colors', aspect === a ? 'bg-white/90 text-black' : 'text-white hover:bg-white/10', focusRing)}
        >
          {a === 'landscape' ? '16:9' : '4:5'}
        </button>
      ))}
    </div>
  );
}

type Busy = { kind: 'png' | 'video'; progress: number } | null;

/** Export: the format lives here, next to the buttons it affects, not on top of the artwork. */
export function RecordTile({ aspect, set, busy, onRecord, onStill }: { aspect: Aspect; set: Set; busy: Busy; onRecord: () => void; onStill: () => void }) {
  const recording = busy?.kind === 'video';
  const [w, h] = VIDEO_SIZE[aspect];
  return (
    <section className="relative flex min-h-[193px] gap-3 overflow-hidden rounded-[28px] p-[22px] text-white" style={{ background: EMBER }} aria-label="Export">
      <div className="flex min-w-0 flex-col justify-between">
        <span className="-mt-2 text-[clamp(72px,7vw,112px)] font-thin leading-none tabular-nums" aria-hidden>
          {recording ? `${Math.min(6, Math.floor(busy.progress * 6) + 1)}s` : '6s'}
        </span>
        <p className="text-[14px] text-white/85">
          Seamless loop, {w} × {h}
        </p>
      </div>
      <div className="ml-auto flex flex-col items-end justify-between gap-2.5">
        <div inert={!!busy}>
          <AspectToggle aspect={aspect} set={set} />
        </div>
        <button
          type="button"
          onClick={onRecord}
          disabled={!!busy}
          className={cn('inline-flex h-[52px] items-center gap-3 whitespace-nowrap rounded-full bg-black/35 pl-5 pr-1.5 text-[15px] font-medium backdrop-blur-xl transition hover:bg-black/45', busy && !recording && 'opacity-50', focusRing)}
        >
          {recording ? 'Rendering loop…' : 'Record loop'}
          <span className="grid size-10 place-items-center rounded-full bg-white text-[var(--e1)]">
            {recording ? <ProgressRing progress={busy.progress} /> : <ArrowRight size={18} />}
          </span>
        </button>
        <button
          type="button"
          onClick={onStill}
          disabled={!!busy}
          className={cn('h-10 whitespace-nowrap rounded-full bg-black/30 px-4 text-[14px] font-medium backdrop-blur-xl transition hover:bg-black/45 disabled:opacity-50', focusRing)}
        >
          {busy?.kind === 'png' ? 'Rendering…' : 'Save 4K still'}
        </button>
      </div>
    </section>
  );
}

function ProgressRing({ progress }: { progress: number }) {
  return (
    <svg viewBox="0 0 16 16" className="size-5 -rotate-90" role="progressbar" aria-label="Render progress" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
      <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeOpacity={0.2} strokeWidth="2" />
      <motion.circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" animate={{ pathLength: progress }} transition={{ duration: 0.1 }} />
    </svg>
  );
}

const ALIGN = [
  { value: 'left', icon: AlignLeft, label: 'Align left' },
  { value: 'center', icon: AlignCenter, label: 'Align center' },
  { value: 'right', icon: AlignRight, label: 'Align right' },
] as const;
const BLEND_NAME = { normal: 'Normal', difference: 'Difference', overlay: 'Overlay' };

export function TypographyTile({ state, set }: { state: PosterState; set: Set }) {
  // Blends that would make the type unreadable on this style are skipped, not just hidden.
  const usable = BLENDS.filter((b) => blendAllowed(state.style, b));
  const current = usable.includes(state.blend) ? state.blend : 'normal';
  const nextBlend = usable[(usable.indexOf(current) + 1) % usable.length];
  return (
    <Tile label="Headline" aside={<span className="text-[13px] tabular-nums">{state.headline.length} of {MAX_HEADLINE}</span>} className="flex min-h-[193px] flex-col">
      <textarea
        aria-label="Headline"
        rows={2}
        maxLength={MAX_HEADLINE}
        value={state.headline}
        onChange={(e) => set({ headline: e.target.value })}
        placeholder="Your campaign line"
        className="mt-1.5 w-full resize-none rounded-lg bg-transparent text-[19px] font-medium leading-snug text-frost outline-none placeholder:text-dim focus-visible:bg-white/[0.04]"
      />
      <input
        aria-label="Tag line"
        maxLength={MAX_SUB}
        value={state.sub}
        onChange={(e) => set({ sub: e.target.value })}
        placeholder="Tag line"
        className="w-full rounded-md bg-transparent text-[13px] text-dim outline-none placeholder:text-dim/60 focus-visible:bg-white/[0.04] focus-visible:text-frost"
      />
      <div className="mt-auto flex items-center justify-between gap-2 pt-3">
        <div role="radiogroup" aria-label="Text alignment" className="flex gap-1.5">
          {ALIGN.map(({ value, icon: Icon, label }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={state.align === value}
              aria-label={label}
              onClick={() => set({ align: value })}
              className={cn('grid size-9 place-items-center rounded-full transition-colors', state.align === value ? 'bg-frost text-black' : 'bg-glass-2 text-dim hover:text-frost', focusRing)}
            >
              <Icon size={16} />
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => set({ blend: nextBlend })}
          aria-label={`Text blend: ${BLEND_NAME[current]}. Switch to ${BLEND_NAME[nextBlend]}`}
          className={cn('inline-flex h-9 items-center gap-1 rounded-full bg-glass-2 pl-3.5 pr-2.5 text-[13px] font-medium text-frost transition-colors hover:bg-[#2e2e36]', focusRing)}
        >
          {BLEND_NAME[current]}
          <ChevronRight size={14} className="text-dim" />
        </button>
      </div>
    </Tile>
  );
}

// shortcut: until you export a loop, the video size is an estimate (1080p H.264 ≈ 5.6 Mbps × 6 s).
const MP4_EST_MB = (5.6 * 6) / 8;
const mb = (bytes: number) => (bytes / 1024 / 1024).toFixed(1);

/** Owns its own stats state, so 4 Hz telemetry re-renders only this tile. */
export function FrameTimeTile({ sinkRef, videoBytes }: { sinkRef: RefObject<((s: FrameStats) => void) | null>; videoBytes: number | null }) {
  const [stats, setStats] = useState<FrameStats | null>(null);
  useEffect(() => {
    sinkRef.current = setStats;
    return () => {
      sinkRef.current = null;
    };
  }, [sinkRef]);
  const idle = !stats || stats.fps === 0;
  const gpu = stats?.gpuMs ?? null;
  const kb = (GLSL_BYTES / 1024).toFixed(1);
  // Only real GPU time is shown as frame time. Without the timer we show fps, never CPU submit time.
  return (
    <Tile label={gpu !== null ? 'GPU time' : 'Frame rate'} aside={<span className="font-medium text-[var(--e3)]">{idle ? 'Static' : gpu !== null ? `${stats.fps} fps` : 'Live'}</span>} className="shrink-0">
      <p className="mt-1 flex items-baseline gap-2 tabular-nums">
        <span className="text-[56px] font-thin leading-none">{idle ? '0' : gpu !== null ? (gpu < 10 ? gpu.toFixed(1) : Math.round(gpu)) : stats.fps}</span>
        <span className="text-[16px] text-dim">{gpu !== null ? 'ms' : 'fps'}</span>
      </p>
      <p className="mt-2 text-[12px] leading-snug text-dim">
        {!stats ? 'Waiting for first frame' : gpu !== null ? `Measured on the GPU at ${stats.width}×${stats.height}` : `This browser hides GPU timing. Rendering ${stats.width}×${stats.height}`}
        <br />
        {videoBytes ? `${kb} KB shader. Your last loop was ${mb(videoBytes)} MB` : `${kb} KB shader, not a ~${MP4_EST_MB.toFixed(1)} MB video`}
      </p>
    </Tile>
  );
}

export function PaletteTile({ state, set, onShuffle, onGenerate, className }: { state: PosterState; set: Set; onShuffle: () => void; onGenerate: () => void; className?: string }) {
  const stops = state.custom ?? PALETTES[state.palette].stops;
  const accent = state.accent ?? stops[2];
  return (
    <Tile
      label="Palette"
      aside={<span className="truncate text-frost">{state.custom ? 'Generated' : PALETTES[state.palette].name}</span>}
      className={cn('flex shrink-0 flex-col', className)}
    >
      <div role="radiogroup" aria-label="Color palette" className="mt-4 grid grid-cols-4 gap-2">
        {PALETTES.map((p, i) => {
          const on = !state.custom && state.palette === i;
          return (
            <button
              key={p.name}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={p.name}
              title={p.name}
              onClick={() => set({ palette: i, accent: null, custom: null })}
              className={cn('aspect-square rounded-full transition-transform hover:scale-105', on && 'ring-2 ring-frost ring-offset-2 ring-offset-glass', focusRing)}
              style={{ background: `radial-gradient(circle at 35% 30%, ${p.stops[3]}, ${p.stops[2]} 35%, ${p.stops[1]} 70%, ${p.stops[0]})` }}
            />
          );
        })}
      </div>
      <AccentPicker
        value={accent}
        custom={!!state.accent}
        swatches={stops}
        onChange={(hex) => set({ accent: hex === stops[2] ? null : hex })}
        onReset={() => set({ accent: null })}
      />
      <button
        type="button"
        onClick={onGenerate}
        className={cn(
          'mt-3 flex h-10 w-full items-center gap-2 whitespace-nowrap rounded-full bg-glass-2 pl-1.5 pr-3.5 text-[14px] font-medium text-frost transition-colors hover:bg-[#2e2e36]',
          state.custom && 'ring-2 ring-frost ring-offset-2 ring-offset-glass',
          focusRing,
        )}
      >
        <span aria-hidden className="flex h-7 w-10 shrink-0 overflow-hidden rounded-full">
          {(state.custom ?? ['#2a2a31', '#3a3a42', '#4a4a53', '#5a5a64']).map((c, i) => (
            <span key={i} className="flex-1" style={{ background: c }} />
          ))}
        </span>
        New palette
        <Dices size={15} className="ml-auto text-dim" aria-hidden />
      </button>
      <button
        type="button"
        onClick={onShuffle}
        className={cn('mt-3 flex h-[52px] w-full items-center justify-between rounded-full px-4 text-[16px] font-medium text-white transition hover:brightness-110', focusRing)}
        style={{ background: 'linear-gradient(90deg, var(--e1), var(--e2) 60%, var(--e3))' }}
      >
        <ChevronLeft size={16} aria-hidden />
        Shuffle
        <ChevronRight size={16} aria-hidden />
      </button>
    </Tile>
  );
}
