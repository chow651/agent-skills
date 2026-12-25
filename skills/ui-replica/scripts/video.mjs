// Video references. When the only reference is a recording, the evidence has to come from
// pixels: seek to fixed timestamps inside Chromium (no ffmpeg), measure named regions per frame,
// and derive per-region motion windows. The measurement core is pure so it can be tested against
// synthetic frames.
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import { PNG } from 'pngjs';
import { ensureDir, log, num, writeJson } from './lib.mjs';

// Ink is "pixels that differ from the frame background". The background is taken from the frame's
// top-left corner, which is what a screen recording almost always has, and the comparison is on
// luminance so light-on-dark behaves like dark-on-light.
export function analyzeFrame(data, width, height, regions) {
  const INK = 26;
  const at = (x, y) => {
    const i = (y * width + x) * 4;
    return [data[i], data[i + 1], data[i + 2]];
  };
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const bg = lum(at(0, 0));
  const out = {};
  for (const region of regions) {
    const x0 = Math.max(0, Math.round(region.x));
    const y0 = Math.max(0, Math.round(region.y));
    const x1 = Math.min(width - 1, x0 + Math.max(1, Math.round(region.w)) - 1);
    const y1 = Math.min(height - 1, y0 + Math.max(1, Math.round(region.h)) - 1);
    let count = 0;
    let sx = 0;
    let sy = 0;
    let bx0 = Infinity;
    let by0 = Infinity;
    let bx1 = -Infinity;
    let by1 = -Infinity;
    let sr = 0;
    let sg = 0;
    let sb = 0;
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const c = at(x, y);
        if (Math.abs(lum(c) - bg) <= INK) continue;
        count += 1;
        sx += x;
        sy += y;
        sr += c[0];
        sg += c[1];
        sb += c[2];
        if (x < bx0) bx0 = x;
        if (y < by0) by0 = y;
        if (x > bx1) bx1 = x;
        if (y > by1) by1 = y;
      }
    }
    const area = (x1 - x0 + 1) * (y1 - y0 + 1);
    out[region.name] = count
      ? {
        coverage: +(count / area).toFixed(4),
        centroid: [+(sx / count - x0).toFixed(2), +(sy / count - y0).toFixed(2)],
        inkBox: [bx0 - x0, by0 - y0, bx1 - x0, by1 - y0],
        meanColor: [Math.round(sr / count), Math.round(sg / count), Math.round(sb / count)],
      }
      : { coverage: 0, centroid: null, inkBox: null, meanColor: null };
  }
  return out;
}

// Per-region motion window: the first sample where the region differs from its initial state,
// the last sample where it changed from the previous one, and the peak centroid speed. The end
// is the last movement rather than the last differing sample, so a region that appears and then
// holds reports a zero-length window instead of stretching to the end of the clip.
export function motionWindows(samples, threshold = 0.75) {
  const names = samples.length ? Object.keys(samples[0].regions) : [];
  const out = {};
  for (const name of names) {
    const first = samples[0].regions[name];
    let firstChange = null;
    let lastMotion = null;
    let peak = 0;
    let prev = null;
    let prevT = null;
    for (const s of samples) {
      const r = s.regions[name];
      const movedFromFirst = first.centroid && r.centroid
        ? Math.hypot(r.centroid[0] - first.centroid[0], r.centroid[1] - first.centroid[1])
        : 0;
      const changedFromFirst = movedFromFirst > threshold ||
        Math.abs((r.coverage || 0) - (first.coverage || 0)) > 0.01;
      if (firstChange === null && changedFromFirst) firstChange = s.t;
      if (prev) {
        const appeared = !prev.centroid && r.centroid;
        const vanished = prev.centroid && !r.centroid;
        const step = prev.centroid && r.centroid
          ? Math.hypot(r.centroid[0] - prev.centroid[0], r.centroid[1] - prev.centroid[1])
          : null;
        if (appeared || vanished) {
          lastMotion = s.t;
          if (appeared && firstChange === null) firstChange = s.t;
        } else if (step !== null && step > threshold) {
          lastMotion = s.t;
          const dt = s.t - prevT;
          if (dt > 0) peak = Math.max(peak, step / dt);
        }
      }
      prev = r;
      prevT = s.t;
    }
    const end = lastMotion === null ? firstChange : lastMotion;
    out[name] = {
      firstChangeMs: firstChange,
      lastChangeMs: end,
      durationMs: firstChange === null ? 0 : +(end - firstChange).toFixed(1),
      peakPxPerMs: +peak.toFixed(4),
      startCoverage: first.coverage,
      startCentroid: first.centroid,
    };
  }
  return out;
}

