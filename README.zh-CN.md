<div align="center">

# agent-skills

**面向 Codex、Claude Code 与 OpenCode 的模块化 Agent Skills 合集——带声明式依赖清单、跨宿主原子回滚安装器与双平台 CI 校验。**

[![Check bundle](https://github.com/chow651/agent-skills/actions/workflows/check.yml/badge.svg)](https://github.com/chow651/agent-skills/actions/workflows/check.yml)
[![Skills 7](https://img.shields.io/badge/skills-7-2ea44f?style=flat-square)](#收录技能一览)
[![Tests 12/12](https://img.shields.io/badge/tests-12%2F12%20passed-2ea44f?style=flat-square)](tests/test_install.py)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)

[English](README.md) | 简体中文

</div>

---

## 为什么做这套工程化封装

多数 Skill 仓库只是把一堆 Markdown 文件丢进目录靠人工拷贝：跨 Skill 依赖容易漏装、仅允许显式调用的 Skill 在 Claude Code 里意外自动触发、文档断链无人发现、覆盖安装中断还会弄坏本地定制。

`agent-skills` 把 Agent Skills 当作**可校验、可原子安装与回滚的软件包**来管理：

- **声明式清单（`skills/manifest.json`）**：显式声明分类、依赖边（`using-simplify -> simplify`、`silly -> aep`）与隐式触发策略。
- **跨宿主原子安装器（`scripts/install.py`）**：自动拓扑解析依赖并拒绝循环依赖；按宿主适配触发策略（Codex 校验 `agents/openai.yaml`，Claude Code 自动为显式 Skill 注入 `disable-model-invocation: true`）；安装时在发现目录外暂存并备份旧版，任何异常自动回滚。
- **全自动 CI 校验（`scripts/check.py` + GitHub Actions）**：在 Ubuntu 与 Windows 双平台校验目录与清单一致性、YAML frontmatter、`agents/openai.yaml` 规范、依赖完整性以及全仓每一条本地 Markdown 链接。

---

## 收录技能一览

| Skill | 分类 | 依赖 | 允许隐式触发 | 核心用途 |
| --- | --- | --- | --- | --- |
| [`using-simplify`](skills/using-simplify/SKILL.md) | `engineering` | `simplify` | 是 | 代码任务收尾路由器：按改动信号选择 `Lite` / `Standard` / `Strict` 清理模式，避免未检查就宣称完成。 |
| [`simplify`](skills/simplify/SKILL.md) | `engineering` | — | 否 | 代码收尾精简协议：在不越界的前提下消除冗余抽象与维护债务。 |
| [`diagnosing-blind-environments`](skills/diagnosing-blind-environments/SKILL.md) | `engineering` | — | 是 | 黑盒/盲环境排错方法论：在归因被测系统前先核验观测通道是否独立可靠，附[真实排错复盘案例](skills/diagnosing-blind-environments/references/case-hackertube.md)。 |
| [`repo-judge`](skills/repo-judge/SKILL.md) | `engineering` | — | 是 | 基于 Nam P. Suh 公理设计独立公理对完整软件仓库做功能耦合分析，输出 `DP × FR` 设计矩阵图与结构判读。 |
| [`notes-for-media`](skills/notes-for-media/SKILL.md) | `media` | — | 是 | 渐进式披露音视频笔记流水线：结合 `yt-dlp`、`faster-whisper`、关键帧提取与 LLM 总结将 YouTube / B 站 / 播客 / 本地媒体转为结构化笔记。 |
| [`aep`](skills/aep/SKILL.md) | `thinking` | — | 否 | 从已有认识出发讲清因果关系、边界条件与可迁移心智模型，把“听过词”推进到“会判断”。 |
| [`silly`](skills/silly/SKILL.md) | `thinking` | `aep` | 是 | 自动结合 `aep`，从现实代价、激励结构与退出条件拆解判断与决策盲区。 |

---

## 快速开始

```bash
# 1. 查看可用技能列表与依赖关系
python scripts/install.py --list

# 2. 干跑预览安装计划（不写盘）
python scripts/install.py --client codex --dry-run

# 3. 安装全部技能到 Codex (~/.agents/skills)、Claude Code (~/.claude/skills) 或 OpenCode (~/.config/opencode/skills)
python scripts/install.py --client codex --replace
python scripts/install.py --client claude --replace
python scripts/install.py --client opencode --replace
```

按需安装单个技能（依赖会自动补全）：

```bash
# 自动一并安装 simplify 与 using-simplify
python scripts/install.py --client claude --skill using-simplify

# 自动一并安装 aep 与 silly
python scripts/install.py --client codex --skill silly

# 安装独立工程 / 媒体技能
python scripts/install.py --client opencode --skill diagnosing-blind-environments --skill repo-judge
python scripts/install.py --client opencode --skill notes-for-media
```

`--dry-run` 输出示例：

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

## 独立伴生旗舰项目

- **[reasoning-anything](https://github.com/chow651/reasoning-anything)** — 独立的多引擎自验证形式化推理工作台与 Agent Skill，把自然语言规则、约束、协议与不确定性编译为求解器核验的 `AuditCertificate`（内置 `Z3`、`OR-Tools CP-SAT`、`Clingo ASP`、`SymPy`、`SciPy HiGHS`、贝叶斯 EVPI、纳什均衡与因果后门识别）。

---

## 校验与目录结构

```bash
pip install -r requirements-dev.txt
python scripts/check.py
python -m unittest discover -s tests -v
```

<details>
<summary>展开查看仓库目录</summary>

```text
agent-skills/
├── skills/
│   ├── manifest.json                   # 技能注册表、分类、依赖与触发策略
│   ├── aep/                            # 因果解释与心智模型构建
│   ├── silly/                          # 现实代价与博弈拆解（依赖 aep）
│   ├── diagnosing-blind-environments/  # 观测通道优先的黑盒排错 + 复盘案例
│   ├── repo-judge/                     # 公理设计 DP×FR 全仓功能耦合矩阵分析
│   ├── notes-for-media/                # 音视频结构化笔记流水线 + transcribe.py
│   ├── simplify/                       # 代码任务收尾精简执行协议
│   └── using-simplify/                 # 收尾信号路由器（依赖 simplify）
├── scripts/
│   ├── install.py                      # 跨宿主原子安装与回滚脚本
│   └── check.py                        # 清单、依赖与全仓本地链接校验器
├── tests/test_install.py               # 12 项覆盖依赖解析、宿主适配与回滚的单测
├── docs/                               # 技能设计原则与理念文档
└── examples/                           # simplify 与认知类技能实测样例
```

</details>

## License

[MIT](LICENSE)
