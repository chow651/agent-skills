# Cleanup（清理临时文件）

笔记生成完成并验证产出文件存在后，清理 `{temp_dir}` 工作目录。

## 前置条件

- state.json 中 `output_path` 已写入
- 产出文件（.md 及 assets/）已确认存在

## 清理范围

删除整个 `{temp_dir}` 目录，包括：

| 文件 | 来源 |
|------|------|
| video.* / audio.* | yt-dlp 下载的音视频 |
| audio.wav | ffmpeg 转码的中间文件 |
| transcript.srt | faster-whisper 转录结果 |
| subs.* | yt-dlp 提取的字幕文件 |
| frames/ | 提取的关键帧 PNG（已复制到 assets/） |
| state.json | 流程状态文件 |

## 执行

```bash
rm -rf {temp_dir}
```

## 安全检查

清理前必须确认：

- [ ] `state.json` 中 `output_path` 指向的文件存在
- [ ] markdown-external 格式的 `assets/` 目录已包含关键帧（如适用）
- [ ] `steps_completed` 包含 `generate`

任何一项未通过，跳过清理，保留临时文件供排查。
