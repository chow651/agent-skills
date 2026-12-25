# ui-replica

从 URL、截图或录屏复刻一个网页 UI，并且把结果提取成可复用 kit。所有结论都来自测量：布局用归一化表，颜色用同坐标复采样，动效用逐帧 track 加 `verify` 判定。

这个仓库原本是 `easy-loop` 里的 `skill/references/frontend.md` 加一个独立的 `motion-replica` 动效工具。两者对彼此零代码依赖，合并成一个能自立的 skill：复刻流程和测量工具归一处，宿主只需要引用。

## 用法

把仓库放到 agent 的 skill 根目录（或直接在当前目录工作）：

```sh
node scripts/motion.mjs probe --url http://127.0.0.1:4173/ --out .motion/probe
node scripts/motion.mjs capture --url http://127.0.0.1:4173/ --selector "a.brand" --trigger hover \
  --track "a.brand,.brand-flower,.brand-out,.brand-in" --duration 1600 --pre-roll 200 --fps 60 \
  --viewport 1440x900 --out .motion/brand-ref
node scripts/motion.mjs verify --ref .motion/brand-ref --clone .motion/brand-clone --out .motion/brand-verify
```

流程、门禁和误判表在 [`SKILL.md`](SKILL.md) 与 [`references/workflow.md`](references/workflow.md)。动效采集细节在 [`references/capture.md`](references/capture.md)，录像测量在 [`references/video.md`](references/video.md)。

## 安装依赖

需要 Node 20+、Chrome 或 Edge，以及 Playwright Core。

```sh
cd scripts && npm install
```

默认用系统安装的 Chrome。`CHROME_PATH` 可覆盖；Linux 容器里加 `MOTION_REPLICA_NO_SANDBOX=1`（变量名是历史遗留，行为不变）：

```sh
CHROME_PATH=/usr/bin/chromium MOTION_REPLICA_NO_SANDBOX=1 npm test
```

## 目录

```text
SKILL.md                 入口与门禁
references/
  workflow.md            复刻主流程、扫描七类、误判表、检查表、kit
  capture.md             触发、虚拟时钟、track、视口矩阵、导航、shadow root
  spec.md                从采集到 spec
  verify.md              判定与 canary
  video.md               测录屏及其抽帧上限
  box.md                 在 Instabox 上跑
  sources.md             工具思想来源
scripts/
  motion.mjs             统一入口（probe/video/discover/capture/verify）
  probe.mjs              未采页面的可行性报告
  video.mjs              录屏测量，不依赖 ffmpeg
  discover.mjs           安全交互候选发现
  capture.mjs            逐帧采集
  verify.mjs             对比与判定
  compare.mjs            序列与像素比较
  lib.mjs                矩阵、服务器、工具函数
  color-pick.mjs         截图像素采样
  box-sync.mjs           同步到 Instabox 并跑测试
  inpage/                注入页面的探针：clock、tracker、inspect、layers
templates/               视觉稿、证据表、动效契约、kit manifest/index
tests/                   29 个用例 + fixture 页面
```

## 测试

```sh
cd scripts && npm test          # 全部
cd scripts && npm run test:unit # 不需要浏览器
```

用例覆盖：verify canary（精确通过、+200ms 失败）、滚动轴、录屏测量、视口/DPR 矩阵、move/drag/leave 触发、layers 层扫描、split-text 漂移、inert 属性、probe、shadow root、导航记录。最近一次在 Instabox 上 29/29 通过。

## 已知限制

- 虚拟滚动站点：`window.scrollTo`、滚动轴、滚动触发都无效，只能时间轴采集。`probe` 会 flag。
- `inspect` 只覆盖 200 个节点窗口，大页面要按区块分别采集。
- 关闭的 shadow root、跨域 iframe、闭源 canvas 只有像素证据。
- 不做资产版权清理。

## 来源

动效工具部分吸收了 reanimate、Motion Inspector、motion2code、Craft Anything 的思路，没有 vendor 它们的运行时；详情见 [`references/sources.md`](references/sources.md) 与 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)。

仓库内容来自 `easy-loop`（`0beb7c3` 之前）：`skill/references/frontend.md`、`motion-replica/`、`skill/scripts/color-pick.mjs`、`skill/templates/{visual-spec,visual-evidence,motion-sequence,style-profile,kit-manifest,kit-index}.md`。没有保留 git 历史，迁移清单在 easy-loop 的提交信息里。
