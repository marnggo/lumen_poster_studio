import { PALETTES, generatePalette } from './palettes.ts';
import { KNOB_KEYS, KNOBS, MODS, NEUTRAL_MODS, STYLES, STYLE_PRESETS, type Mapping, type PosterState, type StyleId } from './state.ts';

// How far shuffle may wander from each style's sweet spot (keeps results harmonious).
const SPREAD = { scale: 0.45, speed: 0.2, distortion: 0.3, grain: 0.25, contrast: 0.3 };

const r2 = (v: number) => Math.round(v * 100) / 100;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const between = (rand: () => number, a: number, b: number) => a + rand() * (b - a);
const seed32 = () => crypto.getRandomValues(new Uint32Array(1))[0];

function knobsNear(style: StyleId, rand: () => number, spread = 1) {
  const out = {} as Record<(typeof KNOB_KEYS)[number], number>;
  for (const k of KNOB_KEYS) {
    const { min, max } = KNOBS[k];
    out[k] = r2(clamp(STYLE_PRESETS[style][k] + (rand() * 2 - 1) * SPREAD[k] * spread, min, max));
  }
  return out;
}

/** Shuffle: new colours and seed, knobs re-rolled around the current style's sweet spot. */
export function shuffle(s: PosterState, reducedMotion: boolean, rand = Math.random): PosterState {
  const next: PosterState = { ...s, accent: null, seed: seed32(), ...knobsNear(s.style, rand) };
  if (rand() < 0.4) {
    next.custom = generatePalette(rand);
  } else {
    let p = s.palette;
    while (p === s.palette && !s.custom) p = Math.floor(rand() * PALETTES.length);
    next.palette = p;
    next.custom = null;
  }
  if (reducedMotion) next.speed = 0;
  return next;
}

/**
 * Surprise: anything goes. Each playground layer switches on independently, so the
 * combinations multiply (8 styles × 8 hybrids × 13 folds × 3 mappings × ...).
 */
export function surprise(s: PosterState, reducedMotion: boolean, rand = Math.random): PosterState {
  const style = Math.floor(rand() * STYLES.length) as StyleId;
  const chance = (p: number) => rand() < p;
  const next: PosterState = {
    ...s,
    ...NEUTRAL_MODS,
    style,
    ...knobsNear(style, rand, 1.4),
    seed: seed32(),
    accent: null,
    custom: chance(0.55) ? generatePalette(rand) : null,
    palette: Math.floor(rand() * PALETTES.length),
  };
  if (chance(0.4)) {
    next.hybrid = ((style + 1 + Math.floor(rand() * (STYLES.length - 1))) % STYLES.length) as StyleId; // never itself
    next.hybridMix = r2(between(rand, 0.25, 0.65));
  }
  if (chance(0.4)) next.fold = Math.floor(between(rand, 1, 13));
  if (chance(0.35)) next.mapping = (1 + Math.floor(rand() * 2)) as Mapping;
  if (chance(0.3)) next.twist = r2(between(rand, -0.8, 0.8));
  if (chance(0.25)) next.spin = rand() < 0.5 ? -1 : 1;
  if (chance(0.15)) next.pixel = r2(between(rand, 0.1, 0.6));
  if (chance(0.2)) next.levels = r2(between(rand, 0.3, 0.9));
  if (chance(0.15)) next.cycle = 1;
  if (chance(0.15)) next.hue = r2(rand());
  if (reducedMotion) Object.assign(next, { speed: 0, spin: 0, cycle: 0 });
  return next;
}

/** Remix: a small step from here. Continuous values drift; occasionally one discrete layer flips. */
export function remix(s: PosterState, reducedMotion: boolean, rand = Math.random): PosterState {
  const next: PosterState = { ...s };
  const nudge = (v: number, min: number, max: number, amt: number) => r2(clamp(v + (rand() * 2 - 1) * (max - min) * amt, min, max));
  for (const k of KNOB_KEYS) next[k] = nudge(s[k], KNOBS[k].min, KNOBS[k].max, 0.12);
  for (const k of ['twist', 'hue', 'hybridMix'] as const) if (s[k] !== 0) next[k] = nudge(s[k], MODS[k].min, MODS[k].max, 0.1);
  if (rand() < 0.35) next.seed = (s.seed + 1 + Math.floor(rand() * 9)) >>> 0;
  const flip = rand();
  if (flip < 0.15) next.fold = clamp(s.fold + (rand() < 0.5 ? -1 : 1), 0, 12);
  else if (flip < 0.25) next.mapping = ((s.mapping + 1) % 3) as Mapping;
  else if (flip < 0.35) {
    next.hybrid = Math.floor(rand() * STYLES.length) as StyleId;
    next.hybridMix = s.hybridMix || 0.35;
  }
  if (reducedMotion) Object.assign(next, { speed: 0, spin: 0, cycle: 0 });
  return next;
}
