'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { MotionConfig, useReducedMotion } from 'framer-motion';
import type { FrameStats, ShaderEngine } from '@/lib/webgl/ShaderEngine';
import { DEFAULT_STATE, KNOB_KEYS, STYLE_PRESETS, posterColors, type KnobKey, type PosterState, type StyleId } from '@/lib/poster/state';
import { generatePalette } from '@/lib/poster/palettes';
import { decodeHash, encodeState } from '@/lib/poster/url';
import { remix, shuffle, surprise } from '@/lib/poster/shuffle';
import { exportPng } from '@/lib/export/png';
import { exportVideo } from '@/lib/export/video';
import type { Fonts } from '@/lib/export/typography';
import { cn } from '@/lib/cn';
import { PosterCanvas } from './PosterCanvas';
import { ScrollPanel } from './ui';
import { ContrastDial, FlowMeter, GrainTile, ScaleRuler, WarpTile } from './instruments';
import { ExploreTile, FrameTimeTile, PaletteTile, RecordTile, SeedTile, SpaceTile, StyleTile, StudioHeader, TextureTile, TypographyTile } from './tiles';

const prefersReduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const HISTORY = 50;

// Rendered client-only (see StudioLoader), so window/document are safe in initializers.
function initialState(): PosterState {
  return decodeHash(location.hash) ?? (prefersReduced() ? { ...DEFAULT_STATE, speed: 0 } : DEFAULT_STATE);
}

function readFonts(): Fonts {
  const css = getComputedStyle(document.documentElement);
  return {
    sans: css.getPropertyValue('--font-geist-sans').trim() || 'system-ui, sans-serif',
    mono: css.getPropertyValue('--font-geist-mono').trim() || 'ui-monospace, monospace',
  };
}

const LG = '(min-width: 1024px)';
function useIsLg() {
  return useSyncExternalStore(
    (cb) => {
      const mq = matchMedia(LG);
      mq.addEventListener('change', cb);
      return () => mq.removeEventListener('change', cb);
    },
    () => matchMedia(LG).matches,
    () => true,
  );
}

const knobsOf = (s: PosterState) => Object.fromEntries(KNOB_KEYS.map((k) => [k, s[k]])) as Record<KnobKey, number>;

type Busy = { kind: 'png' | 'video'; progress: number } | null;

