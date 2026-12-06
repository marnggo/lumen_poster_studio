import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeHash, encodeState } from './url.ts';
import { DEFAULT_STATE, type PosterState } from './state.ts';

test('round-trips state including unicode typography', () => {
  const s: PosterState = { ...DEFAULT_STATE, style: 3, scale: 2.345, seed: 4294967295, headline: 'Ünïcødé ✦ 東京', accent: '#ff00aa', blend: 'difference', aspect: 'poster' };
  const back = decodeHash('#s=' + encodeState(s));
  assert.deepEqual(back, s);
});

test('rejects garbage and clamps hostile values', () => {
  assert.equal(decodeHash(''), null);
  assert.equal(decodeHash('#s=%%%'), null);
  assert.equal(decodeHash('#s=bm90LWpzb24'), null); // "not-json"
  const hostile = btoa(JSON.stringify({ sc: 1e9, st: 99, ac: 'red;}', al: 'justify', h: 'x'.repeat(500), se: -5, gr: 'NaN' }));
  const s = decodeHash('#s=' + hostile.replace(/=+$/, ''))!;
  assert.equal(s.scale, 4);
  assert.equal(s.style, 7); // clamped to the last style
  assert.equal(s.accent, null);
  assert.equal(s.align, DEFAULT_STATE.align);
  assert.equal(s.headline.length, 80);
  assert.equal(s.seed, 0);
  assert.equal(s.grain, DEFAULT_STATE.grain);
});

test('round-trips playground layers and generated palettes', () => {
  const s: PosterState = {
    ...DEFAULT_STATE, style: 7, fold: 6, twist: -0.42, spin: -1, mapping: 1, pixel: 0.3, levels: 0.5,
    hue: 0.25, cycle: 2, hybrid: 4, hybridMix: 0.55, custom: ['#101820', '#2a4a6b', '#e07a5f', '#f4f1de'],
  };
  assert.deepEqual(decodeHash('#s=' + encodeState(s)), s);
});

test('old links without playground fields still open, with neutral layers', () => {
  const old = btoa(JSON.stringify({ v: 1, st: 2, sc: 1.5, pa: 3 })).replace(/=+$/, '');
  const s = decodeHash('#s=' + old)!;
  assert.equal(s.style, 2);
  assert.equal(s.fold, 0);
  assert.equal(s.mapping, 0);
  assert.equal(s.custom, null);
});

test('clamps hostile playground values', () => {
  const hostile = btoa(JSON.stringify({ fo: 99.7, sn: 1.4, mp: 9, cu: ['#fff', 'x', 1, null], hy: -3, cy: 2.6 })).replace(/=+$/, '');
  const s = decodeHash('#s=' + hostile)!;
  assert.equal(s.fold, 12);
  assert.equal(s.spin, 1); // integer turns only: anything else would break the seamless loop
  assert.equal(s.cycle, 3);
  assert.equal(s.mapping, 2);
  assert.equal(s.hybrid, 0);
  assert.equal(s.custom, null);
});
