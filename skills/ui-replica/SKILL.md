---
name: ui-replica
description: Replicate a web UI from a live URL, a screenshot or a recording with measured evidence instead of eyeballing, and extract the result into a reusable kit. Use when the task is "clone this page / section / component", when a clone must be compared against its reference, when hover, menu, transition, stagger or scroll motion has to be caught frame by frame, or when tokens and components should be extracted from an existing site. Ships its own Playwright/CDP tooling, so no host workflow is required.
---

# UI Replica

复刻不是"看起来像"，是可测量的对齐；动效不是"描述一遍"，是逐帧证据。这个 skill 自带测量工具，不依赖宿主工作流就能用。

## Use when / Skip when

- 用：截图/设计稿/URL 复刻、网站拆解分析、风格推荐、kit 提取、kit 应用。
- 跳过：没有 UI 产物的任务。

## 五步

```text
probe → 扫描/测量 → spec → 实现 → 逐帧复测 → 证据
```

1. **probe**：还没采过的页面先跑一次可行性报告。它告诉你哪里能测、哪里只能看像素，别先承诺保真度。
2. **扫描/测量**：整体 → 分区 → 状态，落成 `templates/visual-spec.md`；归一化、布局、字体、颜色、层逐项写数字。
3. **spec**：静态稿进 `visual-spec.md`，动效进 `templates/motion-spec.md`（一行一个元素一个属性）。
4. **实现**：先结构，再字号/行距/行宽，最后颜色/阴影/圆角。
5. **复测**：同一命令、同一视口、同一触发重新采一遍，`verify` 出结论；产出 side-by-side 和 50% overlay。

没有测量表，不进入下一步。每步先写数字，再改代码。

## 命令

在仓库根目录执行。`scripts/` 里是一个 Node + Playwright/CDP 工具链。

```sh
# 未知页面先探底：节点数、paint 层、canvas/video/iframe/shadow、静态动画、split-text 漂移、字体失败
node scripts/motion.mjs probe --url http://127.0.0.1:4173/ --out .motion/probe --viewport 1440x900

# 参考是录屏而不是活页面时，测片段而不是猜时长
node scripts/motion.mjs video --file clip.mp4 --regions 'hero:0,0,720,400' --fps 60 --out .motion/clip

# 不知道触发点就自动找可交互候选（只探可见、非破坏性控件）
node scripts/motion.mjs discover --url http://127.0.0.1:4173/ --out .motion/discover --max 24

# 参考与复刻用同一条命令，只换 --url 和 --out
node scripts/motion.mjs capture --url http://127.0.0.1:4173/ --selector "a.brand" --trigger hover \
  --track "a.brand,.brand-flower,.brand-out,.brand-in" --duration 1600 --pre-roll 200 --fps 60 \
  --viewport 1440x900 --out .motion/brand-ref
node scripts/motion.mjs verify --ref .motion/brand-ref --clone .motion/brand-clone --out .motion/brand-verify

# 验证器本身要先被验证
node scripts/motion.mjs verify --self-test && (cd scripts && npm test)

# 截图像素采样
node scripts/color-pick.mjs --image shot.png --x 320 --y 180 --dpr 2
node scripts/color-pick.mjs --image shot.png --region 0,0,400,200 --top 5
```

`verify` 返回 1 就是有失败项。不要为了过门禁调阈值：改复刻，或者把残差写进证据。

## 目录

