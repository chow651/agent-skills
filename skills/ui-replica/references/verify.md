# Verify

`verify` answers three separate questions:

1. Did the same elements move?
2. Did they move with the same timing, direction and shape?
3. Did the pixels match at the same timestamp?

A single "looks good" score is not an answer. Each property is reported separately.

## Setup check

`capture.json` must match on:

- viewport
- dpr
- fps
- trigger
- selector
- duration
- pre-roll

A mismatch is a warning and a failure. Do not compare a 1440 capture with a 1280 capture, or a 60 fps capture with a 30 fps capture, then call the difference a motion bug.

## Track check

For every selector and property in both tracks:

- Align by `t` relative to the trigger. Do not auto-align the start.
- Compute mean absolute error, max absolute error, RMSE and relative error over the measured range.
- Compute the first/last change, duration, peak and trough for both.
- Compute turning points and their time delta.

When the track is offset-axis (`axis: scroll`, produced by `capture --axis scroll`), the
alignment key is `s`, the scroll offset in px, instead of `t`. Everything else is the same
computation, so read the thresholds as pixels: `--timing-threshold 80` means 80px of scroll,
not 80ms. The report states `axis` and `axisUnit` so the numbers cannot be read as ms by
mistake. Frame comparison is skipped in this mode (there is no frame sequence) and the
report says so rather than printing a fake 0% mismatch.

Fail when:

- start, end or duration differ by more than `--timing-threshold` (default 80 ms);
- turning points differ in count or by more than the threshold;
- the movement direction from the start to the peak differs;
- the amplitude differs by more than `max(5 units, 10%)`;
- the mean absolute error is above `max(2 units, 5% of the reference amplitude)`.

The 5% shape gate is intentionally tighter than reanimate's 5% of travel for the mean; it additionally requires the amplitude and turning points to match. This catches "same endpoint, wrong path".

## Computed style is not paint

`getComputedStyle().transform` reports the interpolation, not the rendering. On a non-replaced
inline box (`display: inline`) a transform is computed, animated and returned as a matrix while
nothing moves on screen, because inline boxes are not transformable. `display: contents` has no
box at all. A track comparison cannot see this and will happily "pass".

`capture` records applicability per tracked selector in `motion-spec.json.elements`. `verify`
reports a row as inert when the property moved on at least one side but cannot paint there:

```text
  - inert #dot translateY: cannot paint on ref — display:inline: transforms on a non-replaced inline box do not paint
```

An inert row fails verify. Either the declaration is dead code and should be removed, or the
effect was never what it looked like. `--allow-inert translateY,rotate` accepts specific
properties and records the acceptance in the report; `--allow-inert '*'` accepts all of them,
which is a written decision, not a check.

The canary expects the failure: a fixture whose inline span transitions `translateY` must fail
against itself, and the same motion on an `inline-block` span must pass.

## Text split drift

If one side widened its line by splitting text (see `capture.md`), the two sides are measuring
different baselines. `verify` fails when the drifts differ by more than 1px:

```text
- setup warnings: text split drift differs on #h: ref 2.05px, clone 0px (kerning broken on one side; width comparisons invalid)
```

When both sides drift by the same amount they are still comparable to each other, which is
reported as a note rather than a failure — the numbers remain valid for the comparison and
invalid only as absolute widths.

Inert properties are checked per tracked selector. If the motion you care about is per
character, track a character (`.char`, `h2 .char`), or the check has nothing to inspect.

## Frame check

Frames are compared at the same frame index after the same trigger. The report includes:

- mean and max pixel mismatch;
- an activity curve (change since the previous frame);
- motion window start, end, peak and duration;
- timing error for start, end, duration and peak.

Frames catch layout, font, asset and occlusion changes that tracks cannot. Tracks catch timing and direction changes that frames can miss when the start state is similar.

## Canary

Run:

```sh
node scripts/motion.mjs verify --self-test
```

The canary builds a known 0→180→hold→0 rotation and verifies:

- exact clone: pass;
- +100 ms shift: fail;
- reversed second half: fail;
- missing hold: fail.

If any case has the wrong verdict, the verifier is broken. Do not trust a green run.

This exists because a frame comparison can pass a late-starting animation when it is allowed to align the starts. The canary forces the verifier to report the timing error rather than hide it.

## Reading a failure

| Symptom | Likely cause |
| --- | --- |
| all tracks fail start/end by the same amount | trigger latency or a missing initial delay |
| only the flower fails shape | wrong keyframes or missing reversal |
| glyphs fail stagger order | delays reversed or per-item delay math wrong |
| frames fail at rest | layout, font, asset or crop |
| frames fail only during motion | easing or intermediate keyframes |
| tracks pass, frames fail | visual state differs, not timing |
| tracks fail, frames pass | wrong timing that happens to look similar at sampled frames |

## Stop rule

Stop when every spec row passes and `verify --self-test` passes. If a row still fails after five rounds, report the row, its last numbers and the reason. Never relax a threshold silently. If the user accepts a looser bar, write the new threshold and why in the evidence.