// A container can report 60fps while half the frames are duplicates (a 30fps recorder muxed at
// 60). Hashing each measured frame separates "how many frames the file has" from "how many
// distinct states the motion actually had".
export function cadence(samples) {
  const hashes = samples.map((s) => s.hash).filter((h) => h !== undefined && h !== null);
  const distinct = new Set(hashes).size;
  const span = samples.length > 1 ? samples[samples.length - 1].t - samples[0].t : 0;
  return {
    sampled: samples.length,
    distinct,
    duplicateRate: samples.length ? +(1 - distinct / samples.length).toFixed(3) : null,
    effectiveIntervalMs: distinct > 1 ? +(span / (distinct - 1)).toFixed(1) : null,
  };
}

export function parseRegions(spec) {
  if (!spec || spec === true) throw new Error('need --regions name:x,y,w,h[;name:x,y,w,h]');
  return String(spec).split(';').map((part) => {
    const [name, box] = part.split(':');
    const [x, y, w, h] = String(box || '').split(',').map(Number);
    if (!name || ![x, y, w, h].every(Number.isFinite)) throw new Error(`bad region: ${part}`);
    return { name: name.trim(), x, y, w, h };
  });
}

// Analyze a directory of pre-extracted frames (sorted by name). Lets anyone decode with
// ffmpeg/mpv and still use the measurement half.
export async function analyzeFrames(dir, { regions, stepMs = 1000 / 60, from = 0 }) {
  const names = (await readdir(dir)).filter((n) => n.endsWith('.png')).sort();
  const samples = [];
  for (let i = 0; i < names.length; i += 1) {
    const png = PNG.sync.read(await readFile(join(dir, names[i])));
    samples.push({
      t: +(from + i * stepMs).toFixed(1),
      file: names[i],
      regions: analyzeFrame(png.data, png.width, png.height, regions),
    });
  }
  return { samples, summary: motionWindows(samples) };
}

