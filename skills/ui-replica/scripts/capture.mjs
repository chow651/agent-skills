import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ensureDir, loadInpage, log, num, pad, parseSize, str, writeJson } from './lib.mjs';

// A split that widens the line (inline-block per character breaks kerning) invalidates every
// width measurement downstream, so it is surfaced as a setup warning at capture time rather
// than being discovered after the layout has been "fixed" against a wrong baseline.
function textSplitDrift(inspect) {
  return (inspect.textSplits || []).filter((s) => s.drift !== null && Math.abs(s.drift) > 1);
}

// The layers that paint over the target. A property check on the target alone misses them.
function overlaySummary(layers) {
  if (!layers || !layers.found) return [];
  return (layers.layers || [])
    .filter((l) => l.overlapsTarget && !l.inTarget)
    .slice(0, 12)
    .map((l) => ({ selector: l.selector, position: l.position, pointerEvents: l.pointerEvents, rect: l.rect, paint: l.paint }));
}

function matrixParts(transform) {
  if (!transform || transform === 'none') return { tx: 0, ty: 0, sx: 1, sy: 1, rot: 0 };
  const m = String(transform).match(/matrix(3d)?\(([^)]+)\)/);
  if (!m) return { tx: 0, ty: 0, sx: 1, sy: 1, rot: 0 };
  const v = m[2].split(',').map(Number);
  if (m[1]) {
    return { tx: v[12], ty: v[13], sx: Math.hypot(v[0], v[1]), sy: Math.hypot(v[4], v[5]), rot: (Math.atan2(v[1], v[0]) * 180) / Math.PI };
  }
  return { tx: v[4], ty: v[5], sx: Math.hypot(v[0], v[1]), sy: Math.hypot(v[2], v[3]), rot: (Math.atan2(v[1], v[0]) * 180) / Math.PI };
}

function seriesFor(samples, selector, key, axisKey = 't') {
  const out = [];
  for (const s of samples) {
    const e = s.els?.[selector];
    if (!e) continue;
    const m = matrixParts(e.style?.transform);
    const values = {
      x: e.x, y: e.y, w: e.w, h: e.h,
      opacity: Number(e.style?.opacity ?? 1),
      translateX: m.tx, translateY: m.ty, scaleX: m.sx, scaleY: m.sy, rotate: m.rot,
    };
    if (key in values) out.push([s[axisKey] ?? s.t, values[key]]);
  }
  return out;
}

function windowOf(series) {
  if (series.length < 2) return null;
  const startV = series[0][1];
  const endV = series[series.length - 1][1];
  const range = Math.abs(endV - startV);
  const eps = Math.max(range * 0.01, 0.01);
  let first = -1;
  let last = -1;
  for (let i = 1; i < series.length; i++) {
    if (Math.abs(series[i][1] - startV) > eps) { first = i; break; }
  }
  if (first < 0) return null;
  for (let i = series.length - 1; i >= 0; i--) {
    if (Math.abs(series[i][1] - endV) > eps) { last = Math.min(series.length - 1, i + 1); break; }
  }
  const startMs = series[Math.max(0, first - 1)][0];
  const endMs = series[last][0];
  return {
    from: +startV.toFixed(3), to: +endV.toFixed(3),
    startMs: +startMs.toFixed(1), endMs: +endMs.toFixed(1), durationMs: +(endMs - startMs).toFixed(1),
    peak: +Math.max(...series.map(([, v]) => v)).toFixed(3),
    trough: +Math.min(...series.map(([, v]) => v)).toFixed(3),
  };
}

function summarizeTracks(track) {
  const bySelector = {};
  const selectors = track.selectors || [];
  const axisKey = track.axis === 'scroll' ? 's' : 't';
  for (const sel of selectors) {
    const props = {};
    for (const key of ['x', 'y', 'w', 'h', 'opacity', 'translateX', 'translateY', 'scaleX', 'scaleY', 'rotate']) {
      const w = windowOf(seriesFor(track.samples, sel, key, axisKey));
      if (w) props[key] = w;
    }
    if (Object.keys(props).length) bySelector[sel] = props;
  }
  return bySelector;
}

