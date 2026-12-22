# Setup（首次配置向导）

首次使用时引导用户完成必要配置，持久化到配置文件，后续运行直接读取跳过。

## 触发条件

以下任一情况触发 setup 流程：
- `{config_path}` 文件不存在
- 配置文件存在但缺少必需字段（`output_dir`）
- 用户主动要求重新配置（如"重新设置 notes-for-media"）

## 配置文件位置

| 平台 | 路径 |
|------|------|
| Windows | `%USERPROFILE%\.notes-for-media\config.json` |
| macOS / Linux | `~/.notes-for-media/config.json` |

## 配置项分级

### 必需项（缺失则无法运行，必须引导用户设定）

| 配置项 | 说明 | 引导提示 |
|--------|------|----------|
| `output_dir` | 笔记输出目录 | "笔记文件保存到哪个目录？" |

### 推荐项（有合理默认值，但应让用户确认或修改）

| 配置项 | 说明 | 默认值 | 引导提示 |
|--------|------|--------|----------|
| `whisper_model` | 转录模型大小 | `small` | "转录精度和速度的权衡：tiny 最快但粗糙，small 均衡，medium/large-v3 更准但慢" |
| `whisper_language` | 转录语言 | `zh` | "主要转录什么语言的内容？" |

### 可选项（使用默认值即可，不主动询问）

| 配置项 | 说明 | 默认值 |
|--------|------|--------|
| `assets_dir` | 关键帧图片目录 | `{output_dir}/assets` |
| `temp_dir` | 临时工作目录 | 系统临时目录 |
| `default_format` | 默认输出格式 | `markdown-external` |

## 交互流程

### 第一步：欢迎与环境检测

```
首次使用 notes-for-media，需要完成简单配置。

正在检测环境...
✓ ffmpeg 已安装 (v8.1.1)
✓ faster-whisper 已安装
✓ yt-dlp 已安装 (仅 URL 输入需要)

检测到以下工具缺失：
✗ websearch（可选，用于专有名词校验。缺失不影响核心功能，将由 AI 直接判断）
```

如果必需工具缺失，在这里先引导安装（参见 preflight.md 的安装策略），安装完成后再继续配置。如果刚安装完仍检测不到，提示用户新开终端刷新 PATH。

### 第二步：必需项配置

```
━━ 笔记输出目录 ━━
笔记文件（.md / .html）保存到哪里？
  建议选择一个你常用的笔记目录。
  直接回车使用默认值，或输入自定义路径：

  [1] ./notes/output（默认，在当前目录下创建）
  [2] 自定义路径
  请选择 [1/2]:
```

用户选择后，验证路径是否可写（不存在则询问是否创建），写入配置。

### 第三步：推荐项配置

```
━━ 转录设置 ━━
主要转录语言：
  [1] 中文 (zh)（默认）
  [2] 英文 (en)
  [3] 日文 (ja)
  [4] 其他（手动输入语言代码）
  请选择 [1/2/3/4]:

转录模型：
  [1] tiny   — 最快速，适合草稿预览，准确率较低
  [2] small  — 均衡（默认），中文推荐
  [3] medium — 更高准确率，速度较慢
  [4] large-v3 — 最高准确率，CPU 下非常慢，建议有 GPU 时使用
  请选择 [1/2/3/4]:
```

### 第四步：确认与保存

```
━━ 配置确认 ━━

  笔记输出目录：D:\MyNotes\clips
  转录语言：中文 (zh)
  转录模型：small
  输出格式：markdown-external（可在使用时切换）

  配置将保存到：~/.notes-for-media/config.json

  确认？[Y/n]:
```

确认后写入配置文件。如果用户选择 n，回到第二步重新配置。

### 第五步：完成提示

```
配置完成！以后运行将自动读取此配置。

你可以随时通过以下方式修改：
  - 重新运行 setup："重新配置 notes-for-media"
  - 手动编辑：~/.notes-for-media/config.json
  - 临时覆盖：运行时指定参数（如"用 large-v3 模型转录"）

现在可以开始使用了，试试：
  "帮我把这个视频生成笔记：https://..."
  "帮我转录这个音频：./meeting.m4a"
```

## 配置文件格式

```json
{
  "version": 1,
  "output_dir": "D:/MyNotes/clips",
  "assets_dir": "D:/MyNotes/clips/assets",
  "temp_dir": "/tmp/video_notes",
  "whisper_model": "small",
  "whisper_language": "zh",
  "default_format": "markdown-external",
  "created_at": "2026-05-13T12:00:00Z",
  "updated_at": "2026-05-13T12:00:00Z"
}
```

## 运行时配置优先级

从高到低：

1. **用户在对话中临时指定**（如"用 large-v3 模型"、"输出到 ./test/"）
2. **环境变量**（`NOTES_OUTPUT_DIR`、`NOTES_WHISPER_MODEL` 等）
3. **配置文件**（`~/.notes-for-media/config.json`）
4. **skill 内置默认值**

## 更新 state.json

```json
{
  "steps_completed": ["setup"],
  "config_path": "~/.notes-for-media/config.json",
  "config": {
    "output_dir": "从配置读取",
    "whisper_model": "从配置读取",
    "whisper_language": "从配置读取"
  }
}
```
