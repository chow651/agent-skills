# Capture

## Why a virtual clock

Screenshot loops on the real clock measure the machine, not the motion. A slow screenshot makes the next frame later than the previous one, and CSS animations keep running between screenshots. The capture must freeze time, advance it exactly one frame, screenshot, repeat.

`scripts/inpage/clock.js` replaces, before any page script runs:

- `performance.now`, `Date`, `Date.now`
- `setTimeout`, `setInterval`, `requestIdleCallback`
- `requestAnimationFrame`
- `document.timeline.currentTime`
- `Animation.currentTime` for CSS animations and WAAPI
- `<video>` playback through `currentTime`

It seeds `Math.random` so particles and procedural motion repeat. The page sees a steady `rafHz`; each screenshot is the state at `t = frame / fps`.

The clock is adapted from reanimate's MIT-licensed implementation. See `../THIRD_PARTY_NOTICES.md`.

## Triggers

| Trigger | What happens |
| --- | --- |
| `hover` | Real mouse move to the target center at `t=0` |
| `click` | Coordinate or locator click on the target at `t=0`; the URL change is recorded |
| `leave` | Enter the target, hold one frame, then move the pointer away (hover-out) |
| `move` | Sweep the pointer across the target over `--move-ms` (mousemove parallax) |
| `drag` | Press at the center, travel `--drag-dx/--drag-dy` over `--drag-ms`, release |
| `none` | No input; capture an idle loop |
| `load` | Capture from navigation; load animations are already in the track |
| `scroll` | Scroll the target onto the trigger line, then capture from that moment |

The pointer triggers act on every frame, because the path is the measurement: a mousemove
parallax that only lands on the target once carries no curve. Coordinates are viewport-relative
and the same code path drives shadow and light DOM.

`leave` does not force `:hover` through CDP. A forced pseudo-class is a CSS state that would
survive the pointer leaving, which hides exactly the transition being measured.

`click` records `navigation` in `capture.json`: `from`, `atTrigger`, `to`, and whether the
injected clock survived. A soft route change (history API) keeps the clock and the tracker, so
the transition is measurable. A hard navigation replaces the document, restarts the clock, and is
reported as a warning; only SPA transitions are measurable that way.

### Scroll as a trigger

Scroll-triggered reveals (IntersectionObserver + class, GSAP ScrollTrigger, a sticky header
that changes state) still run on the time axis once they open, so they use the normal frame
capture. `--scroll-ratio R` puts the target top at `R × viewport height`.

Two details decide whether this works at all:

1. **Cross the line, do not sit on it.** An element whose top is exactly at the observer's
   trigger line has zero intersection ratio, so an observer that fires at that ratio never
   runs. The capture places the target, then steps down in 8px increments until the target's
   subtree actually owns an animation, and records `crossedPx` in `capture.json`.
2. **Give the browser real frames.** Observers are delivered on real rendering frames, which
   the virtual clock does not drive. A short real wait follows the scroll; because the clock
   is frozen, new transitions are paused near their first frame instead of running on the
   real clock.

### Virtual scrollers

Some pages do not scroll: the document stays one viewport tall and the site moves a wrapper with
transforms driven by wheel events (Lenis, Locomotive, custom WebGL scrollers). Measured on
lusion.co: `scrollHeight` 900 at a 900px viewport, `window.scrollTo` does nothing, and the page
still says "scroll to explore".

On such a page `--trigger scroll` and `--axis scroll` are inert, and the probe says so instead of
leaving an empty track. Capture the motion by time instead (`--trigger load`) or drive the wheel
with `--pre-js` and a real `page.mouse.wheel`, then read the transform of the moving wrapper from
the track. Wheel-driven scroll as a first-class axis is not implemented yet.

`--pre-roll` is ignored for this trigger: frames before the scroll show the element
off-screen and carry no information. `capture.json` records `scrollTrigger`
(`requested`, `actual`, `viewportTop`, `animations`, `crossedPx`), so a capture that never
triggered is visible in the evidence rather than silently empty.

Track the animated descendants, not just the container: a heading that reveals per character
keeps its own opacity at 1 while its spans go 0 → 1.

### Scroll as the axis

For effects where the scroll position itself is the input — sticky/pinned elements, parallax,
`animation-timeline: scroll()` — there is no animation timeline to sample. Use
`--trigger none --axis scroll`:

```sh
node scripts/motion.mjs capture --url URL --selector '.pinned' \
  --trigger none --axis scroll --scroll-from 0 --scroll-to max --scroll-step 120 \
  --track '.pinned,.parallax-layer' --out .motion/pinned
```

Samples carry `s` (scroll offset in px) and `t` (virtual ms). No frames are written: there is
no timeline to step through. `verify` then compares series by offset and reports
`axis: scroll` with `axisUnit: px`.

## Who paints what

A property check on the target answers a narrower question than it looks like. The reference
header this section exists for is `background: rgba(0,0,0,0)` and `backdrop-filter: none`,
while the blur that washes its content lives on two absolutely positioned child divs with
`backdrop-filter: blur(64px) saturate(1.5)` and a five-stop `mask-image`. Reading the header
alone says "no blur"; the page visibly has one.

`capture` writes `layers.json` for every run:

