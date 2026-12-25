#!/usr/bin/env node
import { captureMatrix, launchBrowser, parseArgs } from './lib.mjs';
import { capture } from './capture.mjs';
import { discover } from './discover.mjs';
import { probe } from './probe.mjs';
import { sampleVideo } from './video.mjs';
import { verify } from './verify.mjs';

const HELP = `
ui-replica — deterministic motion capture and verification.

  node motion.mjs probe    --url URL [--out DIR] [--viewport 1440x900] [--wait 2500]
  node motion.mjs discover --url URL [--out DIR] [--viewport 1440x900] [--max 24] [--headed]
  node motion.mjs capture  --url URL --selector CSS --trigger hover|click|leave|move|drag|load|scroll [options]
  node motion.mjs capture  --url URL --selector CSS --trigger none --axis scroll [options]
  node motion.mjs capture  --url URL --selector CSS --trigger move --viewport 1440x900,390x844 --dpr 1,2
  node motion.mjs video    --file clip.mp4 --regions 'hero:0,0,400,300' [--fps 60] [--out DIR]
  node motion.mjs verify   --ref DIR --clone DIR [--out DIR] [--timing-threshold 80]
  node motion.mjs verify   --ref DIR --clone DIR [--allow-inert translateY,rotate]
  node motion.mjs verify   --self-test

probe answers "what can be measured on this page" before any capture is promised: node
count against the inspect window, fixed/sticky and paint layers, canvas/video/iframe/shadow
presence, animations at rest, split-text drift, and which of those limit the evidence.

video measures a recording instead of a page: it seeks the video inside Chromium (no ffmpeg),
measures named regions per timestamp, and reports each region's motion window. Granularity is
bounded by the source frame rate, so the actual presented times are recorded next to the
requested ones.

capture options:
  --target CSS          element to hover/click/scroll-to (default: --selector)
  --track CSS,CSS       elements sampled every frame (default: --selector)
  --duration MS         capture length after the trigger (default 1800)
  --pre-roll MS         frames kept before the trigger (default 200)
  --wait-before MS      virtual settle before the trigger (default 600)
  --pre-js FILE|CODE    run JS after load, before the trigger (dismiss consent, open state)
  --fps N               virtual frame rate and screenshot rate (default 60)
  --viewport WxH        default 1440x900; a comma list captures each size into its own dir
  --dpr N               device scale factor (default 1); a comma list pairs with --viewport
  --pad PX              crop padding around the selector (default 24)
  --seed N              Math.random seed (default 1)
  --headed              show the browser

pointer triggers that act across frames, not once:
  --trigger move        sweep the pointer across the target (parallax on mousemove)
  --move-ms MS          sweep duration (default 400)
  --trigger drag        press, drag by --drag-dx/--drag-dy, release
  --drag-ms MS          drag duration (default 400)
  --drag-dx/--drag-dy   drag distance in px (default 200, 0)
  --trigger leave       hover the target, then leave one frame later (hover-out)

scroll trigger (effect opens when the element scrolls into view):
  --scroll-ratio R      place the target top at R x viewport height (default 0.9)
                        then capture frames from that moment; --pre-roll is ignored

scroll axis (pinned/parallax: compare by scroll offset instead of time):
  --axis scroll         samples scroll offsets, no frame sequence
  --scroll-from PX      start offset (default 0)
  --scroll-to PX|max    end offset (default max)
  --scroll-step PX      offset step (default 120)
                        verify --timing-threshold is then in px, not ms

Outputs per capture: frames/, frames.json, capture.json, inspect.json,
layers.json, track.json, motion-spec.json.

layers.json records fixed/sticky boxes and every backdrop-filter/mask/filter layer
near the target, plus the pointer hit stack at three points. It exists because an
effect on a child layer is invisible to a property check on the target and to
elementsFromPoint when that layer is pointer-events:none.

verify refuses rows built on properties that cannot paint (a transform on a
non-replaced inline box, display:contents) and reports a text-split that widened the
line. --allow-inert accepts specific properties and records the acceptance.
`;

const [cmd, ...rest] = process.argv.slice(2);
if (!cmd || cmd === '--help' || cmd === '-h') {
  console.log(HELP);
  process.exit(0);
}
const opts = parseArgs(rest);
try {
  if (cmd === 'discover') await discover(opts, { launchBrowser });
  else if (cmd === 'probe') await probe(opts, { launchBrowser });
  else if (cmd === 'video') await sampleVideo(opts, { launchBrowser });
  else if (cmd === 'capture') {
    const combos = captureMatrix(opts);
    if (combos.length === 1) {
      await capture(opts, { launchBrowser });
    } else {
      for (const combo of combos) {
        console.log(`capture ${combo.viewport} dpr ${combo.dpr} -> ${combo.out}`);
        await capture({ ...opts, viewport: combo.viewport, dpr: combo.dpr, out: combo.out }, { launchBrowser });
      }
    }
  }
  else if (cmd === 'verify') await verify(opts);
  else {
    console.error(`unknown command: ${cmd}`);
    console.log(HELP);
    process.exit(2);
  }
} catch (e) {
  console.error(e?.stack || String(e));
  process.exit(1);
}
