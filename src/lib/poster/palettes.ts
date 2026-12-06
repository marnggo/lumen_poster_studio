// Curated 4-stop palettes, ordered dark -> light (the shader ramps across them in order).
export const PALETTES = [
  { name: 'Ember', stops: ['#120d1f', '#5b1a4a', '#e4572e', '#ffd8a8'] },
  { name: 'Lagoon', stops: ['#04151f', '#0b4f6c', '#01baef', '#e8f7ee'] },
  { name: 'Mono', stops: ['#0a0a0a', '#3a3a3a', '#a8a8a8', '#f2f2f2'] },
  { name: 'Sorbet', stops: ['#2b1055', '#d53a9d', '#ff9a8b', '#fff1d6'] },
  { name: 'Acid', stops: ['#0d0d0d', '#1f3d0c', '#b6ff3b', '#f4ffe0'] },
  { name: 'Dusk', stops: ['#0f1028', '#3a2e6e', '#c86b98', '#f6c28b'] },
  { name: 'Cobalt', stops: ['#050a30', '#1c3faa', '#6f9ceb', '#f5f1e8'] },
  { name: 'Rust', stops: ['#1a0f0a', '#7a2e12', '#d98c3f', '#efe2c8'] },
] as const;

export const HEX_RE = /^#[0-9a-f]{6}$/i;

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1);

/** Hex -> [hue 0..360, saturation 0..1, value 0..1], for the colour picker. */
export function hexToHsv(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex);
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, max ? d / max : 0, max];
}

export function hsvToHex(h: number, s: number, v: number): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round(clamp01(v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16).padStart(2, '0');
  };
  return `#${f(5)}${f(3)}${f(1)}`;
}

function oklchToLinear(L: number, C: number, h: number) {
  const a = C * Math.cos((h * Math.PI) / 180), b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/**
 * OKLCH -> sRGB hex. Out-of-gamut colours lose chroma, never lightness: clipping channels instead
 * would darken bright saturated stops and break the palette's dark -> light ramp.
 */
export function oklchToHex(L: number, C: number, h: number): string {
  let lin = oklchToLinear(L, C, h);
  for (let i = 0; i < 30 && lin.some((c) => c < 0 || c > 1); i++) lin = oklchToLinear(L, (C *= 0.85), h);
  return '#' + lin.map((c) => {
    const v = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.max(c, 0) ** (1 / 2.4) - 0.055;
    return Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0');
  }).join('');
}

// Hue offsets per stop (dark -> light) for each harmony. Lightness climbs so the ramp always reads.
const HARMONIES = [
  [0, 20, 40, 55], // analogous
  [0, 0, 180, 200], // complementary
  [0, 120, 240, 260], // triad
  [-30, 0, 150, 30], // split
  [200, 0, 0, 30], // cold shadow, warm light
];

/** Endless palettes: a random harmony in OKLCH, so every result has a readable dark -> light ramp. */
export function generatePalette(rand: () => number = Math.random): string[] {
  const base = rand() * 360;
  const offs = HARMONIES[Math.floor(rand() * HARMONIES.length)];
  const chroma = 0.08 + rand() * 0.14;
  const L = [0.16 + rand() * 0.06, 0.38 + rand() * 0.1, 0.66 + rand() * 0.12, 0.93 + rand() * 0.05];
  const C = [chroma * 0.5, chroma, chroma * 1.25, chroma * 0.35];
  return L.map((l, i) => oklchToHex(l, C[i], base + offs[i]));
}