- every fixed/sticky box, plus every element carrying `backdrop-filter`, `filter` or
  `mask-image`, whether or not it sits inside the target;
- rect, `position`, `z-index`, `pointer-events`, the paint properties, and whether the box
  overlaps the target;
- the `elementsFromPoint` stack at three points inside the target.

The two views disagree on purpose: a layer that paints a wash is almost always
`pointer-events: none`, so it never shows up in the hit stack. Hit testing tells you what would
receive a click; only the DOM scan tells you what is painted on top. `motion-spec.json.overlays`
carries the short list to rebuild from — the layers that overlap the target and are not part of
it.

The snapshot is taken at the capture position: before the first frame, and for `--axis scroll`
at the starting offset. If the overlap you care about only exists elsewhere on the page, capture
from that position.

## Split text

Per-character spans change layout even when no font property changes: each extra inline-level
box can break kerning. Measured on one heading, `display: inline-block` per character rendered
25px wider than the same string at the same font, size and tracking; `display: inline` stayed
within 0.4px.

`capture` measures it. For any element whose children are all leaf spans in the parent's own
font, it compares `Range.getBoundingClientRect().width` with `canvas.measureText()` of the same
text using the same font, size and letter spacing. A single-line drift above 1px is written to
`capture.json.textSplit`, and `verify` turns it into a setup warning: every width in that
capture is then measured against a wrong baseline.

The same split has a second consequence. `display: inline` keeps kerning but ignores
`transform`/`translate`, so a per-character rise written on inline spans never paints. That is
why the applicability of tracked properties is recorded as well; see `verify.md`.

## Selectors

Shadow roots: an element inside an open shadow root is resolved by `__motionProbe.resolve`, so a
plain selector still works for the clip, the track, `inspect` and `layers`. Interactions inside a
shadow root are sent by coordinates (the click/hover center), which needs no DOM path. Closed
shadow roots stay unreadable: only pixels.

### Viewport and DPR matrix

`--viewport` and `--dpr` take comma lists. A matrix writes one directory per combination:

```sh
node scripts/motion.mjs capture --url URL --selector '.hero' --trigger load \
  --viewport 1440x900,390x844 --dpr 1,2 --out .motion/hero
# -> .motion/hero/1440x900, .motion/hero/1440x900@2x, .motion/hero/390x844, .motion/hero/390x844@2x
```

A single combination keeps the caller's `--out`. `verify` refuses a pair whose `dpr` differs.

Prefer a semantic parent:

```text
a.brand
[data-testid="pricing-card"]
nav > button[aria-haspopup="menu"]
```

Avoid generated classes such as `css-1x2y3z` or `sc-abc123`. `discover` generates stable selectors by id, then useful classes, then a short parent chain. Re-run `discover` after a deploy if the class names changed.

## Tracks

`--track` accepts a comma-separated list. Each selector is sampled every animation frame:

```text
x, y, width, height
opacity
transform (parsed to translateX, translateY, scaleX, scaleY, rotate)
color, background-color, background-image
box-shadow, filter, backdrop-filter, clip-path
display, visibility, border-radius, z-index
```

Track the moving element itself, not only its container. For a logo sequence, track the flower and each glyph group. For a menu, track the trigger, panel and first/last item.

For each tracked selector, `inspect.json.elements` records `tag`, `display` and any
`inertProperties` — the properties that are computed but never painted there. `verify` uses it
to separate "the value moved" from "the screen moved".

## Animation extraction

Two sources are merged:

1. The in-page tracker records every animation object it sees during the capture, including short-lived transitions that are gone by the end.
2. `inspect.js` runs after the capture and records fonts, libraries, `@keyframes` rules and computed styles on the target subtree.

For each animation, keep:

- `kind`: `CSSAnimation`, `CSSTransition`, `Animation` (WAAPI), or a library-specific marker.
- `selector` and `pseudo`.
- `timing.duration`, `timing.delay`, `timing.endDelay`, `timing.iterations`, `timing.direction`, `timing.fill`, `timing.easing`.
- `keyframes` with offsets and per-keyframe easing.
- `firstSeenMs` relative to the trigger.
- `withinTarget`.

Animations with `firstSeenMs < -50` when the trigger is `hover` or `click` belong to page load, not the interaction. Do not mix them into the interaction spec.

## Capture shape

`--duration` is the window after the trigger. `--pre-roll` keeps frames before the trigger so the resting state is visible. `--fps 60` is the default and should not be lowered for timing work; 30 fps loses holds shorter than 33 ms.

The crop is the target box plus `--pad` pixels. If the target moves outside its initial box, increase `--pad` or capture the full viewport.

## Limits

- CSS animations on the compositor can lag a frame during screenshot. The track is still exact because it samples the page clock; the frame is evidence, not the only timing source.
- `requestAnimationFrame` loops that use their own clock, or Web Workers that never yield, can escape the virtual clock. Record that as a limitation.
- Cross-origin iframes and closed shadow roots cannot be read. Capture their pixels and note the boundary.
- Canvas/WebGL motion is visual only unless the source exposes uniforms or a scene graph.
- A page with a consent wall, login, or anti-bot challenge needs a prepared browser profile or a screen recording.
