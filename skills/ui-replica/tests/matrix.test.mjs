import assert from 'node:assert/strict';
import test from 'node:test';
import { captureMatrix } from '../scripts/lib.mjs';

test('matrix: a single combination keeps the caller directory', () => {
  const combos = captureMatrix({ viewport: '1440x900', dpr: '1', out: 'out/run' });
  assert.equal(combos.length, 1);
  assert.equal(combos[0].out, 'out/run');
  assert.equal(combos[0].viewport, '1440x900');
});

test('matrix: viewport and dpr lists expand into one directory per combination', () => {
  const combos = captureMatrix({ viewport: '1440x900,390x844', dpr: '1,2', out: 'out/run' });
  assert.equal(combos.length, 4);
  assert.deepEqual(combos.map((c) => c.out).sort(), [
    'out/run/1440x900',
    'out/run/1440x900@2x',
    'out/run/390x844',
    'out/run/390x844@2x',
  ].sort());
  assert.deepEqual(combos.map((c) => `${c.viewport}@${c.dpr}`), ['1440x900@1', '1440x900@2', '390x844@1', '390x844@2']);
});

test('matrix: defaults match a plain capture', () => {
  const combos = captureMatrix({ trigger: 'hover' });
  assert.equal(combos.length, 1);
  assert.equal(combos[0].viewport, '1440x900');
  assert.equal(combos[0].dpr, '1');
  assert.equal(combos[0].out, '.motion/hover');
});
