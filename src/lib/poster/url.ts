import { clampState, type PosterState } from './state.ts';

// Short keys keep share links compact. Format: #s=<base64url(JSON)>
const SHORT: Record<string, keyof PosterState> = {
  v: 'v', st: 'style', sc: 'scale', sp: 'speed', di: 'distortion', gr: 'grain', co: 'contrast',
  pa: 'palette', ac: 'accent', se: 'seed', h: 'headline', sb: 'sub', al: 'align', bl: 'blend', as: 'aspect',
  fo: 'fold', tw: 'twist', sn: 'spin', mp: 'mapping', px: 'pixel', lv: 'levels', hu: 'hue', cy: 'cycle',
  hy: 'hybrid', hm: 'hybridMix', cu: 'custom',
};
const LONG = Object.fromEntries(Object.entries(SHORT).map(([s, l]) => [l, s])) as Record<keyof PosterState, string>;

const round = (n: number) => Math.round(n * 1000) / 1000;

export function encodeState(s: PosterState): string {
  const out: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(s)) out[LONG[k as keyof PosterState]] = typeof val === 'number' && k !== 'seed' ? round(val) : val;
  const bytes = new TextEncoder().encode(JSON.stringify(out));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Returns null when the hash has no state or is garbage (caller falls back to defaults). */
export function decodeHash(hash: string): PosterState | null {
  const m = /[#&]s=([A-Za-z0-9_-]+)/.exec(hash);
  if (!m) return null;
  try {
    const bin = atob(m[1].replace(/-/g, '+').replace(/_/g, '/'));
    const json: unknown = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    if (!json || typeof json !== 'object' || Array.isArray(json)) return null;
    const raw: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(json)) if (SHORT[k]) raw[SHORT[k]] = val;
    return clampState(raw);
  } catch {
    return null;
  }
}
