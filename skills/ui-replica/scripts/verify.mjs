import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { compareFrames, compareSeries, seriesFor } from './compare.mjs';
import { ensureDir, log, num, readJson, writeJson } from './lib.mjs';

const PROPS = ['x', 'y', 'w', 'h', 'opacity', 'translateX', 'translateY', 'scaleX', 'scaleY', 'rotate'];

function setupWarnings(ref, clone) {
  const out = [];
  for (const k of ['viewport', 'dpr', 'fps', 'trigger', 'selector', 'target', 'duration', 'preRoll', 'clock', 'seed']) {
    const a = JSON.stringify(ref[k] ?? null);
    const b = JSON.stringify(clone[k] ?? null);
    if (a !== b) out.push(`${k}: ref ${a}, clone ${b}`);
  }
  return out;
}

// Split text: a split can widen the line (inline-block per character breaks kerning). If the
// two sides differ, their widths are not comparable and every width row is suspect. If both
// sides widen by the same amount they are still comparable to each other, which is a note.
function splitNotes(ref, clone) {
  const bySel = (cap) => new Map((cap.textSplit || []).map((s) => [s.selector, s]));
  const r = bySel(ref);
  const c = bySel(clone);
  const warnings = [];
  const notes = [];
  for (const sel of new Set([...r.keys(), ...c.keys()])) {
    const da = r.get(sel)?.drift ?? 0;
    const db = c.get(sel)?.drift ?? 0;
    if (Math.abs(da - db) > 1) {
      warnings.push(`text split drift differs on ${sel}: ref ${da}px, clone ${db}px (kerning broken on one side; width comparisons invalid)`);
    } else if (Math.max(Math.abs(da), Math.abs(db)) > 1) {
      notes.push(`both sides split text with ${da}px drift on ${sel}: comparable to each other, not to the unsplit string`);
    }
  }
  return { warnings, notes };
}

// Rows built on properties that cannot paint. A transform on a non-replaced inline box is
// interpolated and read back by getComputedStyle, but nothing moves on screen, so counting the
// row as verified would claim a motion the user cannot see.
function inertRows(track, refSpec, cloneSpec, allow) {
  const bySide = (spec) => {
    const map = new Map();
    for (const e of spec.elements || []) {
      if (!e.inertProperties || !e.inertProperties.length) continue;
      if (!map.has(e.selector)) map.set(e.selector, { props: new Set(), reason: e.reason || null });
      for (const p of e.inertProperties) map.get(e.selector).props.add(p);
    }
    return map;
  };
  const ref = bySide(refSpec);
  const clone = bySide(cloneSpec);
  const allowSet = new Set(String(allow || '').split(',').map((s) => s.trim()).filter(Boolean));
  const failures = [];
  const accepted = [];
  for (const row of track.tracks) {
    if (!row.refWindow && !row.cloneWindow) continue;
    const sides = [];
    if (ref.get(row.selector)?.props.has(row.property)) sides.push('ref');
    if (clone.get(row.selector)?.props.has(row.property)) sides.push('clone');
    if (!sides.length) continue;
    const reason = ref.get(row.selector)?.reason || clone.get(row.selector)?.reason || null;
    const entry = { selector: row.selector, property: row.property, sides, reason };
    if (allowSet.has(row.property) || allowSet.has('*')) accepted.push(entry);
    else failures.push(entry);
  }
  return { failures, accepted };
}

function animationSummary(ref, clone) {
  const key = (a) => `${a.kind}|${a.selector}|${a.name}`;
  const r = new Map((ref.animations || []).map((a) => [key(a), a]));
  const c = new Map((clone.animations || []).map((a) => [key(a), a]));
  const missing = [...r.keys()].filter((k) => !c.has(k));
  const extra = [...c.keys()].filter((k) => !r.has(k));
  const timing = [];
  for (const [k, a] of r) {
    const b = c.get(k);
    if (!b) continue;
    const dur = (b.timing?.duration ?? 0) - (a.timing?.duration ?? 0);
    const delay = (b.timing?.delay ?? 0) - (a.timing?.delay ?? 0);
    if (Math.abs(dur) > 1 || Math.abs(delay) > 1) timing.push({ key: k, durationDeltaMs: dur, delayDeltaMs: delay });
  }
  return { missing, extra, timing };
}

