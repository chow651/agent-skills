import assert from 'node:assert/strict';
import test from 'node:test';
import { runSelfTest } from '../scripts/verify.mjs';

test('canary suite fails late, reversed and hold-less clones', () => {
  const r = runSelfTest();
  const byName = Object.fromEntries(r.results.map((x) => [x.name, x]));
  assert.equal(byName['exact'].pass, true);
  assert.equal(byName['delayed-100ms'].pass, false);
  assert.equal(byName.reversed.pass, false);
  assert.equal(byName['no-hold'].pass, false);
  assert.equal(r.pass, true);
});
