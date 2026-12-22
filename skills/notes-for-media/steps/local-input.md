# Local Input（本地文件输入）

处理本地音视频文件，提取元数据，判断 content_type。

## 路径校验

确认文件存在且可读：
```bash
ls -lh "<file_path>"
```

如文件不存在或路径无效，终止并告知用户。

## 提取元数据

```bash
ffprobe -v quiet -print_format json -show_format -show_streams "<file_path>"
```

从 ffprobe 输出中提取：

| 字段 | 来源 |
|------|------|
| duration | `format.duration`（秒，转换为 MM:SS） |
| 有无视频流 | streams 中 type=video 是否存在 |
| 编码信息 | streams 中的 codec_name |
| 声道数 | streams 中 type=audio 的 channels |

## 判断 content_type

| 条件 | content_type |
|------|-------------|
| 无视频流（仅音频） | podcast |
| 有视频流 | 需进一步判断，默认 solo-lecture |

如果用户在输入时指定了 content_type（如"这是个访谈"），以用户指定为准。

## 提取文件名作为标题

文件名（不含扩展名）作为默认标题。用户可覆盖。

## 作者字段

本地文件通常无作者信息。如果用户提供了作者名，使用用户提供的；否则标记为"未知"并在笔记生成时提醒用户补充。

## 更新 state.json

```json
{
  "input_type": "local",
  "source": "<本地文件绝对路径>",
  "content_type": "根据上述规则判定",
  "title": "文件名或用户指定",
  "author": "用户提供或未知",
  "duration": "从 ffprobe 提取",
  "steps_completed": [..., "local-input"]
}
```
