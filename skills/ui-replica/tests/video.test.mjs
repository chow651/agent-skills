import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { analyzeFrame, analyzeFrames, cadence, motionWindows, parseRegions } from '../scripts/video.mjs';

// pngjs is installed for the scripts, not for the tests directory.
const require = createRequire(new URL('../scripts/package.json', import.meta.url));
const { PNG } = require('pngjs');

const W = 120;
const H = 80;

function frame(squares, { w = W, h = H, bg = [255, 255, 255] } = {}) {
  const png = new PNG({ width: w, height: h });
  for (let i = 0; i < w * h; i += 1) {
    png.data[i * 4] = bg[0];
    png.data[i * 4 + 1] = bg[1];
    png.data[i * 4 + 2] = bg[2];
    png.data[i * 4 + 3] = 255;
  }
  for (const s of squares) {
    for (let y = s.y; y < s.y + s.h; y += 1) {
      for (let x = s.x; x < s.x + s.w; x += 1) {
        const i = (y * w + x) * 4;
        png.data[i] = s.c[0];
        png.data[i + 1] = s.c[1];
        png.data[i + 2] = s.c[2];
      }
    }
  }
  return png;
}

const full = [{ name: 'all', x: 0, y: 0, w: W, h: H }];

// A 10x10 box stepping 8px per frame: the centroid has to track it, coverage stays put, and the
// ink box reports where the pixels actually are.
test('video: a moving box is measured by centroid, coverage and ink box', () => {
  const xs = [10, 18, 26, 34];
  const rows = xs.map((x) => analyzeFrame(frame([{ x, y: 20, w: 10, h: 10, c: [0, 0, 0] }]).data, W, H, full));
  const cx = rows.map((r) => r.all.centroid[0]);
  assert.deepEqual(cx.map((v) => Math.round(v - 4.5)), xs);
  for (const r of rows) assert.equal(r.all.coverage, +(100 / (W * H)).toFixed(4));
  assert.deepEqual(rows[0].all.inkBox, [10, 20, 19, 29]);
  assert.equal(rows[0].all.centroid[1], 24.5);
  assert.deepEqual(rows[0].all.meanColor, [0, 0, 0]);
});

test('video: an empty region reports no ink instead of a zero centroid', () => {
  const r = analyzeFrame(frame([{ x: 10, y: 10, w: 4, h: 4, c: [0, 0, 0] }]).data, W, H, [
    { name: 'empty', x: 60, y: 40, w: 20, h: 20 },
  ]);
  assert.deepEqual(r.empty, { coverage: 0, centroid: null, inkBox: null, meanColor: null });
});

test('video: light content on a dark frame is ink too', () => {
  const png = frame([{ x: 5, y: 5, w: 6, h: 6, c: [250, 250, 250] }], { bg: [8, 8, 8] });
  const r = analyzeFrame(png.data, W, H, full);
  assert.ok(r.all.coverage > 0.003, JSON.stringify(r.all));
  assert.ok(r.all.meanColor[0] > 200);
});

test('video: motion window starts at the first changed sample and ends at the last movement', () => {
  const step = 16.7;
  const samples = [10, 18, 26, 34, 34].map((x, i) => ({
    t: +(i * step).toFixed(1),
    regions: analyzeFrame(frame([{ x, y: 20, w: 10, h: 10, c: [0, 0, 0] }]).data, W, H, full),
  }));
  const win = motionWindows(samples);
  assert.equal(win.all.firstChangeMs, 16.7);
  // The box stops moving after the fourth sample, so the window ends there, not at the clip end.
  assert.equal(win.all.lastChangeMs, 50.1);
  assert.equal(win.all.durationMs, 33.4);
  // 8px in 16.7ms
  assert.ok(Math.abs(win.all.peakPxPerMs - 8 / 16.7) < 0.02, String(win.all.peakPxPerMs));
});

test('video: an appearing element counts as a change even without centroid movement', () => {
  const samples = [
    { t: 0, regions: analyzeFrame(frame([]).data, W, H, full) },
    { t: 33, regions: analyzeFrame(frame([{ x: 10, y: 20, w: 10, h: 10, c: [0, 0, 0] }]).data, W, H, full) },
    { t: 66, regions: analyzeFrame(frame([{ x: 10, y: 20, w: 10, h: 10, c: [0, 0, 0] }]).data, W, H, full) },
  ];
  const win = motionWindows(samples);
  assert.equal(win.all.firstChangeMs, 33);
  assert.equal(win.all.lastChangeMs, 33);
  assert.equal(win.all.durationMs, 0);
  assert.equal(win.all.startCoverage, 0);
});

test('video: analyzeFrames reads a directory of frames and derives the same windows', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'motion-video-frames-'));
  try {
    const xs = [12, 20, 28];
    for (let i = 0; i < xs.length; i += 1) {
      const png = frame([{ x: xs[i], y: 10, w: 8, h: 8, c: [0, 0, 0] }]);
      await writeFile(join(dir, `frame-${String(i + 1).padStart(4, '0')}.png`), PNG.sync.write(png));
    }
    const result = await analyzeFrames(dir, { regions: full, stepMs: 40 });
    assert.equal(result.samples.length, 3);
    assert.deepEqual(result.samples.map((s) => s.t), [0, 40, 80]);
    assert.equal(result.summary.all.firstChangeMs, 40);
    assert.equal(result.summary.all.durationMs, 40);
    const cxs = result.samples.map((s) => s.regions.all.centroid[0]);
    assert.ok(cxs[0] < cxs[1] && cxs[1] < cxs[2]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('video: region spec parses names and boxes and rejects malformed input', () => {
  const regions = parseRegions('hero:0,0,400,300;cta:600,500,200,80');
  assert.equal(regions.length, 2);
  assert.deepEqual(regions[1], { name: 'cta', x: 600, y: 500, w: 200, h: 80 });
  assert.throws(() => parseRegions('hero:0,0,400'), /bad region/);
  assert.throws(() => parseRegions(''), /need --regions/);
});

// A 30fps recording muxed at 60 reports a 16ms container interval while half its frames repeat.
// The cadence helper is what keeps "60 frames sampled" from being read as 60 distinct states.
test('video: duplicate frames are separated from the container frame rate', () => {
  const samples = [
    { t: 0, hash: 1 },
    { t: 16.6, hash: 1 },
    { t: 33.3, hash: 2 },
    { t: 50, hash: 2 },
    { t: 66.6, hash: 3 },
  ];
  const c = cadence(samples);
  assert.equal(c.sampled, 5);
  assert.equal(c.distinct, 3);
  assert.equal(c.duplicateRate, 0.4);
  // 66.6ms across 3 distinct states
  assert.equal(c.effectiveIntervalMs, 33.3);
  assert.deepEqual(cadence([{ t: 0 }]), { sampled: 1, distinct: 0, duplicateRate: 1, effectiveIntervalMs: null });
});
