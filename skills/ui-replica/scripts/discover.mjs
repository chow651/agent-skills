import { ensureDir, loadInpage, log, num, parseSize, writeJson } from './lib.mjs';

const WATCH_PROPS = new Set([
  'opacity', 'transform', 'color', 'background-color', 'background-image', 'box-shadow',
  'filter', 'backdrop-filter', 'clip-path', 'display', 'visibility', 'width', 'height',
  'border-radius', 'z-index', 'font-size', 'font-weight', 'letter-spacing',
]);

function diffSnapshots(before, after) {
  const a = new Map(before.elements.map((e) => [e.selector, e]));
  const b = new Map(after.elements.map((e) => [e.selector, e]));
  const changes = [];
  for (const [sel, now] of b) {
    const old = a.get(sel);
    if (!old) {
      changes.push({ selector: sel, kind: 'appeared', from: null, to: now });
      continue;
    }
    const props = [];
    for (const [p, v] of Object.entries(now.style || {})) {
      if (WATCH_PROPS.has(p) && old.style?.[p] !== v) props.push({ prop: p, from: old.style?.[p] ?? null, to: v });
    }
    const rect = old.rect.some((v, i) => Math.abs(v - now.rect[i]) > 0.5)
      ? { from: old.rect, to: now.rect }
      : null;
    if (props.length || rect) changes.push({ selector: sel, kind: 'changed', props, rect });
  }
  for (const [sel, old] of a) {
    if (!b.has(sel)) changes.push({ selector: sel, kind: 'disappeared', from: old, to: null });
  }
  return changes;
}

function interesting(changes) {
  return changes.filter((c) => {
    if (c.kind === 'changed') return c.props?.length || c.rect;
    return c.kind === 'appeared' || c.kind === 'disappeared';
  });
}

function confidence(changes, before, after) {
  const animsBefore = before.animations?.length ?? 0;
  const animsAfter = after.animations?.length ?? 0;
  if (animsAfter > animsBefore) return 'high';
  if (changes.some((c) => c.props?.some((p) => ['transform', 'opacity', 'filter', 'clip-path'].includes(p.prop)))) return 'high';
  if (changes.some((c) => c.rect || c.kind === 'appeared' || c.kind === 'disappeared')) return 'medium';
  return 'low';
}

async function installProbe(page) {
  await page.evaluate(loadInpage('probe.js'));
}

async function reset(page, url) {
  await page.mouse.move(0, 0);
  await page.keyboard.press('Escape').catch(() => {});
  await page.waitForTimeout(120);
  const href = await page.evaluate(() => location.href).catch(() => url);
  if (href !== url) {
    await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    await page.waitForTimeout(1600);
    await installProbe(page);
  }
}

async function reload(page, url) {
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(1600);
  await installProbe(page);
}

export async function discover(opts, { launchBrowser }) {
  const url = opts.url;
  if (!url || url === true) throw new Error('discover needs --url');
  const viewport = parseSize(opts.viewport);
  const out = ensureDir(opts.out || '.motion/discover');
  const max = num(opts.max, 24);
  const browser = await launchBrowser({ headed: !!opts.headed });
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  try {
    await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    await page.waitForTimeout(1600);
    await installProbe(page);
    const candidates = await page.evaluate(() => window.__motionProbe.candidates());
    const usable = candidates.filter((c) => !c.unsafe).slice(0, max);
    const skipped = candidates.filter((c) => c.unsafe).map((c) => ({ selector: c.selector, label: c.text, reason: 'unsafe' }));
    const baseline1 = await page.evaluate(() => window.__motionProbe.snapshot());
    await page.waitForTimeout(120);
    const baseline2 = await page.evaluate(() => window.__motionProbe.snapshot());
    const ambient = interesting(diffSnapshots(baseline1, baseline2));
    const ambientKeys = new Set(ambient.map((c) => `${c.selector}:${c.props?.map((p) => p.prop).join(',') || c.kind}`));
    const results = [];
    let dirty = false;

    for (const c of usable) {
      if (dirty) await reload(page, url);
      else await reset(page, url);
      dirty = false;
      const box = await page.locator(c.selector).first().boundingBox().catch(() => null);
      if (!box) { results.push({ ...c, skipped: 'not-visible' }); continue; }
      const before = await page.evaluate(() => window.__motionProbe.snapshot());
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
      let after = before;
      const waits = [0, 50, 80, 120, 200, 350, 600, 900];
      let prev = 0;
      for (const w of waits) {
        if (w > prev) await page.waitForTimeout(w - prev);
        prev = w;
        after = await page.evaluate(() => window.__motionProbe.snapshot());
      }
      const raw = interesting(diffSnapshots(before, after)).filter((c2) => !ambientKeys.has(`${c2.selector}:${c2.props?.map((p) => p.prop).join(',') || c2.kind}`));
      const hover = raw.length ? {
        trigger: 'hover',
        confidence: confidence(raw, before, after),
        changes: raw.slice(0, 30),
        animationDelta: (after.animations?.length ?? 0) - (before.animations?.length ?? 0),
      } : null;

      let click = null;
      const external = c.href && /^https?:/i.test(c.href) && (() => {
        try { return new URL(c.href, url).origin !== new URL(url).origin; } catch { return true; }
      })();
      const clickable = c.tag === 'button' || c.tag === 'summary' || c.role === 'button' || c.role === 'tab' || !!c.ariaHaspopup;
      if (!hover && clickable && !c.unsafe && !c.inForm && !external) {
        await reset(page, url);
        const beforeClick = await page.evaluate(() => window.__motionProbe.snapshot());
        await page.locator(c.selector).first().click({ timeout: 5000, noWaitAfter: true }).catch(() => {});
        await page.waitForTimeout(1600);
        const afterClick = await page.evaluate(() => window.__motionProbe.snapshot());
        const rawClick = interesting(diffSnapshots(beforeClick, afterClick));
        if (rawClick.length) {
          click = {
            trigger: 'click',
            confidence: confidence(rawClick, beforeClick, afterClick),
            changes: rawClick.slice(0, 30),
            urlChanged: beforeClick.url !== afterClick.url,
            animationDelta: (afterClick.animations?.length ?? 0) - (beforeClick.animations?.length ?? 0),
          };
        }
      }
      if (hover || click) {
        results.push({ ...c, interactions: [hover, click].filter(Boolean) });
        dirty = true;
      }
    }

    const report = {
      version: 1,
      url,
      viewport,
      generatedAt: new Date().toISOString(),
      ambientChanges: ambient.slice(0, 20),
      candidates: candidates.length,
      skipped,
      results,
      pageErrors,
      note: 'Hover/click probes are limited to visible, non-destructive controls. Nested and pointer-only interactions still need manual confirmation.',
    };
    writeJson(`${out}/interactions.json`, report);
    log(`Wrote ${results.length} interaction(s) to ${out}/interactions.json`);
    return report;
  } finally {
    await context.close();
    await browser.close();
  }
}