export default function Studio() {
  const reduce = useReducedMotion() ?? false;
  const isLg = useIsLg();
  // Poster + undo history in one state, so every update stays a pure function (StrictMode-safe).
  const [{ state, past }, setDoc] = useState(() => ({ state: initialState(), past: [] as PosterState[] }));
  const [fonts] = useState(readFonts);
  const [spinKey, setSpinKey] = useState(0);
  const [busy, setBusy] = useState<Busy>(null);
  const [note, setNote] = useState<string | null>(null);
  const [videoBytes, setVideoBytes] = useState<number | null>(null);
  const engineRef = useRef<ShaderEngine | null>(null);
  const statsSinkRef = useRef<((s: FrameStats) => void) | null>(null);
  // Knob values you dialled in per style, so switching style and back never loses them.
  const tweaks = useRef<Partial<Record<StyleId, Record<KnobKey, number>>>>({});

  /** Small edits (slider drags, typing) don't enter history. */
  const set = useCallback((patch: Partial<PosterState>) => setDoc((d) => ({ ...d, state: { ...d.state, ...patch } })), []);
  /** Big jumps (style, shuffle, surprise...) are undoable, and spin the numerals so the change is visible. */
  const commit = useCallback((next: (s: PosterState) => PosterState) => {
    setDoc((d) => {
      const n = next(d.state);
      return n === d.state ? d : { state: n, past: [...d.past.slice(-(HISTORY - 1)), d.state] };
    });
    setSpinKey((k) => k + 1);
  }, []);

  const setStyle = useCallback(
    (style: StyleId) =>
      commit((s) => {
        if (s.style === style) return s;
        tweaks.current[s.style] = knobsOf(s);
        const knobs = tweaks.current[style] ?? STYLE_PRESETS[style];
        return { ...s, style, ...knobs, ...(reduce && { speed: 0 }) };
      }),
    [commit, reduce],
  );

  const undo = useCallback(() => {
    setDoc((d) => (d.past.length ? { state: d.past[d.past.length - 1], past: d.past.slice(0, -1) } : d));
    setSpinKey((k) => k + 1);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, [contenteditable]')) return; // let fields keep their own undo
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo]);

  // URL hash <-> state. replaceState never fires hashchange, so this can't loop.
  useEffect(() => {
    const id = setTimeout(() => {
      const hash = `#s=${encodeState(state)}`;
      if (location.hash !== hash) history.replaceState(null, '', hash);
    }, 150);
    return () => clearTimeout(id);
  }, [state]);
  useEffect(() => {
    const onHash = () => {
      const s = decodeHash(location.hash);
      if (s) setDoc((d) => ({ ...d, state: s }));
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (!note) return;
    const id = setTimeout(() => setNote(null), 2600);
    return () => clearTimeout(id);
  }, [note]);

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(location.href.split('#')[0] + `#s=${encodeState(state)}`);
      setNote('Link copied');
    } catch {
      setNote('Copy failed. Use the address bar');
    }
  };

  const run = async (kind: 'png' | 'video') => {
    const engine = engineRef.current;
    if (!engine || busy) return;
    setBusy({ kind, progress: 0 });
    try {
      if (kind === 'png') {
        const { w, h } = await exportPng(engine, state, fonts);
        setNote(`Saved ${w}×${h} PNG`);
      } else {
        const { ext, bytes } = await exportVideo(engine, state, fonts, (progress) => setBusy({ kind, progress }));
        setVideoBytes(bytes);
        setNote(`Saved 6s loop .${ext}`);
      }
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Export failed');
    } finally {
      setBusy(null);
    }
  };

  const knob = (k: KnobKey, index: number) => ({
    value: state[k],
    onChange: (v: number) => set({ [k]: v }),
    spinKey,
    index,
  });
  const [e0, e1, e2, e3] = posterColors(state);
  const locked = !!busy; // controls are inert while an export owns the engine
  // 4:5 on desktop: the flow and grain tiles sit beside the poster instead of under it.
  const side = isLg && state.aspect === 'poster';
  const flowGrain = (
    <div inert={locked} className={cn('grid shrink-0 gap-3', side ? 'grid-rows-2' : 'sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:h-[150px]')}>
      <FlowMeter {...knob('speed', 1)} />
      <GrainTile {...knob('grain', 3)} />
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="palette-glide flex min-h-dvh flex-col bg-night text-frost lg:h-dvh"
        style={{ '--e0': e0, '--e1': e1, '--e2': e2, '--e3': e3 } as React.CSSProperties}
      >
        <div inert={locked} className="px-3 pt-3 sm:px-5 sm:pt-5">
          <StudioHeader note={note} onCopy={onCopy} />
        </div>
        <div className="grid gap-3 p-3 sm:p-5 lg:min-h-0 lg:flex-1 lg:grid-cols-[260px_minmax(0,1fr)_240px] lg:grid-rows-[minmax(0,1fr)_auto]">
          {/* Poster: pinned while you scroll the controls on small screens. */}
          <div
            className={cn(
              'sticky top-0 z-10 -mx-3 -mt-3 bg-night/90 px-3 pb-3 pt-3 backdrop-blur-md sm:-mx-5 sm:-mt-5 sm:px-5 sm:pt-5',
              'lg:static lg:col-start-2 lg:row-start-1 lg:m-0 lg:min-h-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none',
              side && 'lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(220px,0.5fr)] lg:gap-3',
            )}
          >
            <div className={cn('relative min-h-0', state.aspect === 'poster' ? 'h-[45vh]' : 'h-[min(56vw,40vh)]', 'lg:h-full')}>
              <PosterCanvas state={state} fonts={fonts} engineRef={engineRef} statsSinkRef={statsSinkRef} />
            </div>
            {side && flowGrain}
          </div>

          <main className="flex min-w-0 flex-col gap-3 lg:col-start-2 lg:row-start-2">
            {!side && flowGrain}
            <div className="grid shrink-0 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <RecordTile aspect={state.aspect} set={set} busy={busy} onRecord={() => run('video')} onStill={() => run('png')} />
              <div inert={locked} className="grid">
                <TypographyTile state={state} set={set} />
              </div>
            </div>
          </main>

          <ScrollPanel inert={locked} className="lg:col-start-1 lg:row-span-2 lg:row-start-1">
            <ExploreTile
              onSurprise={() => commit((s) => surprise(s, reduce))}
              onRemix={() => commit((s) => remix(s, reduce))}
              onUndo={undo}
              canUndo={past.length > 0}
            />
            <StyleTile state={state} setStyle={setStyle} set={set} className="shrink-0" />
            <SpaceTile state={state} set={set} />
            <ScaleRuler {...knob('scale', 0)} className="min-h-[260px] shrink-0" />
            <SeedTile seed={state.seed} set={set} spinKey={spinKey} index={5} />
          </ScrollPanel>

          <ScrollPanel inert={locked} className="lg:col-start-3 lg:row-span-2 lg:row-start-1">
            <FrameTimeTile sinkRef={statsSinkRef} videoBytes={videoBytes} />
            <WarpTile {...knob('distortion', 2)} className="min-h-[220px] shrink-0" />
            <ContrastDial {...knob('contrast', 4)} className="shrink-0" />
            <PaletteTile
              state={state}
              set={set}
              onShuffle={() => commit((s) => shuffle(s, reduce))}
              onGenerate={() => commit((s) => ({ ...s, custom: generatePalette(), accent: null }))}
            />
            <TextureTile state={state} set={set} />
          </ScrollPanel>
        </div>
      </div>
    </MotionConfig>
  );
}
