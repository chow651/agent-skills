# Sources

This skill is a synthesis, not a wrapper. The useful mechanisms were read from source, then reimplemented in one Node runtime. The only substantial copy is the virtual clock, with its MIT notice.

## reanimate

Repository: https://github.com/NiazMorshed2007/reanimate

Read:

- `skills/reanimate/SKILL.md`
- `skills/reanimate/references/capture.md`
- `skills/reanimate/references/verify.md`
- `skills/reanimate/scripts/capture.ts`
- `skills/reanimate/scripts/compare.ts`
- `skills/reanimate/scripts/easing.ts`
- `skills/reanimate/scripts/inpage/clock.js`

Taken:

- The virtual clock design: freeze `performance.now`, `Date`, timers, rAF, `document.timeline.currentTime`, CSS/WAAPI animations and video; advance frame by frame; seed `Math.random`.
- The trigger taxonomy: `load`, `scroll`, `hover`, `leave`, `move`, `drag`, `click`, `none`.
- Per-frame track fields and the idea of a motion window plus an activity curve.
- Setup-warning idea: captures with different viewport/fps/trigger must not be compared.
- Track time normalization: `t=0` at the trigger.

Rejected for this skill:

- Bun + `setup.sh` as the runtime. Windows was not the tested path.
- Comparison that auto-aligns the start and can hide a late animation.
- Relying on `inspect.json` alone after the motion; finished animations disappear. The tracker now records animations while they run.
- Element tracks limited to x/y/w/h/opacity/transform. This skill also records color, background, shadow, filter, clip-path and visibility.

Changed:

- `compare` no longer auto-aligns by default.
- The verifier checks turning points, amplitude and direction, not only the pixel activity window.
- The canary suite is part of the verifier.

## Motion Inspector

Repository: https://github.com/akintola4/motion-inspector

Read:

- `lib/types.ts`
- `lib/timing.ts`
- `lib/grouping.ts`
- `lib/css-props.ts`
- `lib/selector.ts`
- `lib/export/css.ts`
- `entrypoints/agent.ts`

Taken:

- The animation model: `kind`, `name`, `selector`, `duration`, `delay`, `endDelay`, `iterations`, `direction`, `fill`, `easing`, `keyframes`, `properties`.
- Reading `effect.getTiming()`, `effect.getKeyframes()` and stripping `computedOffset`/`composite`.
- `CSSAnimation` / `CSSTransition` / WAAPI classification.
- Stable selector strategy: id, useful classes, short parent chain, reject generated class noise.
- Capturing short-lived animations on `animationstart`/`transitionrun`, and patching `Element.animate` for WAAPI.
- GSAP detection through `window.gsap.globalTimeline`, tween vars and `parseEase`.
- JS-driven detection through a `MutationObserver` on inline styles.

Not taken:

- The Chrome side panel and manual scrubber. This skill is headless and scriptable.
- The full easing parser and exporter. The captured values are enough for a spec; code generation is a separate step.
- Scroll-driven animation control. It is detected but not controlled.

## motion2code

Repository: https://github.com/lovisdotio/motion2code

Read:

- `skills/motion2code/SKILL.md`
- `skills/motion2code/references/verification.md`
- `skills/motion2code/scripts/check_anim.py`
- `skills/motion2code/scripts/frame_diff.py`

Taken:

- "The video is the spec" discipline: study frames before building.
- Deterministic seek as a contract: same time, same frame.
- Canary and determinism checks: a verifier must fail a known-bad mutation.
- Side-by-side frame comparison and a worst-frame report.

Not taken:

- SVG/GSAP reconstruction. This skill measures a live DOM, not a motion-design clip.
- The Python runtime and the `window.anim` page contract.

## Craft Anything

Repository: https://github.com/storytold/craft-anything

Read:

- `crates/engine/src/tools/website_tools.rs`
- `crates/ai/src/rebuild/kinds/website.rs`
- `crates/ai/src/rebuild/study.rs`

Taken:

- The safe state-candidate list: `[aria-expanded=false]`, `[aria-haspopup]`, `[role=tab][aria-selected=false]`, `details > summary`.
- Excluding form controls and submit buttons from automatic state capture.
- State diffing by `aria-expanded`, `aria-selected`, `details.open`, visible dialogs and URL.
- The idea of a noise pass: parts that change by themselves should not be counted as the interaction.
- Multi-width static capture and pixel regression belong to the static layer, not the motion layer.

Not taken:

- The Rust engine and its MCP tool surface. This skill is Node + Playwright.
- `web_page_states_capture`'s limits: first controls only, no nested menus, no hover-only menus. The discovery loop here uses real hover and can traverse more candidates.
- Masking self-changing regions as noise instead of measuring them. In this skill, ambient changes are recorded and filtered per candidate, not hidden from the spec.

## The synthesis

| Need | Source idea | This skill |
| --- | --- | --- |
| Deterministic time | reanimate clock | `scripts/inpage/clock.js` |
| Animation ground truth | Motion Inspector | `inspect.js` + tracker animation capture |
| Per-frame motion | reanimate track | `tracker.js` + `track.json` |
| Safe interaction discovery | Craft Anything candidates | `discover.mjs` |
| Timing/direction verification | reanimate + motion2code canary | `compare.mjs` + `verify.mjs` |
| Stable selectors | Motion Inspector | `probe.js` |

## License

- reanimate: MIT, Copyright (c) 2026 Niaz Morshed. The virtual clock is adapted and notices are kept in `THIRD_PARTY_NOTICES.md`.
- Motion Inspector: MIT, Copyright (c) 2026 Akintola Tope. Ideas and data model only; no source copied.
- motion2code: MIT, Copyright (c) 2026 Lovis Odin. Ideas only; no source copied.
- Craft Anything: MIT/Apache-2.0. Ideas only; no source copied.
