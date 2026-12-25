// Runs during capture. Answers "who is actually painting this?" for the target element.
// The failure it exists for: an effect (a backdrop blur, a mask, a wash) lives on a child layer
// while the element you inspected carries `backdrop-filter: none`, so a property check on one
// node says "the reference has no such effect". elementFromPoint cannot cover it either, because
// those layers are usually pointer-events:none and never appear in the hit stack.
// Returns every fixed/sticky box and every paint-carrying layer near the target, plus the hit
// stack at three points inside the target.
(sel) => {
  const resolve = (s) => (window.__motionProbe && window.__motionProbe.resolve ? window.__motionProbe.resolve(s) : document.querySelector(s));
  const root = sel ? resolve(sel) : document.body;
  if (!root) return { found: false, selector: sel || null };
  const tRect = root.getBoundingClientRect();
  const selectorFor = (el) => (window.__motionProbe ? window.__motionProbe.uniqueSelector(el) : el.localName);
  const trunc = (v, n = 160) => (v && v.length > n ? `${v.slice(0, n)}…` : v);
  const transparent = (v) => !v || /^(transparent|rgba\(0, 0, 0, 0\))$/.test(v);

  const paintOf = (cs) => {
    const paint = {};
    if (cs.backdropFilter && cs.backdropFilter !== 'none') paint.backdropFilter = cs.backdropFilter;
    if (cs.filter && cs.filter !== 'none') paint.filter = cs.filter;
    if (cs.maskImage && cs.maskImage !== 'none') paint.maskImage = trunc(cs.maskImage, 240);
    if (!transparent(cs.backgroundColor)) paint.backgroundColor = cs.backgroundColor;
    if (cs.backgroundImage && cs.backgroundImage !== 'none') paint.backgroundImage = trunc(cs.backgroundImage);
    if (cs.boxShadow && cs.boxShadow !== 'none') paint.boxShadow = trunc(cs.boxShadow);
    if (cs.clipPath && cs.clipPath !== 'none') paint.clipPath = trunc(cs.clipPath);
    if (cs.mixBlendMode && cs.mixBlendMode !== 'normal') paint.mixBlendMode = cs.mixBlendMode;
    if (Number(cs.opacity) < 1) paint.opacity = cs.opacity;
    return paint;
  };

  const overlaps = (r) => r.width > 0 && r.height > 0 &&
    r.left < tRect.right && r.right > tRect.left && r.top < tRect.bottom && r.bottom > tRect.top;

  const LIMIT = 6000;
  // Shadow roots hold rendered chrome too; walk them, with a hard cap so a page made of
  // thousands of web components cannot turn this scan into a hang.
  const all = (window.__motionProbe && window.__motionProbe.deepAll
    ? window.__motionProbe.deepAll(document, LIMIT)
    : document.querySelectorAll('body *'));
  const layers = [];
  let scanned = 0;
  let truncated = false;
  for (const el of all) {
    if (scanned >= LIMIT) { truncated = true; break; }
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    scanned += 1;
    const cs = getComputedStyle(el);
    const paint = paintOf(cs);
    const chrome = cs.position === 'fixed' || cs.position === 'sticky';
    const carries = paint.backdropFilter || paint.filter || paint.maskImage;
    if (!chrome && !carries) continue;
    layers.push({
      selector: selectorFor(el),
      tag: el.localName,
      position: cs.position,
      zIndex: cs.zIndex,
      pointerEvents: cs.pointerEvents,
      rect: [+r.x.toFixed(1), +r.y.toFixed(1), +r.width.toFixed(1), +r.height.toFixed(1)],
      inTarget: el === root || root.contains(el),
      overlapsTarget: overlaps(r),
      inViewport: r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth,
      paint,
    });
  }
  layers.sort((a, b) => Number(b.overlapsTarget) - Number(a.overlapsTarget) || Number(b.inViewport) - Number(a.inViewport));

  // What the pointer would hit. Layers with pointer-events:none are invisible here on purpose;
  // that asymmetry is the reason both views are recorded.
  const cx = tRect.left + tRect.width / 2;
  const points = [
    [cx, tRect.top + 2],
    [cx, tRect.top + tRect.height / 2],
    [cx, tRect.bottom - 2],
  ];
  const hitStack = points.map(([x, y]) => ({
    x: +x.toFixed(1),
    y: +y.toFixed(1),
    stack: document.elementsFromPoint(x, y).slice(0, 8).map((el) => {
      const cs = getComputedStyle(el);
      return {
        selector: selectorFor(el),
        tag: el.localName,
        inTarget: el === root || root.contains(el),
        position: cs.position,
        zIndex: cs.zIndex,
        pointerEvents: cs.pointerEvents,
      };
    }),
  }));

  return {
    found: true,
    viewport: [innerWidth, innerHeight],
    target: {
      selector: sel || null,
      rect: [+tRect.x.toFixed(1), +tRect.y.toFixed(1), +tRect.width.toFixed(1), +tRect.height.toFixed(1)],
    },
    scanned,
    truncated,
    layers: layers.slice(0, 80),
    hitStack,
  };
}