export async function sampleVideo(opts, { launchBrowser }) {
  const file = opts.file && opts.file !== true ? resolve(String(opts.file)) : null;
  const url = opts.url && opts.url !== true ? String(opts.url) : null;
  if (!file && !url) throw new Error('video needs --file or --url');
  const regions = parseRegions(opts.regions);
  const maxSamples = num(opts.max, 1200);
  const out = ensureDir(opts.out || '.motion/video');
  const viewport = { width: num(opts.width, 1280), height: num(opts.height, 720) };

  const server = file ? await serveDir(resolve(file, '..')) : null;
  const src = file ? `http://127.0.0.1:${server.port}/${encodeURIComponent(basename(file))}` : url;
  const browser = await launchBrowser({ headed: !!opts.headed });
  const page = await browser.newPage({ viewport });
  try {
    await page.goto(file ? `http://127.0.0.1:${server.port}/` : src, { waitUntil: 'load', timeout: 60000 });
    // The analyzer runs inside the page, on the canvas pixels, so nothing but per-frame metrics
    // crosses the bridge.
    await page.evaluate(`window.__ANALYZE__ = ${analyzeFrame.toString()}`);
    const meta = await page.evaluate(async (videoSrc) => {
      const video = document.createElement('video');
      video.src = videoSrc;
      video.muted = true;
      video.preload = 'auto';
      video.playsInline = true;
      document.body.style.margin = '0';
      document.body.appendChild(video);
      await new Promise((res, rej) => {
        video.onloadedmetadata = res;
        video.onerror = () => rej(new Error('video load failed'));
        setTimeout(() => rej(new Error('video metadata timeout')), 30000);
      });
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      window.__motionVideo = { video, canvas, ctx };
      return {
        durationMs: +(video.duration * 1000).toFixed(1),
        width: video.videoWidth,
        height: video.videoHeight,
      };
    }, src);

    const from = num(opts.from, 0);
    const to = num(opts.to, meta.durationMs);
    const requestedFps = num(opts.fps, 60);
    let stepMs = 1000 / requestedFps;
    if ((to - from) / stepMs + 1 > maxSamples) {
      stepMs = (to - from) / (maxSamples - 1);
      log(`Requested ${requestedFps}fps would need more than ${maxSamples} samples; using ${stepMs.toFixed(2)}ms steps`);
    }

    const samples = [];
    for (let t = from; t <= to + 0.001; t += stepMs) {
      const measured = await page.evaluate(async ({ time, regions: rg }) => {
        const { video, canvas, ctx } = window.__motionVideo;
        const target = Math.min(time, Math.max(0, video.duration * 1000 - 1)) / 1000;
        await new Promise((res) => {
          let done = false;
          const finish = () => {
            if (done) return;
            done = true;
            video.removeEventListener('seeked', finish);
            res();
          };
          video.addEventListener('seeked', finish);
          video.currentTime = target;
          // Some builds do not fire seeked when the time rounds to the current frame.
          setTimeout(finish, 400);
        });
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        let hash = 2166136261;
        for (let i = 0; i < img.data.length; i += 17) {
          hash ^= img.data[i];
          hash = Math.imul(hash, 16777619);
        }
        return {
          requested: +time.toFixed(1),
          actual: +(video.currentTime * 1000).toFixed(1),
          hash: hash >>> 0,
          metrics: window.__ANALYZE__(img.data, canvas.width, canvas.height, rg),
        };
      }, { time: t, regions });
      samples.push({
        t: measured.actual,
        requested: measured.requested,
        hash: measured.hash,
        regions: measured.metrics,
      });
    }

    // Chromium snaps a seek to the nearest decodable frame, so asking for 4ms on a 30fps video
    // yields duplicates. The smallest nonzero gap between actual times is the real resolution.
    const actual = [...new Set(samples.map((s) => s.t))].sort((a, b) => a - b);
    let interval = null;
    for (let i = 1; i < actual.length; i += 1) {
      const d = +(actual[i] - actual[i - 1]).toFixed(1);
      if (d > 0.5 && (interval === null || d < interval)) interval = d;
    }
    const report = {
      source: src,
      meta,
      requestedFps,
      stepMs: +stepMs.toFixed(2),
      sourceFrameIntervalMs: interval,
      finerThanSource: interval !== null && stepMs + 0.5 < interval,
      cadence: cadence(samples),
      regions,
      samples,
      summary: motionWindows(samples),
    };
    writeJson(join(out, 'video-track.json'), report);
    log(`Sampled ${samples.length} timestamps from ${src}`);
    log(`Container interval ${interval ?? 'unknown'}ms, ${report.cadence.distinct} distinct frames of ${samples.length} (duplicate rate ${report.cadence.duplicateRate}), effective motion cadence ${report.cadence.effectiveIntervalMs ?? 'unknown'}ms`);
    if (report.finerThanSource) log('Requested step is finer than the container: duplicates carry no new information');
    for (const [name, w] of Object.entries(report.summary)) {
      log(`  ${name}: first change ${w.firstChangeMs}ms, window ${w.durationMs}ms, peak ${w.peakPxPerMs}px/ms`);
    }
    return report;
  } finally {
    await page.close();
    await browser.close();
    if (server) await new Promise((res) => server.server.close(res));
  }
}

async function serveDir(dir) {
  const server = createServer(async (req, res) => {
    if (req.url === '/') {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end('<!doctype html><meta charset="utf-8"><body style="margin:0"></body>');
      return;
    }
    const name = decodeURIComponent(req.url.slice(1));
    try {
      const body = await readFile(join(dir, name));
      const ext = extname(name).toLowerCase();
      const type = ext === '.mp4' ? 'video/mp4' : ext === '.webm' ? 'video/webm' : 'application/octet-stream';
      res.writeHead(200, { 'content-type': type, 'accept-ranges': 'bytes', 'content-length': body.length });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  });
  await new Promise((res) => server.listen(0, '127.0.0.1', res));
  return { server, port: server.address().port };
}
