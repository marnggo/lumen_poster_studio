import { HEX_RE, PALETTES, hexToRgb } from './palettes.ts';

export const STYLES = [
  'Grain Gradient', 'Flow Field', 'Halftone Dots', 'Liquid Chrome',
  'Topo Contours', 'Glass Cells', 'Ripple Moiré', 'Truchet Weave',
] as const;
export type StyleId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type Align = 'left' | 'center' | 'right';
export type Blend = 'normal' | 'difference' | 'overlay';
export type Aspect = 'landscape' | 'poster';
/** How screen space is folded before a style samples it. */
export const MAPPINGS = ['Plane', 'Polar', 'Tiles'] as const;
export type Mapping = 0 | 1 | 2;

export type PosterState = {
  v: 1;
  style: StyleId;
  scale: number;
  speed: number;
  distortion: number;
  grain: number;
  contrast: number;
  // Space: applied to every style, so they compose with all of them.
  fold: number; // 0 off, 1 mirror, 2..12 kaleidoscope wedges
  twist: number; // -1..1 swirl
  spin: number; // integer turns per loop (keeps the loop seamless)
  mapping: Mapping;
  // Texture: post-processing on the final colour.
  pixel: number; // 0 off .. 1 chunky
  levels: number; // 0 off .. 1 = 2 colour levels
  hue: number; // 0..1 static hue rotation
  cycle: number; // integer hue cycles per loop
  hybrid: StyleId; // second style blended over the first
  hybridMix: number;
  palette: number;
  custom: string[] | null; // generated 4-stop palette, overrides `palette`
  accent: string | null; // overrides the third (vivid) palette stop
  seed: number; // uint32
  headline: string;
  sub: string;
  align: Align;
  blend: Blend;
  aspect: Aspect;
};

export const KNOBS = {
  scale: { label: 'Scale', min: 0.2, max: 4, step: 0.01 },
  speed: { label: 'Flow Speed', min: 0, max: 1, step: 0.01 },
  distortion: { label: 'Warp', min: 0, max: 1, step: 0.01 },
  grain: { label: 'Film Grain', min: 0, max: 1, step: 0.01 },
  contrast: { label: 'Contrast', min: 0.5, max: 2, step: 0.01 },
} as const;
export type KnobKey = keyof typeof KNOBS;
export const KNOB_KEYS = Object.keys(KNOBS) as KnobKey[];

/** Playground parameters. `int` ones are discrete (no spring, no fractional values). */
export const MODS = {
  fold: { label: 'Symmetry', min: 0, max: 12, step: 1 },
  twist: { label: 'Twist', min: -1, max: 1, step: 0.01 },
  spin: { label: 'Spin', min: -2, max: 2, step: 1 },
  pixel: { label: 'Pixelate', min: 0, max: 1, step: 0.01 },
  levels: { label: 'Posterize', min: 0, max: 1, step: 0.01 },
  hue: { label: 'Hue shift', min: 0, max: 1, step: 0.01 },
  cycle: { label: 'Hue cycles', min: 0, max: 3, step: 1 },
  hybridMix: { label: 'Mix', min: 0, max: 1, step: 0.01 },
} as const;
export type ModKey = keyof typeof MODS;
export const MOD_KEYS = Object.keys(MODS) as ModKey[];

export const ALIGNS: readonly Align[] = ['left', 'center', 'right'];
export const BLENDS: readonly Blend[] = ['normal', 'difference', 'overlay'];
export const ASPECTS: readonly Aspect[] = ['landscape', 'poster'];
export const ASPECT_RATIO: Record<Aspect, number> = { landscape: 16 / 9, poster: 4 / 5 };
// Both are 4K-class: 3840 on the long edge.
export const EXPORT_SIZE: Record<Aspect, [number, number]> = { landscape: [3840, 2160], poster: [3072, 3840] };
export const VIDEO_SIZE: Record<Aspect, [number, number]> = { landscape: [1920, 1080], poster: [1080, 1350] };
export const MAX_HEADLINE = 80;
export const MAX_SUB = 120;

/** Per-style sweet spots: a style's first visit springs the knobs here (morph, not hard cut). */
export const STYLE_PRESETS: Record<StyleId, Record<KnobKey, number>> = {
  0: { scale: 1.2, speed: 0.35, distortion: 0.6, grain: 0.45, contrast: 1.1 },
  1: { scale: 1.6, speed: 0.4, distortion: 0.55, grain: 0.2, contrast: 1.4 },
  2: { scale: 1.4, speed: 0.3, distortion: 0.35, grain: 0.1, contrast: 1.2 },
  3: { scale: 1.0, speed: 0.3, distortion: 0.5, grain: 0.15, contrast: 1.2 },
  4: { scale: 1.1, speed: 0.3, distortion: 0.45, grain: 0.15, contrast: 1.3 },
  5: { scale: 1.3, speed: 0.35, distortion: 0.4, grain: 0.2, contrast: 1.2 },
  6: { scale: 1.2, speed: 0.4, distortion: 0.3, grain: 0.15, contrast: 1.3 },
  7: { scale: 1.5, speed: 0.3, distortion: 0.4, grain: 0.1, contrast: 1.3 },
};

