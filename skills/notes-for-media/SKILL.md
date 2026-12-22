---
name: notes-for-media
description: "Generate structured notes from video/audio sources (URL or local file). Combines transcription, keyframe extraction, and LLM summarization. Supports YouTube, Bilibili, podcast platforms, and local media files."
---

# Video to Notes

> **执行约束**: 本技能采用渐进式披露架构。你必须严格按照以下路由表决策并加载对应步骤文件。禁止凭记忆跳过步骤，禁止在未加载对应 steps/ 文件的情况下生成笔记内容。

## 配置

本 skill 使用配置文件持久化用户偏好，首次运行时通过交互式向导完成配置。

**配置文件位置**：`~/.notes-for-media/config.json`（Windows: `%USERPROFILE%\.notes-for-media\config.json`）

**配置优先级**（从高到低）：
1. 用户在对话中临时指定（如"用 large-v3 模型"）
2. 环境变量（`NOTES_OUTPUT_DIR`、`NOTES_WHISPER_MODEL` 等）
3. 配置文件（`~/.notes-for-media/config.json`）
4. skill 内置默认值

**内置默认值**：

| 配置项 | 默认值 | 说明 |
|--------|--------|------|
| `output_dir` | `./notes/output` | 笔记输出目录 |
| `assets_dir` | `{output_dir}/assets` | 关键帧图片目录（markdown-external 格式） |
| `temp_dir` | 系统临时目录 | 临时工作目录 |
| `whisper_model` | `small` | Whisper 模型大小（tiny/base/small/medium/large-v3） |
| `whisper_language` | `zh` | 转录语言代码 |
| `default_format` | `markdown-external` | 默认输出格式 |

## 路由决策

### 第零步：首次配置检测

执行 `→ load steps/setup.md`，检查配置文件是否存在：

- **不存在**（首次运行）：进入交互式配置向导，引导用户完成必要配置（输出目录）和推荐配置（语言、模型），保存到 `~/.notes-for-media/config.json`
- **存在但缺少必需字段**：补全缺失字段
- **存在且完整**：跳过，直接进入下一步

### 第零点五步：依赖检测

执行 `→ load steps/preflight.md`，根据输入类型检测必需工具链（ffmpeg、faster-whisper、yt-dlp 等），缺失时自动安装或提示用户。任何必需工具安装失败且无降级方案时，终止流水线。

### 第一步：判断输入类型

输入是 URL 还是本地文件？

- **URL**: 执行 `→ load steps/download.md`，获取 content_type 和元数据后继续
- **本地文件**: 执行 `→ load steps/local-input.md`，获取文件信息后继续

### 第二步：根据 content_type 选择流水线

确定 content_type 后，按以下路径加载对应步骤：

**路径 A — podcast / interview（播客/访谈）**
```
→ load steps/transcribe.md
→ load steps/note-podcast.md
→ load steps/cleanup.md
```

**路径 B — solo-lecture / roundtable（讲座/多人讨论）**
```
→ load steps/transcribe.md
→ load steps/keyframes.md
→ load steps/note-lecture.md
→ load steps/cleanup.md
```

**路径 C — URL 有内嵌字幕的 solo-lecture**
```
→ 跳过 transcribe，直接使用字幕
→ load steps/keyframes.md
→ load steps/note-lecture.md
→ load steps/cleanup.md
```

### content_type 判定规则

| 类型 | 判定条件 |
|------|----------|
| podcast | 来源为小宇宙/Apple Podcasts/Spotify 等播客平台，或 ffprobe 确认无视频流 |
| interview | 描述/标题含「嘉宾」「对话」「采访」「interview」，两个说话人 |
| roundtable | 三个及以上说话人 |
| solo-lecture | 默认，单人讲解/演示 |

## 状态管理

每次执行本技能，必须维护 `{temp_dir}/state.json`。每完成一个步骤，更新该文件。

### state.json 结构

```json
{
  "input_type": "url | local",
  "source": "URL 或本地文件路径",
  "content_type": "podcast | interview | roundtable | solo-lecture",
  "title": "标题",
  "author": "作者",
  "duration": "MM:SS",
  "format": "markdown-embedded | markdown-external | html",
  "output_dir": "配置的输出目录",
  "steps_completed": ["preflight", "download", "transcribe", "keyframes", "generate"],
  "transcript_path": "{temp_dir}/transcript.srt",
  "output_path": "输出文件路径",
  "noun_corrections": [],
  "cookies_browser": "chrome | edge | firefox | safari | none",
  "preflight": {
    "ffmpeg": "ok | installed | missing | skipped",
    "ffprobe": "ok | installed | missing | skipped",
    "faster_whisper": "ok | installed | missing | skipped",
    "yt_dlp": "ok | installed | missing | skipped",
    "websearch": "ok | missing | skipped"
  }
}
```

### 写入规则

1. 第零步（setup）完成后，写入 config_path 和从配置读取的值
2. 第零点五步（preflight）完成后，写入 input_type、source 和 preflight 检测结果
3. 路由决策完成后，补充写入 content_type、title、author、duration、format、output_dir
4. 每个步骤完成后，将步骤名追加到 steps_completed
5. 转录完成后写入 transcript_path
6. 专有名词校验完成后写入 noun_corrections
7. 笔记生成完成后写入 output_path

## 输出格式

三种格式可选，默认 `markdown-external`：

| 格式 | 图片 | 产出 | 适用场景 |
|------|------|------|----------|
| markdown-embedded | base64 内嵌 .md | 单文件 | 分享、迁移、离线 |
| markdown-external | PNG 在 assets/ 子目录 | .md + assets/ | 日常笔记使用 |
| html | base64 内嵌 .html | 单文件 | 浏览器阅读、分享 |

## 输出位置

笔记写入 `{output_dir}/`。

| 格式 | 产出文件 |
|------|----------|
| markdown-embedded | `{output_dir}/<title>.md` |
| markdown-external | `{output_dir}/<title>.md` + `{assets_dir}/<slug>/kf_*.png` |
| html | `{output_dir}/<title>.html` |

podcast 和 interview 类型不创建 assets/ 子目录，产出为单个 .md 文件。

## 完成前自检

笔记文件写入前，必须读取 `{temp_dir}/state.json` 并逐项核对：

- [ ] state.json 存在且字段完整
- [ ] steps_completed 包含 preflight 且 preflight 字段无 missing（除非有 skipped 降级）
- [ ] steps_completed 包含当前路径的所有必要步骤
- [ ] transcript_path 指向的文件存在（URL 有字幕的情况除外）
- [ ] 专有名词已校验（podcast / interview 类型）
- [ ] frontmatter 包含：title, source, author, duration, tags, type, format
- [ ] podcast / interview 类型笔记包含 `<audio>` 标签
- [ ] markdown-external 类型的 assets/ 目录已创建且包含关键帧

任何一项未通过，不得写入最终笔记文件，先补完缺失步骤。

## 清理临时文件

笔记写入完成后，执行 `→ load steps/cleanup.md`，删除 `{temp_dir}` 工作目录。

清理前必须确认产出文件存在，否则跳过清理保留临时文件供排查。