export function evaluate(refTrack, cloneTrack, opts = {}) {
  const axis = refTrack.axis === 'scroll' || cloneTrack.axis === 'scroll' ? 'scroll' : 'time';
  const axisKey = axis === 'scroll' ? 's' : 't';
  const timingThreshold = num(opts['timing-threshold'], 80);
  const shapeThreshold = num(opts['shape-threshold'], 0.05);
  const pixelThreshold = num(opts['pixel-threshold'], 0.08);
  const tracks = [];
  const common = (refTrack.selectors || []).filter((s) => (cloneTrack.selectors || []).includes(s));
  for (const sel of common) {
    for (const prop of PROPS) {
      const a = seriesFor(refTrack, sel, prop, axisKey);
      const b = seriesFor(cloneTrack, sel, prop, axisKey);
      if (a.length < 3 || b.length < 3) continue;
      const cmp = compareSeries(a, b, prop);
      if (!cmp) continue;
      if (!cmp.refWindow && !cmp.cloneWindow) continue;
      const timing = cmp.timing;
      const timingFail = !!timing && [timing.startMs, timing.endMs, timing.durationMs].some((v) => Math.abs(v) > timingThreshold);
      const turnFail = cmp.refTurns.length !== cmp.cloneTurns.length ||
        cmp.turnTiming.some((v) => Math.abs(v) > timingThreshold);
      const directionFail = !!(cmp.refWindow && cmp.cloneWindow) &&
        Math.sign(cmp.refWindow.peak - cmp.refWindow.from) !== Math.sign(cmp.cloneWindow.peak - cmp.cloneWindow.from);
      const amplitudeFail = cmp.amplitudeDelta !== null && Math.abs(cmp.amplitudeDelta) > Math.max(5, (cmp.refWindow?.amplitude ?? 0) * 0.1);
      const shapeFail = ((cmp.relativeMean ?? 0) > shapeThreshold && cmp.meanAbs > 2) || amplitudeFail;
      tracks.push({ selector: sel, property: prop, ...cmp, timingFail, turnFail, directionFail, shapeFail });
    }
  }
  const failedTracks = tracks.filter((t) => t.timingFail || t.turnFail || t.directionFail || t.shapeFail);
  return {
    tracks,
    failedTracks,
    pass: failedTracks.length === 0,
    axis,
    // On the scroll axis these thresholds and the window fields are pixel offsets.
    axisUnit: axis === 'scroll' ? 'px' : 'ms',
    timingThreshold,
    shapeThreshold,
    pixelThreshold,
    commonSelectors: common,
  };
}

function syntheticTrack(series, selector = '.x', prop = 'rotate') {
  return {
    selectors: [selector],
    samples: series.map(([t, v]) => {
      const transform = prop === 'rotate' ? `matrix(${Math.cos((v * Math.PI) / 180).toFixed(6)}, ${Math.sin((v * Math.PI) / 180).toFixed(6)}, ${(-Math.sin((v * Math.PI) / 180)).toFixed(6)}, ${Math.cos((v * Math.PI) / 180).toFixed(6)}, 0, 0)` : 'none';
      return {
        t,
        els: { [selector]: { x: 0, y: 0, w: 10, h: 10, style: { transform, opacity: prop === 'opacity' ? String(v) : '1' } } },
      };
    }),
  };
}

function baseSeries(delay = 0, reverse = false, noHold = false) {
  const out = [];
  const step = 1000 / 60;
  const valueAt = (t) => {
    if (t <= 80) return 0;
    if (t <= 670) return (180 * (t - 80)) / 590;
    if (!noHold && t <= 850) return 180;
    if (t <= 1285) {
      const p = (t - (noHold ? 670 : 850)) / (1285 - (noHold ? 670 : 850));
      return 180 + ((reverse ? 360 : 0) - 180) * p;
    }
    return reverse ? 360 : 0;
  };
  for (let t = 0; t <= 1400; t += step) out.push([+(t + delay).toFixed(1), +valueAt(t).toFixed(3)]);
  return out;
}

export function runSelfTest() {
  const ref = syntheticTrack(baseSeries());
  const exact = syntheticTrack(baseSeries());
  const delayed = syntheticTrack(baseSeries(100));
  const reversed = syntheticTrack(baseSeries(0, true));
  const noHold = syntheticTrack(baseSeries(0, false, true));
  const cases = [
    ['exact', exact, true],
    ['delayed-100ms', delayed, false],
    ['reversed', reversed, false],
    ['no-hold', noHold, false],
  ];
  const results = cases.map(([name, track, shouldPass]) => {
    const r = evaluate(ref, track);
    return { name, shouldPass, pass: r.pass, failed: r.failedTracks.map((t) => `${t.property}:${t.timingFail ? 'timing ' : ''}${t.turnFail ? 'turn ' : ''}${t.directionFail ? 'direction ' : ''}${t.shapeFail ? 'shape' : ''}`) };
  });
  return { pass: results.every((r) => r.pass === r.shouldPass), results };
}

