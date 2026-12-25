# agent-skills

我自己平时在 Codex、Claude Code 和 OpenCode 里用的一组 Agent Skills 合集。

[English](README.md) | 简体中文

## 收录的 Skills

| Skill | 分类 | 依赖 | 做什么用 |
| --- | --- | --- | --- |
| [`using-simplify`](skills/using-simplify/SKILL.md) | `engineering` | `simplify` | 代码任务快结束时看改动范围，决定要不要做收尾清理（`Lite` / `Standard` / `Strict`）。 |
| [`simplify`](skills/simplify/SKILL.md) | `engineering` | — | 在不改无关代码的前提下，清理这次任务留下的多余复杂度。 |
| [`diagnosing-blind-environments`](skills/diagnosing-blind-environments/SKILL.md) | `engineering` | — | 排查黑盒系统时的检查清单：日志、回调或探针没反应时，先确认观测通道有没有坏，再去怪被测程序。附[实际排查记录](skills/diagnosing-blind-environments/references/case-hackertube.md)。 |
| [`repo-judge`](skills/repo-judge/SKILL.md) | `engineering` | — | 用公理设计（行是设计参数 DP，列是功能需求 FR）分析整个仓库的功能耦合，输出矩阵图和说明。 |
| [`ui-replica`](skills/ui-replica/SKILL.md) | `frontend` | — | 用自带的 Playwright/CDP 脚本（`probe`、`capture`、`verify`）实测布局、色值和逐帧动效，从网页、截图或录屏复刻 UI 并提取可复用组件包。 |
| [`notes-for-media`](skills/notes-for-media/SKILL.md) | `media` | — | 用 `yt-dlp`、`faster-whisper`、关键帧提取和总结，把视频/音频链接或本地文件整理成 Markdown 笔记。 |
| [`aep`](skills/aep/SKILL.md) | `thinking` | — | 解释概念时讲清条件、因果和机制，不只背定义。 |
| [`silly`](skills/silly/SKILL.md) | `thinking` | `aep` | 拆解现实选择时的代价、激励和退路。 |

## 安装

`scripts/install.py` 用来把选中的 skill（连同依赖）复制到 `~/.agents/skills`（Codex）、`~/.claude/skills`（Claude Code）或 `~/.config/opencode/skills`（OpenCode）。目录里已有同名 skill 时，加 `--replace` 会先把旧目录移到 `skills/` 外部的备份目录里。

```bash
# 查看有哪些 skill 以及依赖关系
python scripts/install.py --list

# 只看不写
python scripts/install.py --client codex --dry-run

# 全部安装
python scripts/install.py --client codex --replace
python scripts/install.py --client claude --replace
python scripts/install.py --client opencode --replace

# 只装单个 skill（有依赖的会自动带上）
python scripts/install.py --client claude --skill using-simplify
python scripts/install.py --client codex --skill silly
python scripts/install.py --client opencode --skill repo-judge
```

在 `skills/manifest.json` 里标为 `implicit_invocation: false` 的 skill（`aep`、`simplify`）默认只允许手动调用；给 Claude Code 安装时脚本会自动往 frontmatter 里加上 `disable-model-invocation: true`。

## 校验与测试

```bash
pip install -r requirements-dev.txt
python scripts/check.py
python -m unittest discover -s tests -v
```

## 其他独立仓的 Skill

- [reasoning-anything](https://github.com/chow651/reasoning-anything) — 带独立的 Python 求解器环境（`z3`、`ortools`、`clingo`、`sympy`、`scipy`），所以单独放了一个仓库。

## License

[MIT](LICENSE)
