# Preflight（依赖检测与自动安装）

在路由决策之前执行，根据输入类型和计划路径检测所需工具链，缺失时自动安装或提示用户。

## 检测矩阵

| 工具 | URL 输入 | 本地输入 | podcast/interview | solo-lecture/roundtable |
|------|----------|----------|-------------------|------------------------|
| ffmpeg | 必需 | 必需 | 必需（转码） | 必需（转码+关键帧） |
| ffprobe | 可选 | 必需 | — | — |
| faster-whisper | 必需 | 必需 | 必需 | 必需 |
| yt-dlp | 必需 | — | — | — |
| websearch | 可选 | 可选 | 可选（名词校验） | 可选（名词校验） |

注：URL 有内嵌字幕且 content_type 为 solo-lecture/roundtable 时，faster-whisper 降级为可选。

## 检测逻辑

### 第零轮：运行环境

```bash
python3 --version 2>/dev/null || python --version 2>/dev/null || echo "MISSING"
```

Python 不可用时终止流水线，提示用户安装 Python >= 3.8。

### 第一轮：输入类型相关

根据用户提供的输入（URL 或本地文件），检测对应列的必需工具：

```bash
# 检测 ffmpeg
ffmpeg -version >/dev/null 2>&1 && echo "OK" || echo "MISSING"

# 检测 ffprobe
ffprobe -version >/dev/null 2>&1 && echo "OK" || echo "MISSING"

# 检测 yt-dlp
yt-dlp --version >/dev/null 2>&1 && echo "OK" || echo "MISSING"

# 检测 faster-whisper
python -c "import faster_whisper" 2>/dev/null && echo "OK" || echo "MISSING"
```

### 第二轮：websearch 能力检测

检查当前 agent 环境是否具备联网搜索能力（如 Claude Code 的 WebSearch、WebFetch，或其他 agent 平台的内置搜索工具）。websearch 为可选能力，缺失不阻断流水线。

### 第三轮：content_type 相关（可选，确定 content_type 后补充）

content_type 确定后，验证对应路径的额外需求。URL 输入且 has_subtitles=true 时，将 faster-whisper 从必需降级为可选。

## 安装策略

检测到缺失后，按以下优先级处理：

### ffmpeg

**Windows**：
```bash
# 优先 winget
winget install --id FFmpeg.FFmpeg -e --accept-source-agreements --accept-package-agreements

# winget 失败则尝试 scoop
scoop install ffmpeg

# scoop 失败则尝试 choco
choco install ffmpeg -y

# 均失败则下载预编译包
# 从 gyan.dev 下载 release-essentials zip，解压到用户目录，添加 bin/ 到 PATH
```

**macOS**：
```bash
brew install ffmpeg
```

**Linux**：
```bash
# Debian/Ubuntu
sudo apt-get install -y ffmpeg

# Arch
sudo pacman -S ffmpeg

# Fedora
sudo dnf install ffmpeg
```

### faster-whisper

```bash
pip install faster-whisper
# 如需 CUDA 加速
pip install faster-whisper[gpu]
```

### yt-dlp

```bash
pip install yt-dlp
# 或
winget install --id yt-dlp.yt-dlp -e   # Windows
brew install yt-dlp                      # macOS
```

### websearch

websearch 通常为 agent 平台内置能力，无需额外安装。如果当前环境不支持，专有名词校验步骤将降级为 LLM 基于上下文直接判断。

## 安装后验证

每个工具安装完成后，重新执行对应的检测命令确认可用。安装失败时向用户报告：

- 哪个工具缺失
- 已尝试的安装方式及失败原因
- 用户手动安装的指引

## 跳过规则

- websearch 缺失：不阻断流水线，专有名词校验步骤降级为 LLM 直接判断
- ffprobe 缺失（本地输入）：尝试用 `ffmpeg -i` 获取基础元数据作为降级方案
- faster-whisper 缺失且 URL 有字幕：跳过转录，直接使用字幕

## 更新 state.json

```json
{
  "steps_completed": ["preflight"],
  "preflight": {
    "ffmpeg": "ok | installed | missing",
    "ffprobe": "ok | installed | missing | skipped",
    "faster_whisper": "ok | installed | missing | skipped",
    "yt_dlp": "ok | installed | missing | skipped",
    "websearch": "ok | missing | skipped"
  }
}
```
