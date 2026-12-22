# Note: Solo-Lecture / Roundtable（讲座/视频笔记生成）

适用于 solo-lecture 和 roundtable 类型。以主题分段，每段配时间戳和关键帧。

## 模板：markdown-embedded / markdown-external

```markdown
---
title: "<视频标题>"
source: <URL 或本地路径>
author: <作者名>
duration: <MM:SS>
created: <YYYY-MM-DD>
tags: [视频笔记, <主题标签>]
type: clip
format: <embedded|external>
---

## 视频链接
[平台 - 标题](URL)

## 思维导图
（文本树结构展示视频结构）

## 简介
（2-3 句概述作者身份和视频内容）

## 概览
（一段话总结视频的结构和脉络）

## 正文

### 章节标题
> **⏱ HH:MM:SS - HH:MM:SS**

<!-- markdown-embedded: ![](data:image/png;base64,...) -->
<!-- markdown-external: ![](assets/<note-slug>/kf_01.png) -->

（内容段落，修正转录错误，重组为可读性更好的文字）

### 下一章节标题
> **⏱ HH:MM:SS - HH:MM:SS**

（同样模式...）

## 作者强调的重点与表达
（关键引语、重复出现的主题、值得注意的表达、情绪化时刻）

## 核心观点一览
| # | 观点 | 论据 |
|---|------|------|
| 1 | ... | ... |
```

## 模板：html

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title><视频标题></title>
  <style>
    body { max-width: 800px; margin: 2em auto; font-family: -apple-system, sans-serif; line-height: 1.8; padding: 0 1em; color: #333; }
    h1 { border-bottom: 2px solid #e0e0e0; padding-bottom: 0.3em; }
    h2 { color: #555; margin-top: 2em; }
    h3 { color: #666; }
    blockquote { border-left: 3px solid #ccc; margin: 1em 0; padding: 0.5em 1em; background: #f9f9f9; }
    img { max-width: 100%; height: auto; border-radius: 4px; margin: 1em 0; }
    table { border-collapse: collapse; width: 100%; }
    th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
    th { background: #f5f5f5; }
    .meta { color: #888; font-size: 0.9em; }
    .mindmap { background: #f8f8f8; padding: 1em; border-radius: 4px; font-family: monospace; white-space: pre; overflow-x: auto; }
  </style>
</head>
<body>
  <h1><视频标题></h1>
  <p class="meta">作者: <Author> | 时长: <MM:SS> | 来源: <a href="<URL>">原始链接</a></p>

  <h2>思维导图</h2>
  <div class="mindmap">
（文本树结构）
  </div>

  <h2>简介</h2>
  <p>（2-3 句概述）</p>

  <h2>正文</h2>

  <h3>章节标题</h3>
  <blockquote><strong>⏱ HH:MM:SS - HH:MM:SS</strong></blockquote>
  <img src="data:image/png;base64,<base64>" alt="keyframe">
  <p>（内容段落）</p>

  <h2>核心观点一览</h2>
  <table>
    <tr><th>#</th><th>观点</th><th>论据</th></tr>
    <tr><td>1</td><td>...</td><td>...</td></tr>
  </table>
</body>
</html>
```

## 生成规则

### 1. 修正转录错误

Whisper 会产生可预测的错误（同音词、专有名词）。结合视频描述和上下文交叉校正。校正依据来自 state.json 中的 noun_corrections。

### 2. 重组而非照搬转录

按逻辑章节组织，不按 SRT 片段堆砌。合并碎片化的句子。

### 3. 时间戳标记章节起点

每个章节标题的时间戳取该章节首个相关 SRT 片段的时间。

### 4. 每个章节配一帧关键帧

markdown-external 用相对路径，markdown-embedded / html 用 base64 数据 URI。

### 5. 清理口语

去掉填充词、错误开头、重复——但保留说话人的个性表达和关键语句。

### 6. 作者字段

使用 `yt-dlp --print "%(uploader)s"` 获取。author 字段不得为"未知"。

### 7. 思维导图

文本树结构（非 mermaid），放在简介之后。

### 8. format 字段

markdown 输出的 frontmatter 中必须包含 `format: embedded` 或 `format: external`。

## 更新 state.json

```json
{
  "steps_completed": [..., "generate"],
  "output_path": "{output_dir}/<title>.md"
}
```
