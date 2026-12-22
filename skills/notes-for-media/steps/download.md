# Download（URL 输入）

从网络链接下载视频/音频，提取元数据。

## 支持的平台

基于 yt-dlp，支持 1000+ 平台的 URL。常用平台包括：

- **视频**：YouTube、Bilibili、Vimeo、TikTok、Twitter/X、Twitch、抖音、西瓜视频
- **播客**：小宇宙 FM、Apple Podcasts、Spotify、SoundCloud
- **其他**：Archive.org、Reddit、Facebook、Instagram

实际上任何 yt-dlp 支持的链接都可直接使用。如果链接无法识别，yt-dlp 会给出明确错误提示。

### 需要额外处理的平台

部分平台有反爬机制，yt-dlp 无法直接使用。这些平台的适配方案记录在 `docs/platforms/` 目录下，agent 遇到对应平台时应加载对应文档：

| 平台 | 问题 | 解决方案 | 详见 |
|------|------|----------|------|
| 抖音 | API 签名 + cookies 加密 | Playwright 拦截 API | `docs/platforms/douyin.md` |

遇到上述平台时，如果对应的工具未安装，应提示用户阅读对应文档并自行安装依赖，skill 不自动安装这些重量级依赖。

## 创建工作区

```bash
mkdir -p {temp_dir}/frames
```

## 获取元数据

```bash
yt-dlp --print "%(title)s\n%(uploader)s\n%(duration)s seconds\n%(description).500s" "<URL>"
```

输出用于填充 state.json 的 title、author、duration 字段。

**如果此步报错**，进入「错误处理与 cookies 重试」流程。

## 尝试提取内嵌字幕

```bash
yt-dlp --write-subs --sub-lang zh-CN,en --skip-download -o "{temp_dir}/subs" "<URL>"
```

如果字幕文件存在（非空），标记 `has_subtitles: true`，后续跳过转录步骤直接使用字幕。

## 下载音视频

```bash
# 480p 视频 + 音频（讲座/多人讨论类）
yt-dlp -f "bestvideo[height<=480]+bestaudio/best[height<=480]" \
  -o "{temp_dir}/video.%(ext)s" "<URL>"

# 仅音频（播客/访谈类，content_type 已确定时）
yt-dlp -f "bestaudio/best" \
  -o "{temp_dir}/audio.%(ext)s" "<URL>"
```

如果 content_type 在下载前尚不确定，先下载视频+音频，后续根据 ffprobe 结果判断。

**如果下载报错**，进入「错误处理与 cookies 重试」流程。

## 错误处理与 cookies 重试

yt-dlp 下载失败时，**不要直接报错给用户**，按以下流程自动处理：

### 第一步：判断是否认证问题

检查 yt-dlp 输出的错误信息，匹配以下关键词则判定为认证/权限问题：

| 错误关键词 | 含义 |
|-----------|------|
| `login`、`sign in`、`登录` | 需要登录 |
| `cookies`、`cookie` | cookies 缺失或过期 |
| `HTTP Error 403`、`Forbidden` | 权限拒绝 |
| `HTTP Error 401`、`Unauthorized` | 未认证 |
| `members only`、`大会员`、`付费` | 会员/付费内容 |
| `geo`、`region`、`地区` | 地区限制（cookies 无法解决，提示用户使用代理） |

非认证类错误（网络超时、链接无效、格式不存在等）直接报告给用户，不走 cookies 重试。

### 第二步：自动带 cookies 重试

认证问题确认后，**自动依次尝试从浏览器提取 cookies 重试**，不要询问用户：

```bash
# 优先级：Chrome > Edge > Firefox > Safari
# 因为 Chrome 市占率最高，用户最可能已登录

# 尝试 1：Chrome
yt-dlp --cookies-from-browser chrome [原有参数] "<URL>"

# 尝试 2：Edge（Windows 用户常见）
yt-dlp --cookies-from-browser edge [原有参数] "<URL>"

# 尝试 3：Firefox
yt-dlp --cookies-from-browser firefox [原有参数] "<URL>"

# 尝试 4：Safari（macOS）
yt-dlp --cookies-from-browser safari [原有参数] "<URL>"
```

每个浏览器尝试后检查退出码：
- **成功（exit 0）**：记录使用了哪个浏览器的 cookies，写入 state.json，继续后续步骤
- **失败**：尝试下一个浏览器

### 第三步：全部浏览器均失败

如果四个浏览器都失败，向用户报告：

```
下载失败：需要登录才能访问此内容。

已尝试从以下浏览器提取 cookies，均未成功：
Chrome、Edge、Firefox、Safari

可能原因：
1. 你未在任何浏览器中登录该平台
2. 浏览器 cookies 已过期，请先在浏览器中重新登录
3. 该平台需要特殊认证（如手机验证码）

请在浏览器中登录该平台后重试，或手动导出 cookies 文件：
  yt-dlp --cookies cookies.txt "<URL>"
```

### 地区限制处理

如果错误为地区限制（geo-blocking），不走 cookies 重试，直接提示：

```
该内容在当前地区不可用，请使用代理后重试。
```

## 更新 state.json

```json
{
  "input_type": "url",
  "source": "<URL>",
  "title": "从 yt-dlp 获取",
  "author": "从 yt-dlp 获取",
  "duration": "从 yt-dlp 获取",
  "steps_completed": [..., "download"],
  "cookies_browser": "chrome | edge | firefox | safari | none"
}
```

如有字幕，额外写入 `"has_subtitles": true` 和字幕文件路径。
