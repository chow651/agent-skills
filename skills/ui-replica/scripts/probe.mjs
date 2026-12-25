import { ensureDir, loadInpage, log, num, parseSize, writeJson } from './lib.mjs';

// Feasibility probe for a page that has not been captured before. It answers "what can this
// skill measure here, and what will it be blind to?" before anyone promises a fidelity level.
// Everything it reports is derived from the DOM and the document, not from the site's identity,
// so the same output shape applies to any page.
const LIMITS = {
  inspectNodes: 200, // inspect.js only walks this many nodes below the target
  layerScan: 6000, // layers.js stops scanning here and sets truncated
};

export async function probe(opts, { launchBrowser }) {
  const url = opts.url;
  if (!url || url === true) throw new Error('probe needs --url');
  const viewport = parseSize(opts.viewport);
  const wait = num(opts.wait, 2500);
  const dpr = num(opts.dpr, 1);
  const out = ensureDir(opts.out || '.motion/probe');
  const browser = await launchBrowser({ headed: !!opts.headed });
  const context = await browser.newContext({ viewport, deviceScaleFactor: dpr });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  const started = Date.now();
  let navigation = 'ok';
  try {
    await page.goto(url, { waitUntil: 'load', timeout: 45000 });
  } catch (e) {
    navigation = 'failed';
    errors.push(String(e));
  }
  await page.waitForTimeout(wait);

  // One scroll sweep so lazy sections mount and scroll-triggered state is reachable. The page
  // is returned to the top afterwards, because capture starts from the resting state.
  const sweep = navigation === 'ok' ? await page.evaluate(async () => {
    const step = Math.max(200, Math.round(innerHeight * 0.8));
    const heights = [];
    let last = 0;
    for (let y = 0; y < 40; y += 1) {
      window.scrollTo(0, y * step);
      await new Promise((r) => setTimeout(r, 80));
      const h = document.documentElement.scrollHeight;
      heights.push(h);
      if (y * step + innerHeight >= h) break;
      last = y * step + step;
    }
    window.scrollTo(0, 0);
    await new Promise((r) => setTimeout(r, 150));
    return {
      finalHeight: Math.max(...heights, document.documentElement.scrollHeight),
      initialHeight: heights[0] ?? document.documentElement.scrollHeight,
      steps: heights.length,
      lastOffset: last,
    };
  }).catch(() => null) : null;

  const metrics = navigation === 'ok' ? await page.evaluate(() => {
    const all = document.querySelectorAll('*');
    let shadowOpen = 0;
    let fixedSticky = 0;
    let filters = 0;
    let masks = 0;
    let backdrops = 0;
    for (const el of all) {
      if (el.shadowRoot) shadowOpen += 1;
      const cs = getComputedStyle(el);
      if (cs.position === 'fixed' || cs.position === 'sticky') fixedSticky += 1;
      if (cs.backdropFilter && cs.backdropFilter !== 'none') backdrops += 1;
      if (cs.filter && cs.filter !== 'none') filters += 1;
      if (cs.maskImage && cs.maskImage !== 'none') masks += 1;
    }
    const frames = [...document.querySelectorAll('iframe')];
    const sameOrigin = frames.filter((f) => { try { return !!f.contentDocument; } catch { return false; } }).length;
    return {
      nodes: all.length,
      scrollHeight: document.documentElement.scrollHeight,
      viewportHeight: innerHeight,
      animationsAtRest: document.getAnimations().length,
      fixedSticky,
      layers: { backdrops, filters, masks },
      canvas: document.querySelectorAll('canvas').length,
      video: document.querySelectorAll('video').length,
      iframes: frames.length,
      sameOriginIframes: sameOrigin,
      openShadowRoots: shadowOpen,
      fontsLoaded: [...document.fonts].filter((f) => f.status === 'loaded').length,
      fontsFailed: [...document.fonts].filter((f) => f.status === 'error').length,
      interactive: [...document.querySelectorAll('a[href],button,[role="button"],[role="tab"],input,select,summary')].length,
    };
  }) : null;

  // Reuse the capture-time inspectors so the probe reports the same numbers a capture would.
  const inspect = navigation === 'ok'
    ? await page.evaluate(`(${loadInpage('inspect.js')})(${JSON.stringify({ selector: 'body', tracks: [] })})`).catch(() => null)
    : null;
  const layers = navigation === 'ok'
    ? await page.evaluate(`(${loadInpage('layers.js')})('body')`).catch(() => null)
    : null;

  const flags = [];
  if (navigation === 'failed') flags.push('navigation failed: consent wall, bot check, or the page needs a prepared profile');
  if (metrics) {
    if (metrics.nodes > LIMITS.inspectNodes) {
      flags.push(`inspect walks ${LIMITS.inspectNodes} of ${metrics.nodes} nodes: scope captures by section, not by body`);
    }
    if (layers && layers.scanned >= LIMITS.layerScan) flags.push(`layer scan stopped at ${LIMITS.layerScan} nodes: layers below that point are not listed`);
    if (metrics.canvas > 0) flags.push(`${metrics.canvas} canvas: attribute-level evidence unavailable, frames only unless the source exposes a scene graph`);
    if (metrics.video > 0) flags.push(`${metrics.video} video: needs the video path (fixed-interval frame decode) for this region`);
    if (metrics.iframes > metrics.sameOriginIframes) flags.push(`${metrics.iframes - metrics.sameOriginIframes} cross-origin iframe(s): pixels only`);
    if (metrics.openShadowRoots > 0) flags.push(`${metrics.openShadowRoots} open shadow root(s): selectors must pierce them, closed roots stay unreadable`);
    if (metrics.animationsAtRest === 0) flags.push('no CSS/WAAPI animation at rest: motion is JS, scroll or canvas driven, so verify from track.json and frames');
    if (metrics.scrollHeight / metrics.viewportHeight > 10) flags.push(`${(metrics.scrollHeight / metrics.viewportHeight).toFixed(1)} viewports tall: plan per-section captures and a scroll-axis pass`);
    if (metrics.scrollHeight <= metrics.viewportHeight + 4 && metrics.nodes > 200) {
      flags.push('the document does not scroll (scrollHeight <= viewport): if the page still moves, it drives a virtual scroller with wheel events and transforms, where window.scrollTo, --axis scroll and --trigger scroll do nothing');
    }
  }
  const splits = inspect ? (inspect.textSplits || []).filter((s) => s.drift !== null && Math.abs(s.drift) > 1) : [];
  if (splits.length) flags.push(`${splits.length} split-text element(s) already drift >1px: widths will not compare`);

  const report = {
    url,
    navigation,
    dpr,
    loadMs: Date.now() - started - wait,
    viewport,
    sweep,
    metrics,
    layers: layers ? {
      found: layers.found,
      scanned: layers.scanned,
      truncated: layers.truncated,
      fixedSticky: (layers.layers || []).filter((l) => l.position === 'fixed' || l.position === 'sticky').length,
      paintLayers: (layers.layers || []).filter((l) => l.paint && (l.paint.backdropFilter || l.paint.maskImage || l.paint.filter)).length,
      listed: (layers.layers || []).length,
    } : null,
    inspect: inspect ? {
      nodes: (inspect.nodes || []).length,
      textSplits: (inspect.textSplits || []).length,
      driftingSplits: splits.map((s) => ({ selector: s.selector, drift: s.drift })),
      libs: inspect.libs,
      fonts: inspect.fonts.length,
    } : null,
    flags,
    errors: errors.slice(0, 8),
    probedAt: new Date().toISOString(),
  };
  writeJson(`${out}/probe.json`, report);

  const lines = [
    `probe ${url}`,
    `  navigation ${navigation}, ${report.loadMs}ms to load`,
    metrics ? `  ${metrics.nodes} nodes, ${metrics.scrollHeight}px tall (${(metrics.scrollHeight / metrics.viewportHeight).toFixed(1)} viewports), ${metrics.interactive} interactive` : '  no metrics (page did not load)',
    metrics ? `  animations at rest ${metrics.animationsAtRest}, fixed/sticky ${metrics.fixedSticky}, backdrop ${metrics.layers.backdrops}, filter ${metrics.layers.filters}, mask ${metrics.layers.masks}` : '',
    metrics ? `  canvas ${metrics.canvas}, video ${metrics.video}, iframes ${metrics.iframes} (${metrics.sameOriginIframes} same-origin), open shadow roots ${metrics.openShadowRoots}` : '',
    metrics ? `  fonts loaded ${metrics.fontsLoaded}, failed ${metrics.fontsFailed}` : '',
    inspect ? `  inspect: ${report.inspect.nodes} nodes listed, ${report.inspect.textSplits} split-text elements, libs ${report.inspect.libs.join(',') || 'none'}` : '',
    ...flags.map((f) => `  ! ${f}`),
  ].filter(Boolean);
  log(lines.join('\n'));
  await context.close();
  await browser.close();
  return report;
}
