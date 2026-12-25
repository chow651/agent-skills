# Running in Instabox

Instabox is the cloud Linux box used for this skill. Simular Box is a separate service; do not mix the two CLIs or claim one installed something on the other.

## What was verified

On the user's `main` Instabox:

```text
Linux instabox-main 6.18
user
Node 22.23.3
npm 10.9.9
Bun 1.4.4
Chromium 154.0.8037.57
Playwright 1.65.2
git 2.47.3
Python 3.13.5
/data 20G total, 15G free
4 vCPU, 8 GB RAM
ffmpeg 7.1.5 (apt)
```

Template: `agent-browser`. Free plan: max 480 minutes, 30 minute idle auto-suspend, 20 GB persistent `/data`.

Verified on 2026-12-02 and 2026-12-03:

- `npm test` in Instabox: canary + browser e2e PASS, 29/29.
- Exact fixture PASS; slow fixture FAIL with failed tracks.
- Factory replica `a.brand` capture: 109 frames, 15 animations; exact recapture PASS with 9/9 tracks.
- lusion.co (WebGL): probe + 271-frame load capture + region analysis; exposed the virtual-scroll gap.
- Repo path: `/data/work/ui-replica`.
- Skill path: `/data/home/.claude/skills/ui-replica` and `/data/home/.agents/skills/ui-replica`.

## Sync the repo

Commit first. Instabox gets `git archive HEAD`, not uncommitted files.

```sh
node scripts/box-sync.mjs --box main --remote /data/work/ui-replica
```

This:

1. Checks the working tree is clean.
2. Creates a tar of `HEAD`.
3. `instabox push` the tar to `/data/tmp/ui-replica.tar`.
4. Extracts it into `/data/work/ui-replica`.
5. Runs `npm install` in `scripts/`.

Run the test suite there:

```sh
node scripts/box-sync.mjs --box main --remote /data/work/ui-replica --test
```

Or directly:

```sh
instabox exec main -- 'cd /data/work/ui-replica/scripts && CHROME_PATH=/usr/bin/chromium MOTION_REPLICA_NO_SANDBOX=1 npm test'
```

## Install the skill

Claude Code and the Instabox agent use different skill roots. Install both:

```sh
instabox push main G:\onerepo\ui-replica /data/home/.claude/skills
instabox push main G:\onerepo\ui-replica /data/home/.agents/skills
```

Then install dependencies in each copy:

```sh
instabox exec main -- 'for d in /data/home/.claude/skills/ui-replica/scripts /data/home/.agents/skills/ui-replica/scripts; do cd "$d" && npm install --no-audit --no-fund; done'
```

Verify:

```sh
instabox exec main -- 'wc -c /data/home/.claude/skills/ui-replica/SKILL.md; find /data/home/.claude/skills/ui-replica -type f -not -path "*/node_modules/*" | wc -l'
```

Expected: `SKILL.md` present, `node_modules/playwright-core` resolvable, and roughly 60 skill files.

## Live preview

The replica this skill was built against lives in the easy-loop checkout, not in this repo. Serve it from there:

```sh
instabox exec main -- 'cd /data/work/easy-loop/docs/iterations/frontend-factory/replica && nohup node serve.mjs . 8898 > /data/tmp/replica.log 2>&1 &'
instabox port publish main 8898 --private
```

`--private` prints a tokenized URL. The URL only answers while the box runs. Stop the server when done; do not leave an unpublished test server running.

## Capture

```sh
instabox exec main -- 'cd /data/work/ui-replica/scripts && CHROME_PATH=/usr/bin/chromium MOTION_REPLICA_NO_SANDBOX=1 node motion.mjs capture --url http://127.0.0.1:8898/ --selector "a.brand" --trigger hover --duration 1600 --pre-roll 200 --fps 60 --viewport 1440x900 --track "a.brand,.brand-flower,.brand-out,.brand-in" --out /data/tmp/box-factory-brand-ref'
```

Use `/data/tmp` for scratch captures. Use `/data/work` for repos and results you want to keep.

## Instabox-specific browser behavior

Headless Chromium inside Instabox drops the real `:hover` state after `Page.captureScreenshot`. The page is still loaded and the pointer event fired, but the next screenshot sees the un-hovered state. This is why a normal `page.mouse.move` capture records no motion on Instabox even though it works on Windows.

The skill handles it:

- `capture` sends a real pointer move, then forces the target's `:hover` through CDP `CSS.forcePseudoState`.
- `track.json` is read after each screenshot, not only inside a rAF callback. Some Chromium/Linux builds apply animated styles one paint later.
- Both changes are harmless on Windows and are covered by the same e2e fixture.

Do not remove either workaround without rerunning the Instabox smoke test.

## Long jobs

`instabox exec` on the box side has a 60 second ceiling. For anything longer (a Long capture, a big site), start it detached and read the log afterwards:

```sh
instabox exec main -- 'cd /data/work/ui-replica/scripts && nohup node motion.mjs capture ... > /data/tmp/run.log 2>&1 & echo started $!'
instabox exec main -- 'ls /data/tmp/<out>/frames | wc -l; tail -c 300 /data/tmp/run.log'
```

A 271-frame 1440x900 WebGL capture took about 2.5 minutes (roughly 0.5s per frame).

## Cost and lifecycle

- `instabox resume main` starts the VM. `instabox suspend main` pauses it.
- 30 minutes idle auto-suspend.
- Free plan max 480 running minutes.
- Waking an existing box preserves `/data` and processes.
- Prefer the existing `main` for this workflow. Create a separate box only when isolation is worth the extra setup.

## ffmpeg

Installed with `sudo apt-get update && sudo apt-get install -y ffmpeg` (7.1.5). The video path decodes through Chromium and does not need it; it is there for decoding clips that Chromium refuses, and for exporting frames into a directory that `analyzeFrames` can read.

## Security

- Never put tokens or passwords in a pushed repo, capture, or log.
- Use `instabox secrets` for credentials; do not write them into commands that end up in shell history.
- Instabox is a shared external computer. Treat captured pages and files as data that leaves the local machine.
- Do not publish a port publicly unless the user asked for it. Use `--private`.
