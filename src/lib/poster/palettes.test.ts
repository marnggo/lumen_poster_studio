import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hexToHsv, hsvToHex } from './palettes.ts';

test('hex <-> hsv round-trips', () => {
  for (const hex of ['#000000', '#ffffff', '#e4572e', '#5b1a4a', '#00ff80', '#123456']) assert.equal(hsvToHex(...hexToHsv(hex)), hex);
});

test('hsv basics', () => {
  assert.deepEqual(hexToHsv('#ff0000'), [0, 1, 1]);
  assert.equal(hsvToHex(120, 1, 1), '#00ff00');
  assert.equal(hsvToHex(240, 0, 0.5), '#808080');
});
