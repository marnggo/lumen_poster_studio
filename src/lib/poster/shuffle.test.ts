import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generatePalette, hexToRgb } from './palettes.ts';
import { remix, shuffle, surprise } from './shuffle.ts';
import { DEFAULT_STATE, clampState } from './state.ts';

// Deterministic PRNG so failures reproduce.
function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
}
// WCAG relative luminance: linearise sRGB first.
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luma = (hex: string) => hexToRgb(hex).reduce((a, c, i) => a + lin(c) * [0.2126, 0.7152, 0.0722][i], 0);

test('generated palettes are valid hex and always ramp dark -> light', () => {
  const rand = rng(7);
  for (let i = 0; i < 500; i++) {
    const p = generatePalette(rand);
    assert.equal(p.length, 4);
    for (const c of p) assert.match(c, /^#[0-9a-f]{6}$/);
    for (let j = 1; j < 4; j++) assert.ok(luma(p[j]) > luma(p[j - 1]), `not ascending: ${p}`);
  }
});

test('surprise, remix and shuffle only produce states the URL boundary accepts unchanged', () => {
  const rand = rng(42);
  let s = DEFAULT_STATE;
  for (let i = 0; i < 300; i++) {
    s = [surprise, remix, shuffle][i % 3](s, false, rand);
    assert.deepEqual(clampState(s as unknown as Record<string, unknown>), s);
    assert.ok(Number.isInteger(s.spin) && Number.isInteger(s.cycle) && Number.isInteger(s.fold));
  }
});

test('reduced motion: randomisers never start motion', () => {
  const rand = rng(3);
  for (let i = 0; i < 100; i++) {
    for (const f of [surprise, remix, shuffle]) {
      const s = f(DEFAULT_STATE, true, rand);
      assert.equal(s.speed, 0);
      assert.equal(s.spin, 0);
      assert.equal(s.cycle, 0);
    }
  }
});
