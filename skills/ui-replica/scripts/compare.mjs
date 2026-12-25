import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';

export function matrixParts(transform) {
  if (!transform || transform === 'none') return { tx: 0, ty: 0, sx: 1, sy: 1, rot: 0 };
  const m = String(transform).match(/matrix(3d)?\(([^)]+)\)/);
  if (!m) return { tx: 0, ty: 0, sx: 1, sy: 1, rot: 0 };
  const v = m[2].split(',').map(Number);
  if (m[1]) {
    return { tx: v[12], ty: v[13], sx: Math.hypot(v[0], v[1]), sy: Math.hypot(v[4], v[5]), rot: (Math.atan2(v[1], v[0]) * 180) / Math.PI };
  }
  return { tx: v[4], ty: v[5], sx: Math.hypot(v[0], v[1]), sy: Math.hypot(v[2], v[3]), rot: (Math.atan2(v[1], v[0]) * 180) / Math.PI };
}

export function seriesFor(track, selector, key, axisKey = 't') {
  const out = [];
  for (const s of track.samples || []) {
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

export function nearest(series, t) {
  if (!series.length) return null;
  let best = series[0];
  let d = Math.abs(best[0] - t);
  for (const p of series) {
    const nd = Math.abs(p[0] - t);
    if (nd < d) { best = p; d = nd; }
  }
  return best[1];
}

export function windowOf(series) {
  if (series.length < 2) return null;
  const startV = series[0][1];
  const endV = series[series.length - 1][1];
  const range = Math.abs(endV - startV);
  const eps = Math.max(range * 0.01, 0.01);
  let first = -1;
  for (let i = 1; i < series.length; i++) if (Math.abs(series[i][1] - startV) > eps) { first = i; break; }
  if (first < 0) return null;
  let last = series.length - 1;
  for (let i = series.length - 1; i > 0; i--) if (Math.abs(series[i][1] - endV) > eps) { last = Math.min(series.length - 1, i + 1); break; }
  const values = series.map(([, v]) => v);
  const peak = Math.max(...values);
  const trough = Math.min(...values);
  return {
    from: +startV.toFixed(3), to: +endV.toFixed(3),
    amplitude: +(peak - trough).toFixed(3),
    startMs: +series[Math.max(0, first - 1)][0].toFixed(1),
    endMs: +series[last][0].toFixed(1),
    durationMs: +(series[last][0] - series[Math.max(0, first - 1)][0]).toFixed(1),
    peak: +peak.toFixed(3),
    trough: +trough.toFixed(3),
  };
}

export function turningPoints(series, minDelta = 1) {
  const out = [];
  if (series.length < 3) return out;
  let dir = 0;
  for (let i = 1; i < series.length; i++) {
    const d = series[i][1] - series[i - 1][1];
    if (Math.abs(d) < minDelta) continue;
    const nd = Math.sign(d);
    if (dir && nd !== dir) out.push({ t: series[i - 1][0], value: series[i - 1][1], from: dir, to: nd });
    dir = nd;
  }
  return out;
}

export function compareSeries(ref, clone, key = 'value') {
  if (!ref.length || !clone.length) return null;
  const start = Math.max(ref[0][0], clone[0][0]);
  const end = Math.min(ref[ref.length - 1][0], clone[clone.length - 1][0]);
  if (!(end > start)) return null;
  const t0 = Math.max(ref[0][0], clone[0][0]);
  const t1 = Math.min(ref[ref.length - 1][0], clone[clone.length - 1][0]);
  const step = 1000 / 60;
  const diffs = [];
  for (let t = t0; t <= t1; t += step) {
    const a = nearest(ref, t);
    const b = nearest(clone, t);
    if (a == null || b == null) continue;
    diffs.push({ t: +t.toFixed(1), ref: a, clone: b, d: +(b - a).toFixed(4) });
  }
  if (!diffs.length) return null;
  const ws = windowOf(ref);
  const wc = windowOf(clone);
  const range = Math.max(ws?.amplitude ?? 0, wc?.amplitude ?? 0, Math.max(...diffs.map((d) => Math.abs(d.ref))));
  const abs = diffs.map((d) => Math.abs(d.d));
  const meanAbs = abs.reduce((s, v) => s + v, 0) / abs.length;
  const maxAbs = Math.max(...abs);
  const rmse = Math.sqrt(diffs.reduce((s, d) => s + d.d * d.d, 0) / diffs.length);
  const timing = ws && wc ? {
    startMs: +(wc.startMs - ws.startMs).toFixed(1),
    endMs: +(wc.endMs - ws.endMs).toFixed(1),
    durationMs: +(wc.durationMs - ws.durationMs).toFixed(1),
  } : null;
  const refTurns = turningPoints(ref);
  const cloneTurns = turningPoints(clone);
  const turnTiming = refTurns.length === cloneTurns.length
    ? refTurns.map((t, i) => +(cloneTurns[i].t - t.t).toFixed(1))
    : [];
  return {
    key,
    samples: diffs.length,
    range: +range.toFixed(3),
    meanAbs: +meanAbs.toFixed(3),
    maxAbs: +maxAbs.toFixed(3),
    rmse: +rmse.toFixed(3),
    relativeMean: range > 0 ? +(meanAbs / range).toFixed(4) : null,
    amplitudeDelta: ws && wc ? +(wc.amplitude - ws.amplitude).toFixed(3) : null,
    timing,
    turnTiming,
    refWindow: ws,
    cloneWindow: wc,
    refTurns,
    cloneTurns,
    worst: [...diffs].sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 5),
  };
}

export function listFrames(dir) {
  try {
    return readdirSync(dir).filter((f) => /^\d+\.png$/.test(f)).sort().map((f) => join(dir, f));
  } catch {
    return [];
  }
}

export function activity(imgs) {
  const out = [0];
  for (let i = 1; i < imgs.length; i++) {
    const n = pixelmatch(imgs[i - 1].data, imgs[i].data, null, imgs[i].width, imgs[i].height, { threshold: 0.1, includeAA: false });
    out.push(n / (imgs[i].width * imgs[i].height));
  }
  return out;
}

export function motionWindow(act, floor = 0.002, fps = 60) {
  let first = -1;
  let last = -1;
  act.forEach((v, i) => { if (v > floor) { if (first < 0) first = i; last = i; } });
  return { first, last, peak: act.indexOf(Math.max(...act)), durationS: first < 0 ? 0 : (last - first + 1) / fps };
}

export function compareFrames(refDir, cloneDir, fps = 60) {
  const refFiles = listFrames(refDir);
  const cloneFiles = listFrames(cloneDir);
  if (!refFiles.length || !cloneFiles.length) return { error: 'no frames' };
  const refImgs = refFiles.map((p) => PNG.sync.read(readFileSync(p)));
  const cloneImgs = cloneFiles.map((p) => PNG.sync.read(readFileSync(p)));
  const W = refImgs[0].width;
  const H = refImgs[0].height;
  if (cloneImgs[0].width !== W || cloneImgs[0].height !== H) {
    return { error: `frame size differs: ref ${W}x${H}, clone ${cloneImgs[0].width}x${cloneImgs[0].height}` };
  }
  const n = Math.min(refImgs.length, cloneImgs.length);
  const frames = [];
  for (let i = 0; i < n; i++) {
    const diff = pixelmatch(refImgs[i].data, cloneImgs[i].data, null, W, H, { threshold: 0.1, includeAA: false });
    frames.push({ i, t: +(i / fps).toFixed(3), mismatch: +(diff / (W * H)).toFixed(4) });
  }
  const mean = frames.reduce((s, f) => s + f.mismatch, 0) / frames.length;
  const refAct = activity(refImgs);
  const cloneAct = activity(cloneImgs);
  const rw = motionWindow(refAct, 0.002, fps);
  const cw = motionWindow(cloneAct, 0.002, fps);
  return {
    frames: n,
    meanMismatch: +mean.toFixed(4),
    maxMismatch: +Math.max(...frames.map((f) => f.mismatch)).toFixed(4),
    worst: [...frames].sort((a, b) => b.mismatch - a.mismatch).slice(0, 5),
    refWindow: rw,
    cloneWindow: cw,
    timingError: {
      startS: +((cw.first - rw.first) / fps).toFixed(3),
      endS: +((cw.last - rw.last) / fps).toFixed(3),
      durationS: +(cw.durationS - rw.durationS).toFixed(3),
      peakS: +((cw.peak - rw.peak) / fps).toFixed(3),
    },
    activity: { ref: refAct.map((v) => +v.toFixed(4)), clone: cloneAct.map((v) => +v.toFixed(4)) },
  };
}
