import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { launchBrowser } from '../scripts/lib.mjs';
import { capture } from '../scripts/capture.mjs';
import { probe } from '../scripts/probe.mjs';
import { verify } from '../scripts/verify.mjs';

const fixture = new URL('./fixture/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

function serve() {
  return new Promise((resolve) => {
    const server = createServer(async (req, res) => {
      const name = req.url === '/' ? 'index.html' : req.url.replace(/^\//, '');
      try {
        const body = await readFile(join(fixture, name));
        res.writeHead(200, { 'content-type': name.endsWith('.html') ? 'text/html' : 'text/plain' });
        res.end(body);
      } catch {
        res.writeHead(404);
        res.end('not found');
      }
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

const copy = { launchBrowser };
const opts = {
  selector: '.brand',
  trigger: 'hover',
  duration: '1000',
  'pre-roll': '200',
  fps: '60',
  viewport: '900x500',
  track: '.brand,.flower,.word',
};

test('capture and verify: exact fixture passes, slow fixture fails', { timeout: 120000 }, async () => {
  const { server, port } = await serve();
  const base = `http://127.0.0.1:${port}`;
  const tmp = await mkdtemp(join(tmpdir(), 'motion-replica-'));
  try {
    const ref = join(tmp, 'ref');
    const exact = join(tmp, 'exact');
    const slow = join(tmp, 'slow');
    await capture({ ...opts, url: `${base}/index.html`, out: ref }, copy);
    await capture({ ...opts, url: `${base}/index.html`, out: exact }, copy);
    await capture({ ...opts, url: `${base}/slow.html`, out: slow }, copy);

    const good = await verify({ ref, clone: exact, out: join(tmp, 'good'), 'exit-code': false });
    assert.equal(good.pass.overall, true, JSON.stringify(good.pass));
    assert.ok(good.track.tracks.length >= 2);

    const bad = await verify({ ref, clone: slow, out: join(tmp, 'bad'), 'exit-code': false });
    assert.equal(bad.pass.overall, false, 'a 200ms flower difference must fail');
    assert.ok(bad.track.failedTracks.length > 0);
  } finally {
    await rm(tmp, { recursive: true, force: true });
    await new Promise((resolve) => server.close(resolve));
  }
});

// Scroll as a trigger: the reveal opens when the element scrolls into view, then it runs
// on the time axis like any other transition.
const scrollTriggerOpts = {
  selector: '.reveal',
  target: '.reveal',
  trigger: 'scroll',
  duration: '900',
  fps: '60',
  viewport: '900x500',
  track: '.reveal',
};

test('scroll trigger: exact passes, a slower reveal fails', { timeout: 180000 }, async () => {
  const { server, port } = await serve();
  const base = `http://127.0.0.1:${port}`;
  const tmp = await mkdtemp(join(tmpdir(), 'motion-replica-scroll-'));
  try {
    const ref = join(tmp, 'ref');
    const exact = join(tmp, 'exact');
    const slow = join(tmp, 'slow');
    await capture({ ...scrollTriggerOpts, url: `${base}/scroll.html`, out: ref }, copy);
    await capture({ ...scrollTriggerOpts, url: `${base}/scroll.html`, out: exact }, copy);
    await capture({ ...scrollTriggerOpts, url: `${base}/scroll-slow.html`, out: slow }, copy);

    const refCap = JSON.parse(await readFile(join(ref, 'capture.json'), 'utf8'));
    assert.equal(refCap.trigger, 'scroll');
    assert.ok(refCap.scrollTrigger.actual > 500, 'the trigger must have scrolled the page');
    const refTrack = JSON.parse(await readFile(join(ref, 'track.json'), 'utf8'));
    const opacities = refTrack.samples.map((s) => Number(s.els['.reveal'].style.opacity));
    assert.ok(Math.min(...opacities) < 0.2, `reveal should start hidden, saw ${Math.min(...opacities)}`);
    assert.ok(Math.max(...opacities) > 0.9, `reveal should finish visible, saw ${Math.max(...opacities)}`);

    const good = await verify({ ref, clone: exact, out: join(tmp, 'good'), 'exit-code': false });
    assert.equal(good.pass.overall, true, JSON.stringify(good.pass));

    const bad = await verify({ ref, clone: slow, out: join(tmp, 'bad'), 'exit-code': false });
    assert.equal(bad.pass.overall, false, 'a 700ms reveal must fail against a 400ms one');
    assert.ok(bad.track.failedTracks.length > 0);
  } finally {
    await rm(tmp, { recursive: true, force: true });
    await new Promise((resolve) => server.close(resolve));
  }
});

// Offset axis: pinned elements have no animation timeline, so they are compared by
// scroll offset instead of time.
const scrollAxisOpts = {
  selector: '.pinned',
  target: '.pinned',
  trigger: 'none',
  axis: 'scroll',
  'scroll-from': '0',
  'scroll-to': 'max',
  'scroll-step': '100',
  fps: '60',
  viewport: '900x500',
  track: '.pinned',
};

test('scroll axis: sticky passes, a static clone fails', { timeout: 180000 }, async () => {
  const { server, port } = await serve();
  const base = `http://127.0.0.1:${port}`;
  const tmp = await mkdtemp(join(tmpdir(), 'motion-replica-axis-'));
  try {
    const ref = join(tmp, 'ref');
    const exact = join(tmp, 'exact');
    const stat = join(tmp, 'static');
    await capture({ ...scrollAxisOpts, url: `${base}/scroll.html`, out: ref }, copy);
    await capture({ ...scrollAxisOpts, url: `${base}/scroll.html`, out: exact }, copy);
    await capture({ ...scrollAxisOpts, url: `${base}/scroll-static.html`, out: stat }, copy);

    const refTrack = JSON.parse(await readFile(join(ref, 'track.json'), 'utf8'));
    assert.equal(refTrack.axis, 'scroll');
    assert.ok(refTrack.samples.length > 5);
    assert.ok(refTrack.samples.every((s) => typeof s.s === 'number'), 'samples carry a scroll offset');

    const good = await verify({ ref, clone: exact, out: join(tmp, 'good'), 'exit-code': false });
    assert.equal(good.pass.overall, true, JSON.stringify(good.pass));
    assert.equal(good.track.axis, 'scroll');
    assert.equal(good.frames.skipped, true, 'scroll axis has no frame sequence');

    const bad = await verify({ ref, clone: stat, out: join(tmp, 'bad'), 'exit-code': false });
    assert.equal(bad.pass.overall, false, 'a static box must fail against a pinned one');
    assert.ok(bad.track.failedTracks.some((t) => t.property === 'y'), 'the vertical offset must be the failing property');
  } finally {
    await rm(tmp, { recursive: true, force: true });
    await new Promise((resolve) => server.close(resolve));
  }
});

// Layers: the blur sits on a child of the fixed header, and the header itself is plain. A scan
// that only reads the target's own computed style finds nothing here, which is exactly how a
// page with a real blur gets reported as having none.
test('layers: a blur on a header child is recorded for a plain target', { timeout: 120000 }, async () => {
  const { server, port } = await serve();
  const base = `http://127.0.0.1:${port}`;
  const tmp = await mkdtemp(join(tmpdir(), 'motion-replica-layers-'));
  try {
    const dir = join(tmp, 'ref');
    await capture({
      selector: '#target', target: '#target', trigger: 'none', duration: '300', fps: '30',
      viewport: '900x500', track: '#target', url: `${base}/layers.html`, out: dir,
    }, copy);

    const layers = JSON.parse(await readFile(join(dir, 'layers.json'), 'utf8'));
    assert.equal(layers.found, true);
    const blur = layers.layers.find((l) => /blur-child/.test(l.selector));
    assert.ok(blur, `the child blur layer must be recorded, saw ${JSON.stringify(layers.layers.map((l) => l.selector))}`);
    assert.match(blur.paint.backdropFilter, /blur\(12px\)/);
    assert.match(blur.paint.maskImage, /linear-gradient/);
    assert.equal(blur.pointerEvents, 'none');
    assert.equal(blur.inTarget, false);
    assert.equal(blur.overlapsTarget, true, 'the blur must be reported as painting over the target');
    assert.equal(layers.hitStack.length, 3, 'the hit stack is recorded next to the scan');

    const spec = JSON.parse(await readFile(join(dir, 'motion-spec.json'), 'utf8'));
    assert.ok(spec.overlays.some((o) => /blur-child/.test(o.selector)), 'motion-spec must carry the overlay summary');
  } finally {
    await rm(tmp, { recursive: true, force: true });
    await new Promise((resolve) => server.close(resolve));
  }
});

// Text split: inline-block characters break kerning, so the rendered line is wider than the
// same string measured on a canvas. Inline characters keep the width and earn no warning.
// Magnitude is font dependent: 25px with Geist at 44px, about 2px with this container's
// fallback font. The gate is 1px, and the clean side measured 0.30px.
test('text split: inline-block characters drift from the measured text width', { timeout: 180000 }, async () => {
  const { server, port } = await serve();
  const base = `http://127.0.0.1:${port}`;
  const tmp = await mkdtemp(join(tmpdir(), 'motion-replica-split-'));
  const splitOpts = {
    selector: '#h', target: '#h', trigger: 'none', duration: '200', fps: '30',
    viewport: '900x500', track: '#h',
  };
  try {
    const block = join(tmp, 'block');
    const inline = join(tmp, 'inline');
    await capture({ ...splitOpts, url: `${base}/split-inlineblock.html`, out: block }, copy);
    await capture({ ...splitOpts, url: `${base}/split-inline.html`, out: inline }, copy);

    const blockCap = JSON.parse(await readFile(join(block, 'capture.json'), 'utf8'));
    const inlineCap = JSON.parse(await readFile(join(inline, 'capture.json'), 'utf8'));
    assert.equal(blockCap.textSplit.length, 1, `inline-block split must be flagged, saw ${JSON.stringify(blockCap.textSplit)}`);
    assert.ok(blockCap.textSplit[0].drift > 1, `drift should be clearly positive, saw ${blockCap.textSplit[0].drift}`);
    assert.equal(inlineCap.textSplit.length, 0, `inline split must stay clean, saw ${JSON.stringify(inlineCap.textSplit)}`);

    // A drifted split invalidates width comparisons against the other side, so verify refuses
    // the mixed pair. Equal drift on both sides stays comparable and is reported as a note.
    const mixed = await verify({ ref: block, clone: inline, out: join(tmp, 'mixed'), 'exit-code': false });
    assert.equal(mixed.pass.setup, false);
    assert.ok(mixed.setupWarnings.some((w) => /text split drift/.test(w)), JSON.stringify(mixed.setupWarnings));

    const sameSplit = await verify({ ref: block, clone: block, out: join(tmp, 'same'), 'exit-code': false });
    assert.equal(sameSplit.pass.overall, true, JSON.stringify(sameSplit.pass));
    assert.ok(sameSplit.notes.some((n) => /comparable to each other/.test(n)), JSON.stringify(sameSplit.notes));
  } finally {
    await rm(tmp, { recursive: true, force: true });
    await new Promise((resolve) => server.close(resolve));
  }
});

// Inert: a transform on a non-replaced inline box is interpolated and readable through
// getComputedStyle, but nothing moves on screen. Verifying such a capture against itself must
// fail, and the same motion on an inline-block box must pass.
test('inert: a transform the browser cannot paint is reported instead of verified', { timeout: 180000 }, async () => {
  const { server, port } = await serve();
  const base = `http://127.0.0.1:${port}`;
  const tmp = await mkdtemp(join(tmpdir(), 'motion-replica-inert-'));
  const inertOpts = {
    selector: '.area', target: '.area', trigger: 'hover', duration: '700', fps: '30',
    viewport: '900x500', track: '#dot',
  };
  try {
    const inline = join(tmp, 'inline');
    const block = join(tmp, 'block');
    await capture({ ...inertOpts, url: `${base}/inert.html`, out: inline }, copy);
    await capture({ ...inertOpts, url: `${base}/inert-block.html`, out: block }, copy);

    const inlineSpec = JSON.parse(await readFile(join(inline, 'motion-spec.json'), 'utf8'));
    const inlineEl = inlineSpec.elements.find((e) => e.selector === '#dot');
    assert.equal(inlineEl.display, 'inline');
    assert.ok(inlineEl.inertProperties.includes('translateY'), JSON.stringify(inlineEl));

    const blockSpec = JSON.parse(await readFile(join(block, 'motion-spec.json'), 'utf8'));
    const blockEl = blockSpec.elements.find((e) => e.selector === '#dot');
    assert.deepEqual(blockEl.inertProperties, []);

    const shapeOnly = await verify({ ref: inline, clone: inline, out: join(tmp, 'self'), 'exit-code': false });
    assert.equal(shapeOnly.pass.overall, false, 'a self-verify must not certify an unpainted transform');
    assert.ok(shapeOnly.inert.failures.some((f) => f.property === 'translateY'), JSON.stringify(shapeOnly.inert));

    const control = await verify({ ref: block, clone: block, out: join(tmp, 'control'), 'exit-code': false });
    assert.equal(control.pass.overall, true, JSON.stringify(control.pass));
    assert.equal(control.inert.failures.length, 0);

    // The escape hatch records the decision instead of hiding it.
    const accepted = await verify({
      ref: inline, clone: inline, out: join(tmp, 'accepted'), 'exit-code': false, 'allow-inert': 'translateY',
    });
    assert.equal(accepted.pass.overall, true);
    assert.ok(accepted.inert.accepted.some((a) => a.property === 'translateY'), JSON.stringify(accepted.inert.accepted));
    assert.equal(accepted.inert.failures.length, 0);
  } finally {
    await rm(tmp, { recursive: true, force: true });
    await new Promise((resolve) => server.close(resolve));
  }
});

// Probe: the feasibility report must describe a page it has never seen, using only DOM facts,
// so a new target gets an honest coverage answer before any capture is promised.
test('probe: reports structure, layers and limits for an unseen page', { timeout: 120000 }, async () => {
  const { server, port } = await serve();
  const tmp = await mkdtemp(join(tmpdir(), 'motion-replica-probe-'));
  try {
    const report = await probe({ url: `http://127.0.0.1:${port}/layers.html`, out: join(tmp, 'p'), wait: '300', viewport: '900x500' }, copy);
    assert.equal(report.navigation, 'ok');
    assert.ok(report.metrics.nodes > 0);
    assert.ok(report.metrics.fixedSticky >= 1, JSON.stringify(report.metrics));
    assert.ok(report.layers.fixedSticky >= 1);
    assert.ok(report.layers.paintLayers >= 1, `the child blur must be counted, saw ${JSON.stringify(report.layers)}`);
    assert.equal(report.layers.truncated, false);
    assert.ok(Array.isArray(report.flags));
  } finally {
    await rm(tmp, { recursive: true, force: true });
    await new Promise((resolve) => server.close(resolve));
  }
});
