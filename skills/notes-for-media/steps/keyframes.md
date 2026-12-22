# Keyframes（关键帧提取与处理）

从视频中提取关键帧图片，用于嵌入笔记。

## 前置条件

content_type 为 solo-lecture 或 roundtable。podcast / interview 类型跳过本步骤。

## 提取策略

### 策略 A：内容对齐（推荐，适用于讲座/讲解类）

读取 SRT 转录文件，识别主要内容分界点，在每个段组的中间位置提取一帧。产出的帧与讨论内容对应。

```bash
ffmpeg -i <source_path> \
  -ss 00:01:03 -vframes 1 -q:v 2 {temp_dir}/frames/kf_01.png \
  -ss 00:03:45 -vframes 1 -q:v 2 {temp_dir}/frames/kf_02.png
```

### 策略 B：固定间隔（视觉密集内容的兜底方案）

```bash
ffmpeg -i <source_path> -vf "fps=1/30" -q:v 2 \
  {temp_dir}/frames/frame_%03d.png
```

### 帧数参考

| 时长 | 建议帧数 |
|------|----------|
| 5 分钟以内 | 5-8 帧 |
| 5-15 分钟 | 10-15 帧 |
| 15-60 分钟 | 15-25 帧 |

## 按格式处理关键帧

### markdown-embedded / html

转换为 base64 数据 URI：

```bash
# Linux/macOS
base64 -w 0 {temp_dir}/frames/kf_01.png

# Windows PowerShell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("{temp_dir}\frames\kf_01.png"))
```

笔记中使用：`![](data:image/png;base64,<base64>)`

### markdown-external

复制到 assets 目录：

```bash
mkdir -p "{assets_dir}/<note-slug>"
cp {temp_dir}/frames/kf_*.png "{assets_dir}/<note-slug>/"
```

笔记中使用相对路径：`![](assets/<note-slug>/kf_01.png)`

note-slug 取视频标题，清理文件系统不允许的特殊字符。

## 更新 state.json

```json
{
  "steps_completed": [..., "keyframes"],
  "keyframe_count": 15,
  "keyframe_paths": ["{temp_dir}/frames/kf_01.png", ...]
}
```
