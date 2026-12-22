# Transcribe（音频转录）

提取音频并使用 faster-whisper 转录为 SRT 格式，然后校验专有名词。

## 前置条件

state.json 中 input_type 和 source 已确定。如有 `has_subtitles: true`，跳过本步骤直接进入笔记生成。

## 提取音频

```bash
# 输入为视频文件时
ffmpeg -i <source_path> -vn -acodec pcm_s16le -ar 16000 -ac 1 \
  {temp_dir}/audio.wav

# 输入为音频文件时（本地音频或 yt-dlp 下载的纯音频）
# 直接转码为 WAV
ffmpeg -i <source_path> -acodec pcm_s16le -ar 16000 -ac 1 \
  {temp_dir}/audio.wav
```

## 转录

```bash
python {skill_dir}/scripts/transcribe.py \
  {temp_dir}/audio.wav --model {whisper_model} --language {whisper_language} -o {temp_dir}/transcript.srt
```

### 模型选择

| 模型 | 适用场景 |
|------|----------|
| small | 中文默认，准确率与速度平衡 |
| medium | 更高准确率，速度较慢 |
| large-v3 | 最高准确率，CPU 环境下显著较慢 |
| tiny | 快速草稿，最终版需重跑 small |

## 专有名词校验

转录完成后，扫描 SRT 中的疑似专有名词并校验。

### 校验范围

根据说话人普通话水平决定校验力度：

| 说话人普通话水平 | 校验范围 | 触发条件 |
|-----------------|---------|---------|
| 标准 | 仅明显错误 | 默认 |
| 非标准 | 所有疑似专有名词 | 说话人有明显口音 |
| 用户标记 | 逐一名词校验，最严格 | 用户明确提醒有口音 |

### 校验流程

1. 扫描 SRT，识别疑似专有名词：连续非语气词音节、已知领域关键词（公司名、人名、书名、地名）、上下文中看起来像转录错误的词
2. 对每个疑似名词使用 agent 内置的 websearch 能力校验正确形式。例："李延宏" → 搜索 → 确认"李彦宏"（百度创始人）。如果 websearch 不可用，由 LLM 基于上下文和知识库直接判断
3. 构建替换映射表，批量应用到 SRT
4. 记录所有校正项，写入 state.json 的 noun_corrections 字段

### 常见中文错误模式

- 同音替代：延→彦、立→丽、盲→芒、希→熙
- 近音混淆：搜引擎→搜索引擎、人类简矢→人类简史
- 专有名词误拼：爱丽信→爱立信、华裔兄弟→华谊兄弟、神舟租车→神州租车
- 生僻词坍缩：预知菜→预制菜、葛兰台→葛朗台

## 更新 state.json

```json
{
  "steps_completed": [..., "transcribe"],
  "transcript_path": "{temp_dir}/transcript.srt",
  "noun_corrections": [
    {"original": "李延宏", "corrected": "李彦宏", "reason": "百度创始人"},
    ...
  ]
}
```
