# agent-skills

Personal Agent Skills I use with Codex, Claude Code, and OpenCode.

English | [简体中文](README.zh-CN.md)

## Skills

| Skill | Category | Depends on | What it does |
| --- | --- | --- | --- |
| [`using-simplify`](skills/using-simplify/SKILL.md) | `engineering` | `simplify` | Checks the diff when a coding task is wrapping up and decides whether cleanup is needed (`Lite` / `Standard` / `Strict`). |
| [`simplify`](skills/simplify/SKILL.md) | `engineering` | — | Runs the cleanup pass to remove leftover complexity from the current task without touching unrelated code. |
| [`diagnosing-blind-environments`](skills/diagnosing-blind-environments/SKILL.md) | `engineering` | — | Checklist for debugging systems where you cannot inspect internal state directly; check whether logs/callbacks/beacons are broken before blaming the target. Includes a [worked example](skills/diagnosing-blind-environments/references/case-hackertube.md). |
| [`repo-judge`](skills/repo-judge/SKILL.md) | `engineering` | — | Analyzes coupling across a repository using Axiomatic Design (rows = design parameters, columns = functional requirements) and outputs a matrix diagram with an explanation. |
| [`ui-replica`](skills/ui-replica/SKILL.md) | `frontend` | — | Replicates a web UI or motion sequence from a live URL, screenshot, or recording using Playwright/CDP measurements (`probe`, `capture`, `verify`) and extracts a reusable kit. |
| [`notes-for-media`](skills/notes-for-media/SKILL.md) | `media` | — | Turns video/audio URLs or local files into Markdown notes using `yt-dlp`, `faster-whisper`, keyframe extraction, and LLM summarization. |
| [`aep`](skills/aep/SKILL.md) | `thinking` | — | Explains a concept by tracing how conditions and mechanisms actually connect, instead of reciting textbook definitions. |
| [`silly`](skills/silly/SKILL.md) | `thinking` | `aep` | Breaks down a decision by surfacing hidden costs, incentives, and exit conditions. |

## Install

`scripts/install.py` copies selected skills (and their dependencies) to `~/.agents/skills` (Codex), `~/.claude/skills` (Claude Code), or `~/.config/opencode/skills` (OpenCode). If a skill already exists, `--replace` moves the old copy into a backup folder outside `skills/` before writing.

```bash
# List skills and dependencies
python scripts/install.py --list

# Preview without writing files
python scripts/install.py --client codex --dry-run

# Install all skills
python scripts/install.py --client codex --replace
python scripts/install.py --client claude --replace
python scripts/install.py --client opencode --replace

# Install one skill (dependencies are added automatically)
python scripts/install.py --client claude --skill using-simplify
python scripts/install.py --client codex --skill silly
python scripts/install.py --client opencode --skill repo-judge
```

Skills marked `implicit_invocation: false` in `skills/manifest.json` (`aep`, `simplify`) are only triggered when you invoke them explicitly; the installer adds `disable-model-invocation: true` automatically when installing for Claude Code.

## Check & Test

```bash
pip install -r requirements-dev.txt
python scripts/check.py
python -m unittest discover -s tests -v
```

## Other Skills

- [reasoning-anything](https://github.com/chow651/reasoning-anything) — Separate repo because it ships its own Python solver environment (`z3`, `ortools`, `clingo`, `sympy`, `scipy`).

## License

[MIT](LICENSE)
