import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluate } from '../scripts/verify.mjs';

// Synthetic offset-axis tracks: a reveal that opens at a scroll offset, then holds.
function axisTrack({ revealAt = 400, ramp = 400, step = 25 } = {}) {
  const samples = [];
  for (let s = 0; s <= 1600; s += step) {
    const p = Math.min(1, Math.max(0, (s - revealAt) / ramp));
    samples.push({
      s,
      t: s,
      els: {
        '.reveal': {
          x: 0, y: 100, w: 300, h: 120,
          style: { opacity: String(p), transform: `matrix(1, 0, 0, 1, 0, ${(1 - p) * 24})` },
        },
      },
    });
  }
  return { axis: 'scroll', selectors: ['.reveal'], samples };
}

test('scroll axis: identical tracks pass', () => {
  const r = evaluate(axisTrack(), axisTrack());
  assert.equal(r.axis, 'scroll');
  assert.equal(r.axisUnit, 'px');
  assert.equal(r.pass, true);
  assert.ok(r.tracks.some((t) => t.property === 'opacity'));
});

test('scroll axis: a reveal that opens 200px later fails', () => {
  const r = evaluate(axisTrack(), axisTrack({ revealAt: 600 }));
  assert.equal(r.pass, false);
  assert.ok(r.failedTracks.some((t) => t.property === 'opacity' && t.timingFail));
});

test('scroll axis: a slower ramp at the same offset fails on duration', () => {
  const r = evaluate(axisTrack(), axisTrack({ ramp: 900 }));
  assert.equal(r.pass, false);
  assert.ok(r.failedTracks.some((t) => t.property === 'opacity' || t.property === 'translateY'));
});

test('scroll axis: timing threshold is read in pixels', () => {
  const late = evaluate(axisTrack(), axisTrack({ revealAt: 460 }), { 'timing-threshold': 80 });
  assert.equal(late.pass, true, 'a 60px offset is inside an 80px tolerance');
  const fail = evaluate(axisTrack(), axisTrack({ revealAt: 460 }), { 'timing-threshold': 40 });
  assert.equal(fail.pass, false, 'a 60px offset is outside a 40px tolerance');
});

test('a time track and a scroll track do not silently compare', () => {
  // Guards against mixing axes: the reference decides the axis, and a time track has no `s`.
  const timeLike = {
    selectors: ['.reveal'],
    samples: axisTrack().samples.map((s) => ({ t: s.s, els: s.els })),
  };
  const r = evaluate(timeLike, timeLike);
  assert.equal(r.axis, 'time');
  assert.equal(r.axisUnit, 'ms');
  assert.equal(r.pass, true);
});