| 路径 | 内容 |
| --- | --- |
| `references/workflow.md` | 复刻主流程：入口、可行性分级、归一化/布局/字体/颜色、视觉扫描七类、误判表、检查表、kit、证据门禁 |
| `references/capture.md` | 触发方式、虚拟时钟、选择器、track、视口矩阵、导航、shadow root、虚拟滚动限制 |
| `references/spec.md` | 把 `capture` 输出写成 spec |
| `references/verify.md` | 通过与失败的判定、canary 语义 |
| `references/video.md` | 测录屏而不是活页面，以及抽帧率上限 |
| `references/box.md` | 在 Instabox 上同步、安装、跑测试、长任务 |
| `references/sources.md` | 每个工具思想来自哪个项目，拒收了什么 |
| `templates/visual-spec.md` | 静态稿：整体 → 分区 → 状态 |
| `templates/visual-evidence.md` | 证据表：归一化、布局、字体、颜色、动效、缺口 |
| `templates/motion-spec.md` | 动效契约：一行一个元素一个属性 |
| `templates/motion-sequence.md` | 事件序列图（JSON + Mermaid） |
| `templates/kit-manifest.md` `templates/kit-index.md` | kit 的 manifest 与目录 |
| `templates/style-profile.md` | 风格画像与组件库短名单 |
| `scripts/` | probe、video、discover、capture、verify、compare、lib、box-sync、color-pick、inpage/* |
| `tests/` | 29 个用例：canary、浏览器 e2e、交互触发、视口矩阵、layers、split-text、inert、probe、video |

## 数据

| 文件 | 内容 |
| --- | --- |
| `probe.json` | 可行性：节点数 vs inspect 窗口、fixed/sticky、paint 层、canvas/video/iframe/shadow、静态动画、split-text 漂移、字体失败、flags |
| `capture.json` | URL、选择器、触发、视口、dpr、fps、时长、时钟、`textSplit` 漂移、导航 |
| `inspect.json` | 字体、库、keyframes、动画 dump、目标子树样式、split-text 宽度、每 track 能否画出 |
| `layers.json` | 目标附近的 fixed/sticky 与带 `backdrop-filter`/`mask`/`filter` 的层，含 rect、z-index、pointer-events、paint、重叠；三个点位的命中栈 |
| `track.json` | 每帧一条：`t`、`scrollY`、每选择器 rect 与变化中的样式 |
| `motion-spec.json` | 收窄后的动画、每属性时间窗、阶段、证据指针 |
| `frames/` `frames.json` | 逐帧 PNG 与元数据 |
| `video-track.json` | 每区域每时间戳的 centroid/coverage/inkBox/meanColor、运动窗、真实抽帧节奏 |

`motion-spec.json` 是契约。没有起点、终点、方向、属性的行不算行。

## 门禁

保真度先声明（F0 结构 / F1 视觉 / F2 行为 / F3 源码级），再谈通过。

- 没有测量表和 overlay，不声明 F1 通过；表里的"复刻实际"必须来自复刻截图或 DOM，不能填 CSS 里写的值。
- 没有 `visual-spec.md` 的区域结论，不进入实现；只看首屏主视觉就写页面，边角细节会全漏。
- 每个可交互元素要有 default / hover / focus 记录；logo 和 CTA 要有 hover 帧。只有 hover 结束态、没有中间时间采样，不说 hover 序列已复刻。
- 没有 `motion-spec.json`，不声明行为；没有 `track.json` + `frames/` + `verify` 通过，不说动效已复刻。
- 没有 `verify --self-test` 通过，不说验证器可信。
- pass 里带 `setupWarnings` 不算 pass；带 `turnFail`/`directionFail` 也不算，即使端点对。
- inert 行不算已验证行：`display: inline` 上的 `transform` 会被插值、会被读回，但屏幕上什么都没动。删掉，或用 `--allow-inert` 显式接受并写进证据。
- split-text 漂移不是设置细节：拆字撑宽了行，这次采集的每个宽度基准都错了。先修再比，除非两侧撑宽相同（那只是 note）。
- 没有 `layers.json`，不说"参考这里没有模糊/mask/蒙层"。效果可能挂在目标从不暴露的子树层上，`pointer-events: none` 的层也不会出现在命中栈里。
- 声称"参考没有某效果"或据此删代码之前：同状态截图 + 覆盖父链和子树的层扫描；默认样式值不是缺席证明。
- 硬导航会重置时钟，只有 SPA 情况可测；`navigation.survivedContext` 为 false 的采集不能和活页面对比。
- 关闭的 shadow root、跨域 iframe 内部、没有场景图的 canvas 只有像素。直说，不暗示有属性级证据。

## 人类仍需介入

登录、MFA、反爬、同意墙；关闭的 shadow DOM 和跨域 iframe；canvas/WebGL/Rive 无源资产；真实输入才能触发的物理、惯性、弹簧；参考本身是否是有意设计；资产/字体/品牌的授权。

## 已验证

- 静态复刻：Factory 首页，44px 标题 rectWidth 765.63 对参考 765.63（Δ0.35），15 处标题字号/行高/tracking 全对齐。
- 动效：`a.brand` hover 15 个动画、330ms 字形 + 1280ms 花，精确重采 `verify` PASS，人为 +100ms 位移 FAIL。
- 测量器的误判：inline-block 拆字漂移 2.05px（DejaVu）到 25.27px（Geist），inline 侧 0.30px，真实页面 0.08px。
- 迁移性：tailwindcss / linear / stripe / rive 四个站点 `probe` 各有不同卡点（open shadow root、528 个静态动画、split-text 漂移、31 canvas + 字体失败）。
- 复杂站点：lusion.co（three.js，900px 视口高度）探出虚拟滚动，`window.scrollTo`、`--axis scroll`、`--trigger scroll` 全部无效。

数字要复现，不要引用这段话当结论。

## 与宿主的边界

这个 skill 自己够用，不要求宿主。宿主可以只引用它，把两件事交给宿主自己：

- 工单、门禁、证据归档的形状（宿主工作流决定；本 skill 只要求"有证据"和"证据可复查"）。
- kit 落盘位置。默认 `ui-kits/`，easy-loop 项目里用 `.easy-loop/kits/`，结构相同；位置由调用方给。

宿主侧只需要一条指针：什么时候读这个 skill、读完把结论写回哪。不要把门禁复制到宿主文档里——复制就会漂移。

## 已知限制

- 虚拟滚动站点（`scrollHeight` 等于视口、靠 wheel + transform 移动）：滚动轴和滚动触发都无效，只能时间轴采集 + `--pre-js` 合成 wheel。`probe` 会 flag，但 wheel 驱动滚动轴尚未实现。
- inspect 只覆盖 200 个节点窗口：5000 节点的站点要按区块分别采集。
- 闭源 canvas 与三方的资产级还原不在能力内。
