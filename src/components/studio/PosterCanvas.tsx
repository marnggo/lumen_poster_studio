'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { ShaderEngine, type FrameStats } from '@/lib/webgl/ShaderEngine';
import { ASPECT_RATIO, STYLES, effectiveBlend, toEngineParams, type PosterState } from '@/lib/poster/state';
import { drawTypography, type Fonts } from '@/lib/export/typography';

type Props = {
  state: PosterState;
  fonts: Fonts;
  engineRef: RefObject<ShaderEngine | null>;
  /** Telemetry goes to whoever registered here (the frame-time tile), not through React state. */
  statsSinkRef: RefObject<((s: FrameStats) => void) | null>;
};

/** Device pixel ratio (capped at 2), kept live: ResizeObserver doesn't fire when a window moves to another screen. */
function useDpr() {
  const read = () => Math.min(window.devicePixelRatio || 1, 2);
  const [dpr, setDpr] = useState(read);
  useEffect(() => {
    const mq = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    const on = () => setDpr(read());
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [dpr]);
  return dpr;
}

export function PosterCanvas({ state, fonts, engineRef, statsSinkRef }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [error, setError] = useState<string | null>(null);
  const [gpuLost, setGpuLost] = useState(false);
  /** Style whose shader is compiling; null when the poster is live. */
  const [loading, setLoading] = useState<number | null>(null);
  const [fontsReady, setFontsReady] = useState(false);
  const dpr = useDpr();

  // Engine lifetime.
  useEffect(() => {
    let engine: ShaderEngine;
    try {
      engine = new ShaderEngine(canvasRef.current!, (s) => statsSinkRef.current?.(s), setGpuLost, (style, err) => {
        setLoading(style);
        if (err) setError(err);
      });
    } catch (e) {
      // Deferred: setting state synchronously inside an effect body cascades a render.
      queueMicrotask(() => setError(e instanceof Error ? e.message : String(e)));
      return;
    }
    engineRef.current = engine;
    engine.start();
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, [engineRef, statsSinkRef]);

  // Every state change becomes spring targets; the engine interpolates at 60fps.
  useEffect(() => {
    engineRef.current?.setTargets(toEngineParams(state));
  }, [state, engineRef]);

  // Fit the poster into the stage at its aspect ratio.
  const aspect = ASPECT_RATIO[state.aspect];
  useEffect(() => {
    const el = stageRef.current!;
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      let w = width, h = width / aspect;
      if (h > height) [w, h] = [height * aspect, height];
      setBox({ w: Math.floor(w), h: Math.floor(h) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [aspect]);

  useEffect(() => {
    document.fonts.ready.then(() => setFontsReady(true));
  }, []);

  // Drawing buffers follow the displayed size.
  const w = Math.round(box.w * dpr), h = Math.round(box.h * dpr);
  useEffect(() => {
    if (!w) return;
    engineRef.current?.setSize(w, h);
    const o = overlayRef.current!;
    o.width = w;
    o.height = h;
  }, [w, h, engineRef]);

  // Typography redraws only when the words or their layout change, not on every knob tick.
  const { headline, sub, align } = state;
  useEffect(() => {
    const o = overlayRef.current!;
    if (!w || o.width !== w) return;
    const ctx = o.getContext('2d')!;
    ctx.clearRect(0, 0, w, h);
    drawTypography(ctx, { headline, sub, align, blend: 'normal' }, w, h, fonts, false);
  }, [w, h, headline, sub, align, fonts, fontsReady]);

  return (
    <div ref={stageRef} className="absolute inset-0 grid place-items-center">
      <div className="relative overflow-hidden rounded-[28px] bg-glass" style={{ width: box.w, height: box.h }}>
        <canvas ref={canvasRef} role="img" aria-label={`Generative poster: ${state.headline || 'untitled'}`} className="absolute inset-0 h-full w-full" />
        <canvas ref={overlayRef} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" style={{ mixBlendMode: effectiveBlend(state) }} />
        {loading !== null && !error && !gpuLost && (
          <div role="status" className="absolute inset-0 grid place-items-center bg-night/55 backdrop-blur-md">
            <div className="flex flex-col items-center gap-4">
              <div aria-hidden className="lumen-glow size-16 rounded-full" />
              <div className="h-[4px] w-40 overflow-hidden rounded-full bg-glass-2">
                <div className="lumen-scan h-full w-1/3 rounded-full" />
              </div>
              <p className="text-[13px] text-dim">
                Loading <span className="text-frost">{STYLES[loading]}</span>
              </p>
            </div>
          </div>
        )}
        {(error || gpuLost) && (
          <div role="status" className="absolute inset-0 grid place-items-center bg-glass p-6 text-center text-sm text-dim">
            {error ?? 'The graphics driver reset. Restoring the poster…'}
          </div>
        )}
      </div>
    </div>
  );
}
