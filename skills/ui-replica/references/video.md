# Video references

Sometimes the only reference is a recording: a screen capture, a promo clip, a bug video. The
page can no longer be inspected, so the evidence has to come from pixels. This path measures a
recording instead of a live page.

## How it works

```sh
node scripts/motion.mjs video \
  --file clip.mp4 \
  --regions 'hero:0,0,720,400;cta:640,520,320,80' \
  --fps 60 \
  --out .motion/clip
```

- A local static server serves the file, so the canvas is not tainted.
- Chromium decodes it (`<video>`); no ffmpeg is required.
- For each timestamp the video is seeked, drawn to a canvas, and each named region is measured.
- Results go to `video-track.json`.

Per region, per frame:

| Field | Meaning |
| --- | --- |
| `coverage` | ink pixels / region area |
| `centroid` | ink centroid inside the region, in px |
| `inkBox` | `[x0, y0, x1, y1]` of ink inside the region |
| `meanColor` | mean RGB of ink pixels |

Ink is "pixels whose luminance differs from the frame's top-left corner by more than 26". A
screen recording almost always has a flat background there. If the corner is not background, crop
the region away from it or pre-process the frames.

`summary` per region gives `firstChangeMs`, `lastChangeMs`, `durationMs`, `peakPxPerMs`,
`startCoverage`, `startCentroid`. That is the number a spec needs: when the element started
moving, how long it moved, how fast it peaked.

## The frame rate is the ceiling

You cannot extract a resolution the recording never had. The tool states both numbers instead of
implying one:

- `sourceFrameIntervalMs` — the smallest non-zero gap between presented times (the container's
  cadence).
- `cadence.distinct` / `cadence.duplicateRate` — how many of the sampled frames were actually
  different states.
- `cadence.effectiveIntervalMs` — the real motion cadence after duplicates are removed.

Measured on a clip recorded at 30fps and muxed at 60: container 16.6ms, 30 distinct of 61
sampled (duplicate rate 0.51), effective cadence 34.5ms. Asking for a 4ms grid on that file
produces duplicates, not evidence. Read the effective cadence before quoting any duration below
it.

Seeking also snaps to decodable frames, so `samples[].t` is the presented time and
`samples[].requested` is what was asked for. Report the former.

## What to measure

Pick regions by what moves, not by what the layout calls itself:

- a glyph or a logo group, to get per-character or per-element timing;
- the bounding box of a panel, to get open/close travel;
- a fixed strip, to get scroll speed;
- a color patch, to get a cross-fade.

Several small regions beat one full-frame diff: a full-frame centroid mixes a moving hero with a
static nav and reports a motion that belongs to neither. Regions also let one clip answer several
questions (hero, CTA, footer) without re-recording.

## Comparing against a replica

`video-track.json` uses the same shape as `track.json` (`t` plus per-name values), but names are
region names, not selectors. Two ways to use it:

1. Read `summary` and implement the motion; then verify the replica the normal way (capture,
   `verify`), and compare the spec rows by hand.
2. Record the replica at the same crop and run `video` on it with the same regions, then compare
   the two `summary` blocks. Same regions, same units, so the deltas mean something.

Automatic cross-comparison (video reference vs live capture in one `verify`) is not implemented:
the reference side has region names and the clone side has selectors. Do not fake the mapping.

## Limits

- Occlusion: an element that passes behind another disappears from the ink measurement.
- Motion blur and compression smear the centroid; `inkBox` is more stable than `centroid` for
  fast motion.
- A cut or camera move changes the background, and the ink threshold then measures the cut.
  Trim to one shot.
- Regions are static; use a generous box around the travel, not a tight one, or the element
  leaves the measurement area.
- No source code, no keyframes: easing is inferred from the sampled curve, so quote the sampled
  points and the fitted interval, not a guessed `cubic-bezier`.