export const NEUTRAL_MODS = { fold: 0, twist: 0, spin: 0, mapping: 0 as Mapping, pixel: 0, levels: 0, hue: 0, cycle: 0, hybrid: 0 as StyleId, hybridMix: 0 };

export const DEFAULT_STATE: PosterState = {
  v: 1,
  style: 0,
  ...STYLE_PRESETS[0],
  ...NEUTRAL_MODS,
  palette: 0,
  custom: null,
  accent: null,
  seed: 1337,
  headline: 'Signals in the Noise',
  sub: 'Campaign 2027 · Vol. 01',
  align: 'left',
  blend: 'normal',
  aspect: 'landscape',
};

const num = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const int = (v: unknown, min: number, max: number, fallback: number) => Math.round(num(v, min, max, fallback));
const str = (v: unknown, max: number, fallback: string) => (typeof v === 'string' ? v.slice(0, max) : fallback);
const pick = <T,>(v: unknown, options: readonly T[], fallback: T) => (options.includes(v as T) ? (v as T) : fallback);
const hex = (v: unknown) => (typeof v === 'string' && HEX_RE.test(v) ? v.toLowerCase() : null);

/** Trust boundary: turn anything (decoded URL JSON) into a valid PosterState. Old links lack mods: they get neutral ones. */
export function clampState(raw: Record<string, unknown>): PosterState {
  const d = DEFAULT_STATE;
  const knobs = {} as Record<KnobKey, number>;
  for (const k of KNOB_KEYS) knobs[k] = num(raw[k], KNOBS[k].min, KNOBS[k].max, d[k]);
  const mods = {} as Record<ModKey, number>;
  for (const k of MOD_KEYS) {
    const m = MODS[k];
    mods[k] = m.step === 1 ? int(raw[k], m.min, m.max, d[k]) : num(raw[k], m.min, m.max, d[k]);
  }
  const custom = Array.isArray(raw.custom) && raw.custom.length === 4 ? raw.custom.map(hex) : null;
  return {
    v: 1,
    style: int(raw.style, 0, STYLES.length - 1, d.style) as StyleId,
    ...knobs,
    ...mods,
    mapping: int(raw.mapping, 0, MAPPINGS.length - 1, d.mapping) as Mapping,
    hybrid: int(raw.hybrid, 0, STYLES.length - 1, d.hybrid) as StyleId,
    palette: int(raw.palette, 0, PALETTES.length - 1, d.palette),
    custom: custom && custom.every(Boolean) ? (custom as string[]) : null,
    accent: hex(raw.accent),
    seed: int(raw.seed, 0, 0xffffffff, d.seed),
    headline: str(raw.headline, MAX_HEADLINE, d.headline),
    sub: str(raw.sub, MAX_SUB, d.sub),
    align: pick(raw.align, ALIGNS, d.align),
    blend: pick(raw.blend, BLENDS, d.blend),
    aspect: pick(raw.aspect, ASPECTS, d.aspect),
  };
}

/** Difference over Liquid Chrome's near-white highlights cancels the type out, so chrome never gets it. */
export const blendAllowed = (style: StyleId, b: Blend) => !(b === 'difference' && style === 3);
export const effectiveBlend = (s: Pick<PosterState, 'style' | 'blend'>): Blend => (blendAllowed(s.style, s.blend) ? s.blend : 'normal');

/** mulberry32: deterministic seed -> domain offset in noise space. */
export function seedOffset(seed: number): [number, number] {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return [next() * 64, next() * 64];
}

export function posterColors(s: Pick<PosterState, 'palette' | 'accent' | 'custom'>): string[] {
  const stops: string[] = [...(s.custom ?? PALETTES[s.palette].stops)];
  if (s.accent) stops[2] = s.accent;
  return stops;
}

export function toEngineParams(s: PosterState) {
  return {
    style: s.style,
    scale: s.scale,
    speed: s.speed,
    distortion: s.distortion,
    grain: s.grain,
    contrast: s.contrast,
    twist: s.twist,
    pixel: s.pixel,
    levels: s.levels,
    hue: s.hue,
    hybridMix: s.hybrid === s.style ? 0 : s.hybridMix,
    fold: s.fold,
    spin: s.spin,
    mapping: s.mapping,
    cycle: s.cycle,
    hybrid: s.hybrid,
    colors: posterColors(s).flatMap(hexToRgb),
    seed: seedOffset(s.seed),
  };
}
