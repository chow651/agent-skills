# agent-skills

Modular **Agent Skills** collection for Codex, Claude Code, and OpenCode — backed by a declarative dependency manifest, a cross-host atomic installer with rollback, and automated CI validation.

## Included Skills

| Skill | Category | Dependencies | Implicit Invocation | What it does |
| --- | --- | --- | --- | --- |
| [`using-simplify`](skills/using-simplify/SKILL.md) | `engineering` | `simplify` | Yes | Finish-line router that inspects task diff signals and selects `Lite` / `Standard` / `Strict` cleanup mode before claiming completion. |
| [`simplify`](skills/simplify/SKILL.md) | `engineering` | — | No | Finish-line code cleanup execution protocol to eliminate redundant abstractions and maintenance debt without drifting out of scope. |
| [`diagnosing-blind-environments`](skills/diagnosing-blind-environments/SKILL.md) | `engineering` | — | Yes | Debugging methodology for opaque systems where signals are indirect — audits observation channels before blaming the subject, with a worked postmortem case. |
| [`repo-judge`](skills/repo-judge/SKILL.md) | `engineering` | — | Yes | Repository-wide functional coupling analysis based on Nam P. Suh's Axiomatic Design Independence Axiom, producing a `DP × FR` design matrix and structural diagnosis. |
| [`notes-for-media`](skills/notes-for-media/SKILL.md) | `media` | — | Yes | Progressive-disclosure pipeline turning YouTube, Bilibili, podcasts, or local video/audio into structured notes via `yt-dlp`, `faster-whisper`, keyframe extraction, and LLM summarization. |
| [`aep`](skills/aep/SKILL.md) | `thinking` | — | No | Explains concepts through causal relationships, boundary conditions, and transferable mental models rather than surface definitions. |
| [`silly`](skills/silly/SKILL.md) | `thinking` | `aep` | Yes | Combines with `aep` to pressure-test decisions, incentives, hidden costs, and exit conditions. |

## Companion Projects

- **[reasoning-anything](https://github.com/chow651/reasoning-anything)** — Standalone multi-engine formal reasoning workbench & Agent Skill compiling rules, constraints, protocols, and uncertainty into solver-checked `AuditCertificate` outputs (`Z3`, `OR-Tools CP-SAT`, `Clingo ASP`, `SymPy`, `SciPy HiGHS`, Bayes/EVPI, Nash, Causal).

## Quick Start

List available skills and dependency graph:

```bash
python scripts/install.py --list
```

Install all skills for Codex (`~/.agents/skills`), Claude Code (`~/.claude/skills`), or OpenCode (`~/.config/opencode/skills`):

```bash
# Preview the install plan without touching disk
python scripts/install.py --client codex --dry-run

# Install all skills (use --replace to back up and update existing ones)
python scripts/install.py --client codex
python scripts/install.py --client claude
python scripts/install.py --client opencode
```

Install a single skill (dependencies are resolved and installed automatically):

```bash
# Automatically installs both simplify and using-simplify
python scripts/install.py --client claude --skill using-simplify

# Automatically installs both aep and silly
python scripts/install.py --client codex --skill silly

# Standalone media pipeline skill
python scripts/install.py --client opencode --skill notes-for-media
```

## Engineering Design

- **Manifest-driven dependency resolution (`skills/manifest.json`)**: Skills declare dependencies (`using-simplify -> simplify`, `silly -> aep`) and invocation policies. The installer resolves topological order and rejects circular dependencies.
- **Cross-host invocation adapter**: Explicit-only skills (`implicit_invocation: false`) map to `allow_implicit_invocation: false` in `agents/openai.yaml` for Codex and automatically inject `disable-model-invocation: true` into frontmatter when staging for Claude Code.
- **Atomic staging & rollback (`scripts/install.py`)**: Files are staged outside the discovery tree, existing installations are moved to a timestamped backup directory outside the skills folder, and any interrupted move automatically rolls back all touched skills.
- **Automated bundle validation (`scripts/check.py` + GitHub Actions)**: CI validates directory-to-manifest parity, YAML frontmatter, `agents/openai.yaml` schema, dependency integrity, and every local Markdown link on both Ubuntu and Windows.

## Verification

```bash
pip install -r requirements-dev.txt
python scripts/check.py
python -m unittest discover -s tests -v
```

## Repository Structure

```text
skills/
├── manifest.json                   # Skill registry, categories, dependencies, and policies
├── aep/                            # Causal explanation & mental-model skill
├── silly/                          # Decision & tradeoff analysis skill (depends on aep)
├── diagnosing-blind-environments/  # Observation-channel-first debugging + worked case
├── repo-judge/                     # Axiomatic Design DP×FR repository coupling audit
├── notes-for-media/                # Video/audio -> structured notes pipeline + transcribe.py
├── simplify/                       # Code-task closure cleanup protocol
└── using-simplify/                 # Closure signal router (depends on simplify)
scripts/
├── install.py             # Multi-host installer with backup & rollback
└── check.py               # Schema, dependency, and local-link validator
tests/
└── test_install.py        # Unit tests for resolution, adapters, and rollback
docs/                      # Skill design principles and philosophy
examples/                  # Worked cases for simplify and thinking skills
```

## License

[MIT](LICENSE)
