<div align="center">

# agent-skills

**Modular Agent Skills collection for Codex, Claude Code, and OpenCode — backed by a declarative dependency manifest, atomic rollback installer, and cross-platform CI.**

[![Check bundle](https://github.com/chow651/agent-skills/actions/workflows/check.yml/badge.svg)](https://github.com/chow651/agent-skills/actions/workflows/check.yml)
[![Skills 7](https://img.shields.io/badge/skills-7-2ea44f?style=flat-square)](#included-skills)
[![Tests 12/12](https://img.shields.io/badge/tests-12%2F12%20passed-2ea44f?style=flat-square)](tests/test_install.py)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)

English | [简体中文](README.zh-CN.md)

</div>

---

## Why This Exists

Most skill collections are loose folders of Markdown files copied around by hand: cross-skill dependencies break silently, explicit-only skills accidentally auto-trigger in Claude Code, broken local links go unnoticed, and failed overwrites corrupt user customizations.

`agent-skills` treats Agent Skills as a **validated, installable package**:

- **Declarative manifest (`skills/manifest.json`)**: declares categories, explicit dependency edges (`using-simplify -> simplify`, `silly -> aep`), and invocation policies.
- **Cross-host atomic installer (`scripts/install.py`)**: resolves dependencies topologically (rejecting cycles), adapts invocation policies per host (`allow_implicit_invocation` for Codex, `disable-model-invocation: true` injection for Claude Code), stages outside the discovery tree, backs up existing installations safely, and rolls back automatically on interruption.
- **Automated bundle validator (`scripts/check.py` + GitHub Actions)**: verifies manifest-to-directory parity, frontmatter & `agents/openai.yaml` schemas, dependency integrity, and every local Markdown link across Ubuntu and Windows.

---

## Included Skills

| Skill | Category | Dependencies | Implicit Invocation | What It Does |
| --- | --- | --- | --- | --- |
| [`using-simplify`](skills/using-simplify/SKILL.md) | `engineering` | `simplify` | Yes | Finish-line router that inspects task diff signals and selects `Lite` / `Standard` / `Strict` cleanup mode before claiming completion. |
| [`simplify`](skills/simplify/SKILL.md) | `engineering` | — | No | Finish-line code cleanup execution protocol to eliminate redundant abstractions and maintenance debt without drifting out of scope. |
| [`diagnosing-blind-environments`](skills/diagnosing-blind-environments/SKILL.md) | `engineering` | — | Yes | Debugging methodology for opaque systems with indirect signals — audits observation channels before blaming the subject, with a [worked postmortem case](skills/diagnosing-blind-environments/references/case-hackertube.md). |
| [`repo-judge`](skills/repo-judge/SKILL.md) | `engineering` | — | Yes | Repository-wide functional coupling analysis based on Nam P. Suh's Axiomatic Design Independence Axiom, producing a `DP × FR` design matrix and structural diagnosis. |
| [`notes-for-media`](skills/notes-for-media/SKILL.md) | `media` | — | Yes | Progressive-disclosure pipeline turning YouTube, Bilibili, podcasts, or local video/audio into structured notes via `yt-dlp`, `faster-whisper`, keyframe extraction, and LLM summarization. |
| [`aep`](skills/aep/SKILL.md) | `thinking` | — | No | Explains concepts through causal relationships, boundary conditions, and transferable mental models rather than surface definitions. |
| [`silly`](skills/silly/SKILL.md) | `thinking` | `aep` | Yes | Combines with `aep` to pressure-test decisions, incentives, hidden costs, and exit conditions. |

---

## Quick Start

```bash
# 1. Inspect available skills and dependency graph
python scripts/install.py --list

# 2. Preview an install plan without modifying disk
python scripts/install.py --client codex --dry-run

# 3. Install all skills to Codex (~/.agents/skills), Claude Code (~/.claude/skills), or OpenCode (~/.config/opencode/skills)
python scripts/install.py --client codex --replace
python scripts/install.py --client claude --replace
python scripts/install.py --client opencode --replace
```

Install specific skills (dependencies are added automatically):

```bash
# Automatically installs simplify + using-simplify
python scripts/install.py --client claude --skill using-simplify

# Automatically installs aep + silly
python scripts/install.py --client codex --skill silly

# Standalone engineering / media skills
python scripts/install.py --client opencode --skill diagnosing-blind-environments --skill repo-judge
python scripts/install.py --client opencode --skill notes-for-media
```

Example `--dry-run` output:

```json
{
  "client": "claude",
  "target": "~/.claude/skills",
  "skills": ["simplify", "using-simplify"],
  "backup": null,
  "dry_run": true
}
```

---

## Companion Projects

- **[reasoning-anything](https://github.com/chow651/reasoning-anything)** — Standalone multi-engine formal reasoning workbench & Agent Skill compiling rules, constraints, protocols, and uncertainty into solver-checked `AuditCertificate` outputs (`Z3`, `OR-Tools CP-SAT`, `Clingo ASP`, `SymPy`, `SciPy HiGHS`, Bayes/EVPI, Nash, Causal).

---

## Verification & Repository Structure

```bash
pip install -r requirements-dev.txt
python scripts/check.py
python -m unittest discover -s tests -v
```

<details>
<summary>Directory layout</summary>

```text
agent-skills/
├── skills/
│   ├── manifest.json                   # Skill registry, categories, dependencies, and policies
│   ├── aep/                            # Causal explanation & mental-model skill
│   ├── silly/                          # Decision & tradeoff analysis skill (depends on aep)
│   ├── diagnosing-blind-environments/  # Observation-channel-first debugging + worked case
│   ├── repo-judge/                     # Axiomatic Design DP×FR repository coupling audit
│   ├── notes-for-media/                # Video/audio -> structured notes pipeline + transcribe.py
│   ├── simplify/                       # Code-task closure cleanup protocol
│   └── using-simplify/                 # Closure signal router (depends on simplify)
├── scripts/
│   ├── install.py                      # Multi-host installer with atomic backup & rollback
│   └── check.py                        # Schema, dependency, and local-link validator
├── tests/test_install.py               # 12 unit tests covering resolution, adapters, and rollback
├── docs/                               # Skill design principles and philosophy
└── examples/                           # Worked cases for simplify and thinking skills
```

</details>

## License

[MIT](LICENSE)
