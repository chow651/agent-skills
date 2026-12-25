import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { launchBrowser } from '../scripts/lib.mjs';
import { capture } from '../scripts/capture.mjs';
import { seriesFor } from '../scripts/compare.mjs';
import { serve } from './serve.mjs';

const copy = { launchBrowser };

async function series(dir, selector, key) {
  const track = JSON.parse(await readFile(join(dir, 'track.json'), 'utf8'));
  return seriesFor(track, selector, key).map(([, value]) => value);
}

// A move trigger has to sample the pointer's path. Landing on the target once gives a single
// value and no curve, which is why the parallax case exists.
test('move: the pointer path drives a per-frame parallax', { timeout: 120000 }, async () => {
  const { server, port } = await serve();
  const tmp = await mkdtemp(join(tmpdir(), 'motion-move-'));
  try {
    const dir = join(tmp, 'move');
    await capture({
      url: `http://127.0.0.1:${port}/move.html`,
      selector: '#box',
      target: '#box',
      trigger: 'move',
      'move-ms': '600',
      duration: '700',
      fps: '30',
      viewport: '900x500',
      track: '#box',
      out: dir,
    }, copy);
    const xs = await series(dir, '#box', 'translateX');
    assert.ok(xs.length > 5, `expected several frames, got ${xs.length}`);
    assert.ok(xs[0] < 120, `first sample should be near the left edge, got ${xs[0]}`);
    assert.ok(xs[xs.length - 1] - xs[0] > 200, `the sweep should travel, got ${xs[0]} -> ${xs[xs.length - 1]}`);
    const cap = JSON.parse(await readFile(join(dir, 'capture.json'), 'utf8'));
    assert.equal(cap.trigger, 'move');
    assert.equal(cap.dpr, 1);
  } finally {
    await rm(tmp, { recursive: true, force: true });
    await new Promise((r) => server.close(r));
  }
});

test('drag: press, travel by --drag-dx, release without resetting', { timeout: 120000 }, async () => {
  const { server, port } = await serve();
  const tmp = await mkdtemp(join(tmpdir(), 'motion-drag-'));
  try {
    const dir = join(tmp, 'drag');
    await capture({
      url: `http://127.0.0.1:${port}/drag.html`,
      selector: '#knob',
      target: '#knob',
      trigger: 'drag',
      'drag-ms': '500',
      'drag-dx': '220',
      duration: '900',
      fps: '30',
      viewport: '900x500',
      track: '#knob',
      out: dir,
    }, copy);
    const xs = await series(dir, '#knob', 'translateX');
    const peak = Math.max(...xs);
    assert.ok(peak > 150, `the knob should follow the pointer, peak ${peak}`);
    assert.ok(Math.abs(xs[xs.length - 1] - peak) < 20, `release must not snap back, saw ${xs[xs.length - 1]} vs ${peak}`);
  } finally {
    await rm(tmp, { recursive: true, force: true });
    await new Promise((r) => server.close(r));
  }
});

test('leave: hover is entered first and the hover-out transition is the measured part', { timeout: 120000 }, async () => {
  const { server, port } = await serve();
  const tmp = await mkdtemp(join(tmpdir(), 'motion-leave-'));
  try {
    const dir = join(tmp, 'leave');
    await capture({
      url: `http://127.0.0.1:${port}/leave.html`,
      selector: '#box',
      target: '#box',
      trigger: 'leave',
      duration: '700',
      fps: '30',
      viewport: '900x500',
      track: '#box',
      out: dir,
    }, copy);
    const opacities = await series(dir, '#box', 'opacity');
    const min = Math.min(...opacities);
    const last = opacities[opacities.length - 1];
    assert.ok(min < 0.5, `the hover state must be entered first, min ${min}`);
    assert.ok(last > 0.9, `the hover-out must finish visible, last ${last}`);
  } finally {
    await rm(tmp, { recursive: true, force: true });
    await new Promise((r) => server.close(r));
  }
});

test('click: a soft route change keeps the clock and is recorded as navigation', { timeout: 120000 }, async () => {
  const { server, port } = await serve();
  const tmp = await mkdtemp(join(tmpdir(), 'motion-nav-'));
  try {
    const dir = join(tmp, 'nav');
    await capture({
      url: `http://127.0.0.1:${port}/nav.html`,
      selector: '#go',
      target: '#go',
      trigger: 'click',
      duration: '500',
      fps: '30',
      viewport: '900x500',
      track: '#panel',
      out: dir,
    }, copy);
    const cap = JSON.parse(await readFile(join(dir, 'capture.json'), 'utf8'));
    assert.notEqual(cap.navigation.from, cap.navigation.to, 'the URL change must be recorded');
    assert.equal(cap.navigation.survivedContext, true, 'a soft navigation keeps the injected clock');
    const xs = await series(dir, '#panel', 'translateX');
    assert.ok(Math.abs(xs[xs.length - 1] - 50) < 2, `the route transition must be measured, last ${xs[xs.length - 1]}`);
  } finally {
    await rm(tmp, { recursive: true, force: true });
    await new Promise((r) => server.close(r));
  }
});

// Open shadow roots are rendered but invisible to document.querySelector and to page.locator.
// Both the clip and the track have to resolve through the boundary.
test('shadow: a selector inside an open shadow root is captured and tracked', { timeout: 120000 }, async () => {
  const { server, port } = await serve();
  const tmp = await mkdtemp(join(tmpdir(), 'motion-shadow-'));
  try {
    const dir = join(tmp, 'shadow');
    await capture({
      url: `http://127.0.0.1:${port}/shadow.html`,
      selector: '#box',
      target: '#box',
      trigger: 'none',
      duration: '700',
      fps: '30',
      viewport: '900x500',
      track: '#box',
      out: dir,
    }, copy);
    const cap = JSON.parse(await readFile(join(dir, 'capture.json'), 'utf8'));
    assert.ok(Math.abs(cap.clip.width - 248) < 2, `clip should be the shadow box plus padding, got ${JSON.stringify(cap.clip)}`);
    const spec = JSON.parse(await readFile(join(dir, 'motion-spec.json'), 'utf8'));
    assert.equal(spec.elements[0].found, true, 'the tracked element must resolve through the shadow root');
    const xs = await series(dir, '#box', 'translateX');
    assert.ok(xs.length > 3);
    assert.ok(Math.abs(xs[xs.length - 1] - 60) < 2, `the shadow element's transform must be tracked, last ${xs[xs.length - 1]}`);
  } finally {
    await rm(tmp, { recursive: true, force: true });
    await new Promise((r) => server.close(r));
  }
});
