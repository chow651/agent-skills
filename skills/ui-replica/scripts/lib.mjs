import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { chromium } from 'playwright-core';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const SCRIPTS = join(HERE);
export const ROOT = resolve(HERE, '..');

export function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) { out[key] = next; i++; }
    else out[key] = true;
  }
  return out;
}

export function num(v, fallback) {
  if (v === undefined || v === true || v === null || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export function str(v, fallback = '') {
  return v === undefined || v === null || v === true ? fallback : String(v);
}

export function parseSize(s, fallback = { width: 1440, height: 900 }) {
  if (!s || s === true) return fallback;
  const m = String(s).match(/^(\d+)\s*x\s*(\d+)$/i);
  return m ? { width: Number(m[1]), height: Number(m[2]) } : fallback;
}

export function parseRect(s) {
  if (!s || s === true) return null;
  const v = String(s).split(',').map(Number);
  if (v.length !== 4 || v.some((n) => !Number.isFinite(n))) return null;
  return { x: v[0], y: v[1], width: v[2], height: v[3] };
}

export function ensureDir(p) {
  mkdirSync(p, { recursive: true });
  return p;
}

export function readJson(p) {
  return JSON.parse(readFileSync(p, 'utf8'));
}

export function writeJson(p, value) {
  ensureDir(dirname(p));
  writeFileSync(p, JSON.stringify(value, null, 2) + '\n');
}

export function pad(n) {
  return String(n).padStart(4, '0');
}

// --viewport and --dpr accept comma lists. A single combination keeps the caller's --out; a
// matrix writes one subdirectory per combination, so a responsive check does not need one
// hand-written command per breakpoint.
export function captureMatrix(opts) {
  const viewports = String(opts.viewport || '1440x900').split(',').map((s) => s.trim()).filter(Boolean);
  const dprs = String(opts.dpr || '1').split(',').map((s) => s.trim()).filter(Boolean);
  const root = opts.out && opts.out !== true ? String(opts.out) : `.motion/${typeof opts.trigger === 'string' ? opts.trigger : 'hover'}`;
  const combos = [];
  for (const viewport of viewports) {
    for (const dpr of dprs) {
      combos.push({ viewport, dpr, out: join(root, dpr === '1' ? viewport : `${viewport}@${dpr}x`) });
    }
  }
  // One combination is not a matrix: keep the caller's directory instead of adding a level.
  return combos.length === 1 ? [{ ...combos[0], out: root }] : combos;
}

export function loadInpage(name) {
  return readFileSync(join(SCRIPTS, 'inpage', name), 'utf8');
}

export function chromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p)) || null;
}

export async function launchBrowser({ headed = false, gpu = false } = {}) {
  const args = ['--force-device-scale-factor=1', '--disable-smooth-scrolling'];
  if (process.env.MOTION_REPLICA_NO_SANDBOX === '1') args.push('--no-sandbox', '--disable-dev-shm-usage');
  if (gpu) args.push('--enable-gpu', '--ignore-gpu-blocklist');
  const executablePath = chromePath();
  if (executablePath) {
    return chromium.launch({ headless: !headed, executablePath, args });
  }
  try {
    return await chromium.launch({ headless: !headed, channel: 'chrome', args });
  } catch {
    return chromium.launch({ headless: !headed, args });
  }
}

export function cropPng(buffer, clip) {
  const src = PNG.sync.read(buffer);
  if (!clip) return buffer;
  const x = Math.max(0, Math.min(src.width - 1, Math.round(clip.x)));
  const y = Math.max(0, Math.min(src.height - 1, Math.round(clip.y)));
  const w = Math.max(1, Math.min(src.width - x, Math.round(clip.width)));
  const h = Math.max(1, Math.min(src.height - y, Math.round(clip.height)));
  const dst = new PNG({ width: w, height: h });
  PNG.bitblt(src, dst, x, y, w, h, 0, 0);
  return PNG.sync.write(dst);
}

export function slug(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'motion';
}

export function log(...args) {
  console.log(...args);
}
