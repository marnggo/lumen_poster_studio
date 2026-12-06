import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fraction, keyStep, snap } from './scrub.ts';

const r = { min: 0.2, max: 4, step: 0.01 };

test('snap rounds to step and clamps', () => {
  assert.equal(snap(1.234, r), 1.23);
  assert.equal(snap(-5, r), 0.2);
  assert.equal(snap(99, r), 4);
});

test('keyStep follows WAI-ARIA slider keys', () => {
  assert.equal(keyStep(1.2, 'ArrowUp', r), 1.21);
  assert.equal(keyStep(1.2, 'ArrowLeft', r), 1.19);
  assert.equal(keyStep(1.2, 'PageUp', r), 1.58);
  assert.equal(keyStep(1.2, 'Home', r), 0.2);
  assert.equal(keyStep(1.2, 'End', r), 4);
  assert.equal(keyStep(1.2, 'Enter', r), null);
  assert.equal(keyStep(4, 'ArrowUp', r), 4);
});

test('fraction maps the range to 0..1', () => {
  assert.equal(fraction(0.2, r), 0);
  assert.equal(fraction(4, r), 1);
});
