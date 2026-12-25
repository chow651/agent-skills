# Spec

The spec is not a description of the screenshot. It is a set of testable rows.

## Read order

1. `motion-spec.animations` for declared CSS/WAAPI timing.
2. `motion-spec.tracks` for the observed per-property window.
3. `inspect.json` for fonts, libraries, keyframes and static styles.
4. `frames/` only to confirm a hold, an occlusion, or a visual state that the track cannot express.

If the declared animation and the observed track disagree, the track wins for what the user sees; note the declared value and the measured value separately.

## Row format

| Element | Property | Trigger | Start | End | From | To | Hold / reverse | Easing | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |

Example from the Factory logo:

| Element | Property | Trigger | Start | End | From | To | Hold / reverse | Easing | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `.brand-flower` | rotate | hover | 0 ms | 1280 ms | 0° | 180° then 0° | hold at 180° around 300–850 ms; reverse after the wordmark | `cubic-bezier(0.85,0,0.7,0.95)` for the glyphs; flower uses the 12-keyframe `brand-flower-spin` | `motion-spec.animations`, `track.json`, `frames/` |
| `.brand-out` glyph 7 (leftmost) | translateY | hover | 530 ms | 860 ms | 0 | -50 px | one-shot | 330 ms cubic-bezier | `motion-spec.animations` |
| `.brand-out` glyph 1 (rightmost) | translateY | hover | 80 ms | 410 ms | 0 | -50 px | one-shot | 330 ms cubic-bezier | `motion-spec.animations` |
| `.brand-in` glyph 1 | translateY | hover | 80 ms | 410 ms | +50 px | 0 | one-shot | 330 ms cubic-bezier | `motion-spec.animations` |

Do not write "letters fade in"; write which letter, which property, which delay, which distance.

## Persistent vs one-shot

- **Persistent hover**: the state remains while the pointer stays. Capture at least 1.5 s and a leave sample.
- **One-shot sequence**: the page runs a timeline once and resets. Capture the reset and record the total duration.
- **Loop**: capture at least two periods. Record the period and the seam.

The Factory logo is one-shot: `mouseenter` adds `.is-hovering`; the class is removed after 1400 ms. A persistent hover implementation is wrong even if the first 300 ms look the same.

## Reversal and holds

`turningPoints` in `track.json` reports where the direction changes. A row must state:

- the value at the turn,
- the time of the turn,
- whether the turn is a hold (same value) or a reversal (different sign),
- the time the element returns to rest.

For the flower, the important assertion is not "rotate 180"; it is "reach 180, hold, then reverse to 0 after the wordmark stops". A clone that reaches 180 and stops passes a naive endpoint check and fails the track comparison.

## Gaps

Write them explicitly:

- declared duration vs visible duration,
- frame rate,
- missing font or asset,
- canvas/WebGL/iframe boundary,
- easing approximated because the source uses a spring or a custom `linear()`.

A gap is not a pass. It is a residual with a reason and a number.
