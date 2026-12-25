// Page-side helpers for discovery and inspection.
// Installed after load. No page state is modified except temporary attributes used by the caller.
(() => {
  if (window.__motionProbe) return;

  const esc = (s) => (window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/[^\w-]/g, (c) => `\\${c}`));

  // Open shadow roots are part of the rendered page but invisible to document.querySelector.
  // Accept an optional shadow-piercing flag so callers can opt out when a document selector is
  // enough.
  function deepQuery(selector, root = document) {
    let direct = null;
    try { direct = root.querySelector(selector); } catch { return null; }
    if (direct) return direct;
    for (const el of root.querySelectorAll('*')) {
      if (!el.shadowRoot) continue;
      const hit = deepQuery(selector, el.shadowRoot);
      if (hit) return hit;
    }
    return null;
  }

  // Every element reachable in the document, following open shadow roots. A cap keeps a page
  // with thousands of shadow hosts from turning inspection into a hang.
  function deepAll(root = document, limit = 20000) {
    const out = [];
    const walk = (scope) => {
      for (const el of scope.querySelectorAll('*')) {
        if (out.length >= limit) return;
        out.push(el);
        if (el.shadowRoot) walk(el.shadowRoot);
      }
    };
    if (root instanceof Element) out.push(root);
    walk(root);
    return out;
  }

  const usefulClasses = (el) => Array.from(el.classList)
    .filter((c) => c.length <= 40 && !/^(css|sc|jsx|svelte|astro|vite|chakra|tw)-[\w-]{4,}$/.test(c) && !/[[\]:/]/.test(c))
    .slice(0, 3);

  function uniqueSelector(el, pseudo = '') {
    const doc = el.ownerDocument;
    const unique = (s) => { try { return doc.querySelectorAll(s).length === 1; } catch { return false; } };
    if (el.id && unique(`#${esc(el.id)}`)) return `#${esc(el.id)}${pseudo}`;
    if (el === doc.documentElement) return `html${pseudo}`;
    if (el === doc.body) return `body${pseudo}`;
    const classes = usefulClasses(el);
    if (classes.length) {
      const s = el.localName + classes.map((c) => `.${esc(c)}`).join('');
      if (unique(s)) return s + pseudo;
    }
    const parts = [];
    let cur = el;
    for (let depth = 0; cur && depth < 5; depth++) {
      if (cur.id && unique(`#${esc(cur.id)}`)) { parts.unshift(`#${esc(cur.id)}`); break; }
      if (cur === doc.body) break;
      let step = cur.localName;
      const cs = usefulClasses(cur);
      if (cs.length) step += cs.map((c) => `.${esc(c)}`).join('');
      const parent = cur.parentElement;
      if (parent) {
        const same = Array.from(parent.children).filter((c) => c.localName === cur.localName);
        if (same.length > 1) step += `:nth-of-type(${same.indexOf(cur) + 1})`;
      }
      parts.unshift(step);
      const s = parts.join(' > ');
      if (unique(s)) return s + pseudo;
      cur = cur.parentElement;
    }
    return parts.join(' > ') + pseudo;
  }

  function visible(el) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || r.bottom < 0 || r.top > innerHeight) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.01;
  }

  const PROPS = [
    'opacity', 'transform', 'transform-origin', 'color', 'background-color', 'background-image',
    'box-shadow', 'filter', 'backdrop-filter', 'clip-path', 'display', 'visibility',
    'width', 'height', 'border-radius', 'z-index', 'font-size', 'font-weight', 'letter-spacing',
  ];

  function styleOf(el) {
    const cs = getComputedStyle(el);
    const out = {};
    for (const p of PROPS) {
      const v = cs.getPropertyValue(p);
      if (v && v !== 'none' && v !== 'normal' && v !== 'auto' && v !== 'static' && v !== 'visible') out[p] = v;
    }
    return out;
  }

  function describe(el) {
    const tag = el.localName;
    const role = el.getAttribute('role');
    const text = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('title') || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    return role ? `${tag}[role=${role}]` : tag;
  }

  function snapshot(limit = 500) {
    const all = [document.body, ...document.body.querySelectorAll('*')].slice(0, limit);
    const items = [];
    for (const el of all) {
      if (!visible(el)) continue;
      const r = el.getBoundingClientRect();
      items.push({
        selector: uniqueSelector(el),
        tag: el.localName,
        role: el.getAttribute('role') || null,
        label: describe(el),
        text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 80),
        rect: [+r.x.toFixed(2), +r.y.toFixed(2), +r.width.toFixed(2), +r.height.toFixed(2)],
        style: styleOf(el),
      });
    }
    return {
      url: location.href,
      scrollY,
      viewport: [innerWidth, innerHeight],
      elements: items,
      animations: animations(),
    };
  }

  function animations() {
    const out = [];
    let list = [];
    try { list = document.getAnimations(); } catch {}
    for (const a of list.slice(0, 200)) {
      const eff = a.effect;
      const target = eff && eff.target;
      let kf = [];
      try {
        kf = eff.getKeyframes().slice(0, 24).map((k) => {
          const props = {};
          for (const [p, v] of Object.entries(k)) {
            if (p !== 'computedOffset' && p !== 'composite') props[p] = v;
          }
          return props;
        });
      } catch {}
      out.push({
        kind: a.constructor.name,
        name: a.animationName || a.transitionProperty || a.id || '',
        selector: target ? uniqueSelector(target) : null,
        timing: eff ? eff.getTiming() : null,
        keyframes: kf,
        playState: a.playState,
        currentTime: a.currentTime,
        timeline: a.timeline ? a.timeline.constructor.name : null,
      });
    }
    return out;
  }

  function candidates() {
    const sels = [
      'a', 'button', '[role="button"]', '[role="tab"]', '[aria-haspopup]',
      '[aria-expanded]', 'summary', 'input', 'select', 'textarea', '[tabindex]',
    ];
    const seen = new Set();
    const out = [];
    for (const el of document.querySelectorAll(sels.join(','))) {
      if (seen.has(el) || !visible(el)) continue;
      seen.add(el);
      const r = el.getBoundingClientRect();
      const text = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('title') || '').replace(/\s+/g, ' ').trim().slice(0, 80);
      const type = (el.getAttribute('type') || '').toLowerCase();
      const inForm = !!el.closest('form');
      const unsafe =
        type === 'submit' || type === 'reset' || type === 'file' ||
        el.matches('[disabled], [aria-disabled="true"]') ||
        /delete|remove|pay|purchase|buy|checkout|submit|send|publish|logout|sign out|confirm|remove|delete/i.test(text);
      out.push({
        selector: uniqueSelector(el),
        tag: el.localName,
        role: el.getAttribute('role') || null,
        ariaHaspopup: el.getAttribute('aria-haspopup'),
        ariaExpanded: el.getAttribute('aria-expanded'),
        text,
        href: el.getAttribute('href') || null,
        type: type || null,
        inForm,
        unsafe,
        rect: [+r.x.toFixed(2), +r.y.toFixed(2), +r.width.toFixed(2), +r.height.toFixed(2)],
      });
    }
    return out;
  }

  window.__motionProbe = { uniqueSelector, snapshot, animations, candidates, deepQuery, deepAll, resolve: deepQuery };
})();