export async function capture(opts, { launchBrowser }) {
  const url = opts.url;
  const selector = str(opts.selector, 'body');
  const target = str(opts.target, selector);
  if (!url || url === true) throw new Error('capture needs --url');
  const viewport = parseSize(opts.viewport);
  const fps = num(opts.fps, 60);
  const duration = num(opts.duration, 1800);
  const preRoll = num(opts['pre-roll'], 200);
  const waitBefore = num(opts['wait-before'], 600);
  const trigger = str(opts.trigger, 'hover');
  const axis = str(opts.axis, 'time');
  const clockMode = str(opts.clock, 'virtual');
  const dpr = num(opts.dpr, 1);
  if (!['hover', 'click', 'leave', 'move', 'drag', 'load', 'none', 'scroll'].includes(trigger)) {
    throw new Error('trigger must be hover, click, leave, move, drag, load, none or scroll');
  }
  if (!['time', 'scroll'].includes(axis)) throw new Error('axis must be time or scroll');
  if (axis === 'scroll' && trigger !== 'none') throw new Error('--axis scroll samples scroll offsets; use --trigger none');
  // Where the target sits relative to the viewport when the scroll trigger fires.
  const scrollRatio = num(opts['scroll-ratio'], 0.9);
  if (clockMode !== 'virtual') throw new Error('this MVP requires --clock virtual for deterministic replay');
  const out = ensureDir(opts.out || `.motion/${trigger}`);
  const framesDir = ensureDir(join(out, 'frames'));
  const tracks = str(opts.track, selector).split(',').map((s) => s.trim()).filter(Boolean);
  const padPx = num(opts.pad, 24);
  const browser = await launchBrowser({ headed: !!opts.headed });
  const context = await browser.newContext({ viewport, deviceScaleFactor: dpr, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  const errors = [];
  let scrollTrigger = null;
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const clockCfg = { virtual: true, seed: num(opts.seed, 1), rafHz: fps, freezeAtStart: true };
  await context.addInitScript(`(${loadInpage('clock.js')})(${JSON.stringify(clockCfg)});`);
  await context.addInitScript(
    loadInpage('tracker.js')
      .replace('__SELS__', JSON.stringify(tracks))
      .replace('__TARGET__', JSON.stringify(target)),
  );

  const forceHover = async (sel) => {
    try {
      const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
      const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: sel });
      if (nodeId) await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['hover'] });
    } catch {
      // The real pointer move still covers pages where the node cannot be resolved.
    }
  };

  const advance = async (ms) => {
    if (ms <= 0) return;
    await page.evaluate((x) => window.__mcClock.advance(x), ms);
  };
  const settle = async (ms) => {
    let left = ms;
    while (left > 0) {
      const step = Math.min(100, left);
      await advance(step);
      left -= step;
    }
  };

  // A target inside an open shadow root has no page.locator match, so fall back to an in-page
  // lookup that pierces shadow boundaries and scroll it into view there. Input is sent by
  // coordinates afterwards, which works the same for shadow and light DOM.
  const locate = async () => {
    const local = await page.locator(selector).first().boundingBox().catch(() => null);
    if (local) return { box: local, shadow: false };
    const deep = await page.evaluate((sel) => {
      const el = window.__motionProbe && window.__motionProbe.resolve ? window.__motionProbe.resolve(sel) : null;
      if (!el) return null;
      el.scrollIntoView({ block: 'center', inline: 'nearest' });
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    }, selector).catch(() => null);
    return deep ? { box: deep, shadow: true } : null;
  };

  try {
    await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    await page.evaluate(loadInpage('probe.js'));
    if (opts['pre-js']) {
      const raw = String(opts['pre-js']);
      const code = existsSync(raw) ? readFileSync(raw, 'utf8') : raw;
      await page.evaluate(code);
    }
    if (trigger !== 'load') {
      await settle(waitBefore);
      if (trigger === 'scroll') {
        // Place the target on the trigger line, then cross it: sitting exactly on the line
        // gives zero intersection ratio, so observers that fire at that ratio never open.
        // Step down until the target's subtree actually owns an animation (or up to 200px).
        const probe = () => page.evaluate((sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          return {
            y: +window.scrollY.toFixed(1),
            top: +el.getBoundingClientRect().top.toFixed(1),
            anims: el.getAnimations({ subtree: true }).length,
          };
        }, target);
        scrollTrigger = await page.evaluate(({ sel, ratio }) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          const docTop = r.top + window.scrollY;
          const requested = Math.max(0, Math.round(docTop - ratio * window.innerHeight));
          window.scrollTo(0, requested);
          return { requested, ratio };
        }, { sel: target, ratio: scrollRatio });
        if (scrollTrigger) {
          await page.waitForTimeout(50);
          let state = await probe();
          let crossed = 0;
          for (let i = 0; i < 25 && state && state.anims === 0; i += 1) {
            await page.evaluate(() => window.scrollBy(0, 8));
            crossed += 8;
            await page.waitForTimeout(35);
            state = await probe();
          }
          Object.assign(scrollTrigger, {
            actual: state ? state.y : null,
            viewportTop: state ? state.top : null,
            animations: state ? state.anims : 0,
            crossedPx: crossed,
          });
        }
        await settle(Math.ceil(1000 / fps));
        // Observers are delivered on real rendering frames, which the virtual clock does not
        // drive. A short real wait lets them fire; the clock is frozen, so the new animations
        // are paused at ~their first frame instead of advancing on the real clock.
        await page.waitForTimeout(60);
      } else if (selector !== 'body') {
        const found = await page.locator(selector).count().catch(() => 0);
        if (found) await page.locator(selector).first().scrollIntoViewIfNeeded();
        else await locate();
        await settle(200);
      }
    }

    const located = await locate();
    const rect = located && located.box;
    if (!rect) throw new Error(`selector not found or not visible: ${selector}`);
    const clip = {
      x: Math.max(0, Math.floor(rect.x - padPx)),
      y: Math.max(0, Math.floor(rect.y - padPx)),
      width: Math.min(viewport.width, Math.ceil(rect.width + padPx * 2)),
      height: Math.min(viewport.height, Math.ceil(rect.height + padPx * 2)),
    };

    const start = await page.evaluate(() => window.__mcClock.now());
    const effectivePreRoll = trigger === 'load' || trigger === 'scroll' ? 0 : preRoll;

    // Who paints near the target: fixed/sticky chrome plus any backdrop-filter/mask/filter
    // layer. Recorded because an effect living on a child layer is invisible both to a
    // property check on the target and to elementFromPoint (those layers are
    // pointer-events:none), which is how "the reference has no such effect" gets concluded
    // about a page that visibly has one.
    const layers = await page.evaluate(`(${loadInpage('layers.js')})(${JSON.stringify(selector)})`);
    writeJson(join(out, 'layers.json'), layers);

    // Offset-axis sampling: the independent variable is the scroll position, not time.
    // Used for pinned (sticky/fixed) and parallax behaviour, which have no animation
    // timeline to compare. Samples carry s = scroll offset (px) and t = virtual ms.
    if (axis === 'scroll') {
      const stepPx = num(opts['scroll-step'], 120);
      const fromPx = num(opts['scroll-from'], 0);
      const maxScroll = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
      const toOpt = opts['scroll-to'];
      const toPx = toOpt === undefined || toOpt === true || toOpt === 'max' ? maxScroll : num(toOpt, maxScroll);
      const samples = [];
      let y = fromPx;
      for (let guard = 0; guard < 5000; guard++) {
        await page.evaluate((top) => window.scrollTo(0, top), y);
        // One virtual frame so layout, sticky offsets and observers settle.
        await advance(Math.ceil(1000 / fps));
        const t = await page.evaluate(() => window.__mcClock.now());
        const snap = await page.evaluate(() => window.__motionTrack.snap());
        samples.push({ s: +snap.scrollY.toFixed(1), t: +(t - start).toFixed(1), els: snap.els });
        if (snap.scrollY >= Math.min(toPx, maxScroll) - 1) break;
        y = Math.min(toPx, snap.scrollY + stepPx);
      }
      await page.evaluate(() => { window.__motionTrack.running = false; });
      const track = {
        axis: 'scroll',
        selectors: tracks,
        note: 's is the scroll offset in px; t is virtual time in ms; els are read after each step',
        samples,
      };
      const inspect = await page.evaluate(`(${readFileSync(join(import.meta.dirname, 'inpage', 'inspect.js'), 'utf8')})(${JSON.stringify({ selector, tracks })})`);
      const spec = {
        version: 1,
        url,
        selector,
        target,
        trigger,
        axis,
        viewport,
        dpr,
        fps,
        frames: null,
        scroll: { from: fromPx, to: toPx, step: stepPx, samples: samples.length, maxScroll },
        animations: [],
        tracks: summarizeTracks(track),
        libs: inspect.libs,
        fonts: inspect.fonts,
        keyframes: inspect.keyframes,
        nodes: inspect.nodes,
        elements: inspect.elements,
        textSplits: inspect.textSplits,
        overlays: overlaySummary(layers),
        errors,
        capturedAt: new Date().toISOString(),
      };
      writeJson(join(out, 'capture.json'), {
        url, selector, target, trigger, axis, viewport, dpr, fps, tracks,
        scroll: spec.scroll, clock: 'virtual', capturedAt: spec.capturedAt,
        textSplit: textSplitDrift(inspect),
      });
      writeJson(join(out, 'track.json'), track);
      writeJson(join(out, 'inspect.json'), inspect);
      writeJson(join(out, 'motion-spec.json'), spec);
      log(`Sampled ${samples.length} scroll offsets ${fromPx}..${toPx} step ${stepPx}px to ${out}`);
      log(`Tracked selectors: ${tracks.join(', ')}`);
      return spec;
    }

    const triggerAt = start + effectivePreRoll;
    const frameMs = 1000 / fps;
    const total = Math.round((effectivePreRoll + duration) / frameMs) + 1;
    let triggered = trigger === 'none' || trigger === 'load' || trigger === 'scroll';
    let now = start;
    const frameSamples = [];
    const navigation = { from: page.url(), atTrigger: null, to: null, survivedContext: null };

    // Pointer-driven triggers need to act on every frame, not once: a mousemove parallax is the
    // path, not the arrival. Coordinates are viewport-relative because that is what the input
    // device uses.
    const moveMs = num(opts['move-ms'], 400);
    const dragMs = num(opts['drag-ms'], 400);
    const dragDx = num(opts['drag-dx'], 200);
    const dragDy = num(opts['drag-dy'], 0);
    const center = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    const pathFrom = { x: rect.x + rect.width * 0.1, y: center.y };
    const pathTo = { x: rect.x + rect.width * 0.9, y: center.y };
    const pointer = { pressed: false, hoveredAt: null, left: false };
    const pointerStep = async (rel) => {
      if (trigger === 'move') {
        const p = Math.min(1, Math.max(0, rel / moveMs));
        await page.mouse.move(pathFrom.x + (pathTo.x - pathFrom.x) * p, pathFrom.y, { steps: 1 });
      } else if (trigger === 'drag') {
        if (!pointer.pressed) {
          await page.mouse.move(center.x, center.y, { steps: 2 });
          await page.mouse.down();
          pointer.pressed = true;
        }
        const p = Math.min(1, Math.max(0, rel / dragMs));
        await page.mouse.move(center.x + dragDx * p, center.y + dragDy * p, { steps: 1 });
        if (p >= 1 && pointer.pressed) {
          await page.mouse.up();
          pointer.pressed = false;
        }
      } else if (trigger === 'leave') {
        // Enter, hold for a frame, then leave. No forced hover here: the forced state is a CSS
        // pseudo-class and would stay on after the pointer is gone, hiding the hover-out.
        if (pointer.hoveredAt === null) {
          await page.mouse.move(center.x, center.y, { steps: 2 });
          pointer.hoveredAt = rel;
        } else if (!pointer.left && rel - pointer.hoveredAt >= frameMs) {
          await page.mouse.move(2, 2, { steps: 3 });
          pointer.left = true;
        }
      }
    };

    for (let k = 0; k < total; k++) {
      const ft = start + k * frameMs;
      if (!triggered && ft >= triggerAt) {
        await advance(triggerAt - now);
        now = triggerAt;
        if (trigger === 'hover') {
          const hoverBox = await page.locator(target).first().boundingBox().catch(() => null);
          const b = hoverBox || rect;
          await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 3 });
          await forceHover(target);
        } else if (trigger === 'click') {
          const clickable = await page.locator(target).count().catch(() => 0);
          if (clickable) await page.locator(target).first().click({ timeout: 10000, noWaitAfter: true });
          else await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
          navigation.atTrigger = page.url();
          navigation.survivedContext = await page.evaluate(() => !!window.__mcClock).catch(() => false);
        }
        triggered = true;
        if (process.env.MOTION_REPLICA_DEBUG) {
          console.error('trigger-state', await page.evaluate((sel) => {
            const el = document.querySelector(sel);
            return { selector: sel, hover: !!el?.matches(':hover'), className: el?.className?.baseVal || el?.className || null, animations: document.getAnimations().length };
          }, selector));
        }
      }
      await advance(ft - now);
      now = ft;
      const rel = ft - triggerAt;
      if (rel >= 0 && (trigger === 'move' || trigger === 'drag' || trigger === 'leave')) await pointerStep(rel);
      if (process.env.MOTION_REPLICA_DEBUG && k < 3) {
        console.error('frame-debug', k, JSON.stringify(await page.evaluate((sel) => {
          const el = document.querySelector(sel);
          const all = document.getAnimations();
          return {
            clock: window.__mcClock.state(),
            targetFound: !!el,
            targetAnims: el ? el.getAnimations({ subtree: true }).length : null,
            docAnims: all.length,
            animSample: all.slice(0, 3).map((a) => ({
              name: a.transitionProperty || a.animationName || null,
              play: a.playState,
              ct: typeof a.currentTime === 'number' ? Math.round(a.currentTime) : a.currentTime,
            })),
          };
        }, selector)));
      }
      await page.screenshot({ path: join(framesDir, `${pad(k + 1)}.png`), clip, animations: 'allow', caret: 'initial' });
      const snap = await page.evaluate(() => window.__motionTrack.snap());
      frameSamples.push({ t: +(ft - triggerAt).toFixed(1), scrollY: snap.scrollY, els: snap.els });
    }

    await page.evaluate(() => { window.__motionTrack.running = false; });
    // The final URL is read here, not right after the click: a same-document navigation is
    // reported to Playwright on a later event, so an immediate read still shows the old URL.
    navigation.to = page.url();
    if (navigation.to !== navigation.from && navigation.survivedContext === false) {
      log('warning: the click replaced the document (hard navigation); the clock restarted, so only SPA transitions are measurable');
    }
    const trackedAnimations = await page.evaluate(() => window.__motionTrack.animations || []);
    const track = {
      selectors: tracks,
      note: 't is ms relative to the trigger; samples are read after each captured frame',
      samples: frameSamples,
    };
    const inspect = await page.evaluate(`(${readFileSync(join(import.meta.dirname, 'inpage', 'inspect.js'), 'utf8')})(${JSON.stringify({ selector, tracks })})`);
    const uniqueAnimations = [];
    const seenAnimationKeys = new Set();
    for (const a of trackedAnimations || []) {
      const key = `${a.kind}|${a.selector}|${a.name}|${a.timing?.duration}|${a.timing?.delay}`;
      if (seenAnimationKeys.has(key)) continue;
      seenAnimationKeys.add(key);
      uniqueAnimations.push({ ...a, firstSeenMs: typeof a.firstSeen === 'number' ? +(a.firstSeen - triggerAt).toFixed(1) : null });
    }
    const scopedAnimations = uniqueAnimations.filter((a) => {
      if (a.withinTarget === false) return false;
      if (trigger === 'load') return true;
      return a.firstSeenMs !== null && a.firstSeenMs >= -50;
    });
    const spec = {
      version: 1,
      url,
      selector,
      target,
      trigger,
      axis,
      viewport,
      dpr,
      fps,
      durationMs: duration,
      preRollMs: effectivePreRoll,
      scrollTrigger,
      navigation,
      clock: { mode: 'virtual', seed: clockCfg.seed, rafHz: fps },
      frames: { count: total, triggerFrame: Math.round(preRoll / frameMs), clip },
      animations: scopedAnimations,
      tracks: summarizeTracks(track),
      libs: inspect.libs,
      fonts: inspect.fonts,
      keyframes: inspect.keyframes,
      nodes: inspect.nodes,
      elements: inspect.elements,
      textSplits: inspect.textSplits,
      overlays: overlaySummary(layers),
      errors,
      capturedAt: new Date().toISOString(),
    };
    writeJson(join(out, 'capture.json'), {
      url, selector, target, trigger, axis, viewport, dpr, fps, duration, preRoll: effectivePreRoll, waitBefore, tracks, clip,
      scrollTrigger, navigation, clock: 'virtual', seed: clockCfg.seed, frames: total, capturedAt: spec.capturedAt,
      textSplit: textSplitDrift(inspect),
    });
    writeJson(join(out, 'track.json'), track);
    writeJson(join(out, 'inspect.json'), inspect);
    writeJson(join(out, 'motion-spec.json'), spec);
    writeJson(join(out, 'frames.json'), {
      fps, count: total, preRollMs: effectivePreRoll, triggerFrame: Math.round(effectivePreRoll / frameMs), clip,
      note: 'frame i is the page state at t = i/fps seconds; t=0 is preRoll before the trigger',
    });
    log(`Captured ${total} frames to ${out}`);
    log(`Animations: ${scopedAnimations.length}; tracked selectors: ${tracks.join(', ')}`);
    return spec;
  } finally {
    await context.close();
    await browser.close();
  }
}
