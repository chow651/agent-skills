// Per-frame track sampler. Injected before page scripts so load-triggered motion is included.
// Time comes from the virtual clock when capture runs with --clock virtual.
(() => {
  const sels = __SELS__;
  const targetSelector = __TARGET__;
  const w = window;
  if (w.__motionTrack) return;

  // The tracker runs as an init script, before probe.js, so it carries its own shadow-aware
  // lookup: a tracked element inside an open shadow root is still a rendered element.
  const deepQuery = (selector, root = document) => {
    let direct = null;
    try { direct = root.querySelector(selector); } catch { return null; }
    if (direct) return direct;
    for (const el of root.querySelectorAll('*')) {
      if (!el.shadowRoot) continue;
      const hit = deepQuery(selector, el.shadowRoot);
      if (hit) return hit;
    }
    return null;
  };
  const targetEl = targetSelector ? deepQuery(targetSelector) : null;
  const props = [
    'opacity', 'transform', 'transform-origin', 'color', 'background-color',
    'background-image', 'box-shadow', 'filter', 'backdrop-filter', 'clip-path',
    'display', 'visibility', 'width', 'height', 'border-radius', 'z-index',
  ];
  w.__motionTrack = { samples: [], animations: [], seenAnims: new WeakSet(), running: true };

  const esc = (s) => (w.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/[^\w-]/g, (c) => `\\${c}`));
  const selectorFor = (el) => {
    if (!el || !el.ownerDocument) return null;
    const doc = el.ownerDocument;
    const unique = (s) => { try { return doc.querySelectorAll(s).length === 1; } catch { return false; } };
    if (el.id && unique(`#${esc(el.id)}`)) return `#${esc(el.id)}`;
    const parts = [];
    let cur = el;
    for (let depth = 0; cur && depth < 5; depth++) {
      if (cur.id && unique(`#${esc(cur.id)}`)) { parts.unshift(`#${esc(cur.id)}`); break; }
      if (cur === doc.body) break;
      let step = cur.localName;
      const classes = Array.from(cur.classList).filter((c) => c.length <= 40 && !/^(css|sc|jsx|svelte|astro|vite|chakra|tw)-[\w-]{4,}$/.test(c) && !/[[\]:/]/.test(c)).slice(0, 3);
      if (classes.length) step += classes.map((c) => `.${esc(c)}`).join('');
      const parent = cur.parentElement;
      if (parent) {
        const same = Array.from(parent.children).filter((c) => c.localName === cur.localName);
        if (same.length > 1) step += `:nth-of-type(${same.indexOf(cur) + 1})`;
      }
      parts.unshift(step);
      const s = parts.join(' > ');
      if (unique(s)) return s;
      cur = cur.parentElement;
    }
    return parts.join(' > ');
  };

  const collectAnimations = (t) => {
    let list = [];
    try { list = document.getAnimations(); } catch {}
    for (const a of list) {
      if (w.__motionTrack.seenAnims.has(a)) continue;
      w.__motionTrack.seenAnims.add(a);
      const eff = a.effect;
      const target = eff && eff.target;
      let keyframes = [];
      try {
        keyframes = eff.getKeyframes().slice(0, 24).map((k) => {
          const props = {};
          for (const [p, v] of Object.entries(k)) if (p !== 'computedOffset' && p !== 'composite') props[p] = v;
          return props;
        });
      } catch {}
      w.__motionTrack.animations.push({
        kind: a.constructor.name,
        name: a.animationName || a.transitionProperty || a.id || '',
        selector: selectorFor(target),
        pseudo: eff && eff.pseudoElement || null,
        timing: eff ? eff.getTiming() : null,
        keyframes,
        firstSeen: t,
        playState: a.playState,
        currentTime: a.currentTime,
        timeline: a.timeline ? a.timeline.constructor.name : null,
        withinTarget: targetEl ? (targetEl === target || targetEl.contains(target)) : true,
      });
    }
  };

  const readEls = () => {
    const els = {};
    for (const s of sels) {
      const el = deepQuery(s);
      if (!el) { els[s] = null; continue; }
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const style = {};
      for (const p of props) {
        const v = cs.getPropertyValue(p);
        if (v && v !== 'none' && v !== 'normal' && v !== 'auto' && v !== 'static' && v !== 'visible') style[p] = v;
      }
      els[s] = {
        x: +r.x.toFixed(2), y: +r.y.toFixed(2), w: +r.width.toFixed(2), h: +r.height.toFixed(2),
        style,
      };
    }
    return els;
  };

  // Called by the capturer after a screenshot, when the browser has flushed styles.
  // The rAF sampler is still useful for animation discovery, but its computed styles
  // can be one paint behind on some Chromium/Linux builds.
  w.__motionTrack.snap = () => ({ scrollY: w.scrollY, els: readEls() });

  const sample = () => {
    if (!w.__motionTrack.running) return;
    const t = performance.now();
    collectAnimations(t);
    w.__motionTrack.samples.push({ t, scrollY: w.scrollY, els: readEls() });
    requestAnimationFrame(sample);
  };
  requestAnimationFrame(sample);
})();
