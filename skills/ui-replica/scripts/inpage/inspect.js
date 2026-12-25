// Runs after capture. Returns the ground truth that a video cannot provide:
// declared animations and keyframes, loaded fonts, libraries, styles on the target subtree,
// how wide split text really renders, and whether the tracked properties can paint at all.
// Accepts either a selector string or { selector, tracks }.
(arg) => {
  const sel = typeof arg === 'string' ? arg : (arg && arg.selector) || null;
  const tracks = typeof arg === 'string' ? [] : ((arg && arg.tracks) || []);
  // Open shadow roots hold rendered elements that document.querySelector cannot see.
  const resolve = (s) => (window.__motionProbe && window.__motionProbe.resolve ? window.__motionProbe.resolve(s) : document.querySelector(s));
  const collect = (node, limit) => (window.__motionProbe && window.__motionProbe.deepAll
    ? window.__motionProbe.deepAll(node, limit)
    : [node, ...node.querySelectorAll('*')].slice(0, limit));
  const root = sel ? resolve(sel) : document.body;
  const w = window;
  const has = (fn) => { try { return !!fn(); } catch { return false; } };
  const libs = [];
  if (has(() => w.gsap)) libs.push('gsap' + (has(() => w.ScrollTrigger) ? '+ScrollTrigger' : ''));
  if (has(() => w.lottie || w.bodymovin || document.querySelector('lottie-player,dotlottie-player,[data-lottie],.lottie'))) libs.push('lottie');
  if (has(() => w.__THREE__ || w.THREE)) libs.push('three.js');
  if (has(() => w.BABYLON)) libs.push('babylon.js');
  if (has(() => w.PIXI || w.__PIXI_APP__)) libs.push('pixi.js');
  if (has(() => w.anime)) libs.push('anime.js');
  if (has(() => w.Lenis || document.documentElement.classList.contains('lenis'))) libs.push('lenis');
  if (has(() => w.Webflow || document.querySelector('[data-wf-page]'))) libs.push('webflow');
  if (has(() => document.querySelector('[data-framer-name],[data-framer-component-type]'))) libs.push('framer-sites');
  if (has(() => [...document.scripts].some((s) => /framer-motion|motion-dom/.test(s.src)))) libs.push('framer-motion');
  if (has(() => document.querySelector('.swiper, .splide, .slick-slider, .embla'))) libs.push('carousel');
  if (has(() => [...document.styleSheets].some((s) => { try { return [...s.cssRules].some((r) => r.cssText.includes('animation-timeline')); } catch { return false; } }))) libs.push('css-scroll-driven');

  const fonts = [...new Set([...document.fonts].filter((f) => f.status === 'loaded').map((f) => `${f.family.replace(/"/g, '')} ${f.weight} ${f.style}`))];

  const keyframes = [];
  for (const sheet of document.styleSheets) {
    let rules;
    try { rules = sheet.cssRules; } catch { keyframes.push({ unreadable: sheet.href }); continue; }
    const walk = (list) => {
      for (const r of list) {
        if (r.type === 7) keyframes.push({ name: r.name, css: r.cssText });
        else if (r.cssRules) walk(r.cssRules);
      }
    };
    walk(rules);
  }

  // Split text (per-character spans) can silently change layout: every extra inline-level box
  // can break kerning, which widens the line without changing any declared font property.
  // Compare the rendered text width against the same string measured on a canvas.
  const measure = document.createElement('canvas').getContext('2d');
  const selectorFor = (el) => (window.__motionProbe ? window.__motionProbe.uniqueSelector(el) : el.localName);
  const textSplitOf = (el, cs) => {
    if (el.childElementCount < 8) return null;
    for (const kid of el.children) {
      if (kid.childElementCount) return null;
      const kcs = getComputedStyle(kid);
      if (kcs.fontFamily !== cs.fontFamily || kcs.fontSize !== cs.fontSize ||
        kcs.fontWeight !== cs.fontWeight || kcs.letterSpacing !== cs.letterSpacing) return null;
    }
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text) return null;
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
    if (!rects.length) return null;
    const tops = [];
    for (const r of rects) {
      if (!tops.some((t) => Math.abs(t - r.top) <= 2)) tops.push(r.top);
    }
    const lines = tops.length;
    measure.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    if ('letterSpacing' in measure) measure.letterSpacing = cs.letterSpacing;
    const textWidth = measure.measureText(text).width;
    const rangeWidth = range.getBoundingClientRect().width;
    return {
      children: el.childElementCount,
      lines,
      rangeWidth: +rangeWidth.toFixed(2),
      textWidth: +textWidth.toFixed(2),
      // A wrapped line is shorter than the plain string for reasons that have nothing to do
      // with kerning, so the comparison only means something on a single line.
      drift: lines === 1 ? +(rangeWidth - textWidth).toFixed(2) : null,
    };
  };

  const anims = window.__motionProbe ? window.__motionProbe.animations() : [];
  const nodes = [];
  const textSplits = [];
  if (root) {
    const all = collect(root, 200);
    for (const el of all) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      const cs = getComputedStyle(el);
      const style = {};
      for (const p of [
        'opacity', 'transform', 'transform-origin', 'transition', 'animation', 'will-change',
        'color', 'background-color', 'background-image', 'font-family', 'font-size', 'font-weight',
        'line-height', 'letter-spacing', 'border-radius', 'box-shadow', 'filter', 'backdrop-filter',
        'clip-path', 'overflow', 'position', 'display', 'gap', 'padding', 'mask-image',
      ]) {
        const v = cs.getPropertyValue(p);
        if (!v || v === 'none' || v === 'normal' || v === 'auto' || v === 'static' || v === 'visible' || v === '0px' || v === 'all' || v === 'all 0s ease 0s' || v === 'rgba(0, 0, 0, 0)') continue;
        if (p === 'opacity' && v === '1') continue;
        if (p === 'transform' && v === 'matrix(1, 0, 0, 1, 0, 0)') continue;
        if (p === 'transform-origin') continue;
        style[p] = v;
      }
      const split = textSplitOf(el, cs);
      if (split) textSplits.push({ selector: selectorFor(el), ...split });
      nodes.push({
        selector: selectorFor(el),
        rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
        text: el.childElementCount === 0 ? (el.textContent || '').trim().slice(0, 80) : undefined,
        style,
        textSplit: split || undefined,
      });
    }
  }

  // Which tracked properties can actually paint. A transform on a non-replaced inline box, or
  // on display:contents, is written and interpolated but never drawn, so a track that shows it
  // moving is not evidence that anything moved on screen.
  const REPLACED = new Set(['img', 'svg', 'video', 'canvas', 'input', 'iframe', 'object', 'embed', 'select', 'textarea', 'button', 'audio']);
  const elements = tracks.map((s) => {
    const el = resolve(s);
    if (!el) return { selector: s, found: false, inertProperties: [], reason: null };
    const cs = getComputedStyle(el);
    const transformFamily = ['translateX', 'translateY', 'scaleX', 'scaleY', 'rotate'];
    let inertProperties = [];
    let reason = null;
    if (cs.display === 'inline' && !REPLACED.has(el.localName)) {
      inertProperties = transformFamily;
      reason = 'display:inline: transforms on a non-replaced inline box do not paint';
    } else if (cs.display === 'contents') {
      inertProperties = transformFamily;
      reason = 'display:contents: the element has no box to transform';
    }
    return { selector: s, found: true, tag: el.localName, display: cs.display, inertProperties, reason };
  });

  const rect = root ? root.getBoundingClientRect() : null;
  return {
    url: location.href,
    title: document.title,
    viewport: [innerWidth, innerHeight],
    scrollY,
    devicePixelRatio,
    libs,
    fonts,
    animations: anims,
    keyframes,
    target: sel ? { selector: sel, found: !!root, rect: rect && [Math.round(rect.x), Math.round(rect.y), Math.round(rect.width), Math.round(rect.height)] } : null,
    textSplits,
    elements,
    nodes,
  };
}