export async function verify(opts) {
  if (opts['self-test'] || opts.self) {
    const r = runSelfTest();
    console.log(JSON.stringify(r, null, 2));
    if (!r.pass) process.exitCode = 1;
    return r;
  }
  const refDir = opts.ref;
  const cloneDir = opts.clone;
  if (!refDir || !cloneDir || refDir === true || cloneDir === true) throw new Error('verify needs --ref and --clone');
  const out = ensureDir(opts.out || '.motion/verify');
  const refCap = readJson(join(refDir, 'capture.json'));
  const cloneCap = readJson(join(cloneDir, 'capture.json'));
  const refTrack = readJson(join(refDir, 'track.json'));
  const cloneTrack = readJson(join(cloneDir, 'track.json'));
  const refSpec = existsSync(join(refDir, 'motion-spec.json')) ? readJson(join(refDir, 'motion-spec.json')) : {};
  const cloneSpec = existsSync(join(cloneDir, 'motion-spec.json')) ? readJson(join(cloneDir, 'motion-spec.json')) : {};
  const warnings = setupWarnings(refCap, cloneCap);
  const split = splitNotes(refCap, cloneCap);
  warnings.push(...split.warnings);
  const track = evaluate(refTrack, cloneTrack, opts);
  const scrollAxis = track.axis === 'scroll';
  // Offset-axis captures carry no frame sequence: there is no timeline to step through.
  const frames = scrollAxis
    ? { skipped: true, reason: 'scroll axis: samples are scroll offsets, not frames' }
    : compareFrames(join(refDir, 'frames'), join(cloneDir, 'frames'), num(refCap.fps, 60));
  const animation = animationSummary(refSpec, cloneSpec);
  const inert = inertRows(track, refSpec, cloneSpec, opts['allow-inert']);
  const inertFail = inert.failures.length > 0;
  if (inertFail) track.pass = false;
  const pixelFail = !scrollAxis && !frames.error && frames.meanMismatch > track.pixelThreshold;
  const pass = track.pass && !pixelFail && warnings.length === 0 && animation.missing.length === 0;
  const report = {
    version: 1,
    refDir,
    cloneDir,
    setupWarnings: warnings,
    notes: split.notes,
    track,
    frames,
    animation,
    inert,
    pass: {
      overall: pass,
      tracks: track.pass,
      pixels: !pixelFail,
      setup: warnings.length === 0,
      animations: animation.missing.length === 0,
      inert: !inertFail,
    },
    generatedAt: new Date().toISOString(),
  };
  writeJson(join(out, 'verify.json'), report);
  const md = [
    '# motion verify',
    '',
    `- ref: ${refDir}`,
    `- clone: ${cloneDir}`,
    `- setup warnings: ${warnings.length ? warnings.join('; ') : 'none'}`,
    ...split.notes.map((n) => `- note: ${n}`),
    `- track comparisons: ${track.tracks.length}, failed: ${track.failedTracks.length} (axis: ${track.axis}${scrollAxis ? ', offsets in px' : ''})`,
    ...track.failedTracks.map((t) => `  - ${t.selector} ${t.property}: timing=${t.timingFail} direction=${t.directionFail} shape=${t.shapeFail} mean=${t.meanAbs} max=${t.maxAbs} rel=${t.relativeMean}`),
    ...inert.failures.map((i) => `  - inert ${i.selector} ${i.property}: cannot paint on ${i.sides.join('+')}${i.reason ? ` — ${i.reason}` : ''}`),
    ...(inert.accepted.length ? [`- inert accepted (--allow-inert): ${inert.accepted.map((i) => `${i.selector} ${i.property}`).join(', ')}`] : []),
    frames.skipped ? `- frames: skipped (${frames.reason})`
      : frames.error ? `- frames: ${frames.error}` : `- frames: mean mismatch ${(frames.meanMismatch * 100).toFixed(2)}%, timing start ${frames.timingError.startS}s end ${frames.timingError.endS}s duration ${frames.timingError.durationS}s`,
    `- missing animations: ${animation.missing.length ? animation.missing.join('; ') : 'none'}`,
    `- **${pass ? 'PASS' : 'FAIL'}**`,
  ].join('\n');
  writeJson(join(out, 'verify.md.json'), { markdown: md });
  log(md);
  if (!pass && opts['exit-code'] !== false) process.exitCode = 1;
  return report;
}
