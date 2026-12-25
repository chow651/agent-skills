# Frontend

状态：draft。

## Purpose

从图片或网站得到可验证的高保真页面，或把满意的 UI 提取成可复用 kit。先声明能复刻到什么程度，再动手。

## Use when / Skip when

- 用：图片/设计稿复刻、网站或应用分析、风格推荐、kit 提取、kit 应用；
- 跳过：没有 UI 产物的任务；只做后端或数据管道。

## 五种入口

| 入口 | 输入 | 产出 | 主要证据 |
| --- | --- | --- | --- |
| replicate | 截图、设计稿、URL | 可运行页面 | 归一化/测量表、overlay、computed style、交互脚本 |
| analyze | URL、录屏、应用 | 拆解报告 | 动效序列、事件时间线、a11y 树 |
| recommend | 风格描述、参考图 | 2 到 3 个组件库建议 | 对比表、最小原型 |
| extract-kit | 已确认满意的页面 | tokens、组件、文档 | manifest、provenance、复用测试 |
| apply-kit | kit id、新内容 | 新页面 | visual、a11y、响应式测试 |

## 可行性分级

| 类型 | 可复刻程度 | 卡点 |
| --- | --- | --- |
| 静态布局 | 高 | 字体、图片版权、响应式 |
| 组件应用 | 布局和组件高，状态中 | 数据、权限、复杂状态、性能 |
| 动效页 | 中 | GSAP、ScrollTrigger、Lenis、Rive、Lottie |
| Canvas / WebGL | 低 | 源码、资产、渲染管线 |
| 3D / 游戏化 | 很低 | 引擎、物理、资产 |
| 品牌驱动 | 中 | 资产许可证 |

保真度在任务开始时声明：

- F0 结构：区块、层级、响应式。
- F1 视觉：字体、间距、颜色、组件样式；验收用测量表和 overlay。
- F2 行为：交互、状态、常见动效。
- F3 源码级：需要源资产或源码。

## 捕获前声明

不绑定 Playwright。先写清当前适配器和可用能力；缺什么、哪些结论降级，记进 `templates/visual-evidence.md`。

| 能力 | 缺失时 |
| --- | --- |
| capture | 用户上传截图，手动裁切 |
| snapshot | 读页面源码或导出 HTML |
| eval | snapshot 加截图；用户导出 DevTools 结果 |
| input | 用户手动操作并录屏 |
| network / console | 用户导出 HAR、日志 |
| performance | 用户导出 Lighthouse 或 trace |
| video / frames | 用户录屏，本地抽帧 |
| color | 截图加 `scripts/color-pick.mjs` |
| measure | Pillow、ImageMagick、浏览器 canvas `getImageData`；记录工具和阈值 |

适配器按实际暴露的能力用：内置浏览器、Orca、ego、Chrome 扩展、用户辅助捕获。Playwright 只是可选适配器。不能静默假装具备某项能力。

## 测量与复刻闭环

复刻默认顺序：归一化 → 量布局 → 量字体 → 量颜色 → 重建 → 复测。每一步先写数字，再改代码；没有测量表，不进入下一步。

### 归一化

- 记录参考尺寸、复刻舞台、DPR；算 `scaleX = replicaWidth / referenceWidth`、`scaleY`，先断言比例一致。
- 比较前把两张图统一到同一尺寸；记录缩放方法和插值，边缘会因插值变化。
- 参考是视频时先取海报帧，记录帧时间；视频压缩会改颜色和边缘。
- 固定舞台是捕获基线，不是响应式实现。移动端、暗色、减少动效另测。
- 卡片、容器、文字块用参考 bbox × scale 得到舞台坐标，不用百分比猜。

### 量布局

用像素行列投影、边界扫描或 DOM bbox，不靠肉眼；没有 Pillow/ImageMagick 时，用浏览器 canvas `getImageData` 做同样的投影。

- 容器：左、上、右、下、宽、高、圆角。
- 分区：header、hero、底栏/白条、proof、aside、CTA；各块 bbox。
- 文本：每行 band（y0,y1）、行距、每行 x0,x1、字高。
- 组件：胶囊/按钮 bbox、内边距、圆角、文字 bbox。
- 折行和尺寸不对时先量祖先链：`max-width`、`width`、`display`、`align-items`、`gap`，再动字号。居中的大标题是按内容取宽（flex 列的 fit-content）还是被容器 cap 住，决定它一行还是两行；44px 文字需要 765.6px，容器卡 760px 就折成两行，改字号只是把错误藏起来。

记录表字段：参考 px、换算到舞台、复刻实际、差值。至少覆盖卡片、标题三行、段落、导航、CTA、白条。

### 量字体

- 不要用整个文本 bbox 的高度当字号：逗号、下伸部、行盒都会让高度偏大。用无下伸的行量 cap height，用相邻行 band 的起点量 line pitch；字号和行高分开定。
- 原字体不可得时，先用 `document.fonts.check` 或系统字体列表选近似字体，再用 canvas `measureText` 或 DOM span 量每行宽度；用逐行 letter-spacing 对齐行宽。
- 逐行 tracking 是补偿，不是原字体。证据里写“字体替代 + 每行 tracking”，不要宣称字形一致。
- 改文案会改变行宽。要保布局，保持参考的行长/断行；品牌名可换，标题行长是布局的一部分。
- 字重也会改变行宽和笔画密度；同字号换字重后要重新量行宽。
- 把文本拆成逐字 span 后必须校行宽：`Range` 量出的文字宽度 vs `canvas.measureText` 用同字体/字号/字距量的宽度，差 >1px 说明拆字改变了排布。`display: inline-block` 的字符会逐个断开 kerning（实测一行宽出 25px）；`display: inline` 保字距，但写在字符上的 `transform`/`translate` 不会绘制出来，只有 opacity、color 会真的变。

### 量颜色

- 平坦区：单点或小区域，精确 RGB；画布、白条、纯色按钮属于这类。
- 渐变：取多个 stop（上/中/下、左/右），记录方向、stop 位置和颜色；不要用一个 hex 代替整个渐变。
- 半透明/玻璃：取前景和背景，按 `out = α*fg + (1-α)*bg` 反推 alpha；最终以复刻截图同坐标复测为准。
- 照片/插画：取 5–10 个代表色或主色 palette，标为近似；不要用一个亮肤点代表整张图。
- 取色器输出不等于渲染颜色。`.shade`、overlay、`backdrop-filter`、渐变都会改最终值；复刻后必须在同一坐标再采一次，记录 sample/render/ΔRGB。
- 颜色结论只认工具输出：像素采样、computed style、渲染后截图；不凭视觉报 hex。

### 重建与复测

1. 先搭结构，再校准字号/行距/行宽，最后校准颜色、阴影和圆角。
2. 每次改完重新截图，用同一张测量表复测；不要只改 CSS 不截图。
3. 产出 side-by-side 和 50% overlay；overlay 抓文字基线和行宽，side-by-side 抓整体比例。
4. 选 3–5 个锚点做颜色回归：卡片左上/左中、导航胶囊、CTA、白条；记录 ΔRGB。
5. 区域 diff 只在同资产同字体时用；照片/品牌替换后用结构表、overlay 和缺口声明，不拿裸像素 diff 当门禁。

### 常见误判

| 误判 | 症状 | 修正 |
| --- | --- | --- |
| 目测卡片大小 | 整页偏大/偏小 | 参考 bbox × scale，先改容器 |
| 文本框高度当字号 | 字号偏大、行距不对 | cap height + line pitch 分开量 |
| 纯白阈值量照片上的白字 | 行宽右端截断 | 裁切确认/放宽阈值/按区域分离 |
| 改文案后沿用原字号 | 行长不对、断行不同 | 保持参考行长或重算 tracking |
| 取色 hex 直接写进 CSS | 渲染偏暗/偏亮 | 同坐标复测，记录 ΔRGB |
| 一个 hex 代表照片 | 人像颜色假 | palette + 近似声明 |
| 只看 side-by-side | 基线偏差看不出来 | 加 50% overlay |
| 固定舞台当响应式 | 手机布局崩 | 另测 390/768/1280 |
| 只量 header 元素就断言“参考没有模糊” | 复刻缺掉真实的毛玻璃，标题压进导航不可读 | 扫子树的 `backdrop-filter`/`mask-image`/背景层，并用截图确认 |
| 标题折行就改字号 | 字号对不上，行宽还是错的 | 先量祖先链的 `max-width`/`display`/`align-items`，再动字号 |
| 拿“参考没有”当删代码的许可 | 删掉参考真实存在的行为 | 删之前给同状态下覆盖整条链路的截图；默认值不是缺席证明 |

### 复刻检查表

- [ ] `visual-spec.md` 已按区域记录，首屏每个区域和状态都有结论。
- [ ] 每个可交互元素有 default / hover / focus 记录，logo/wordmark 和 CTA 有 hover 帧。
- [ ] hover 是一次性序列还是持续态已判断，并有 0 / 60ms / 120ms … 的 transform/opacity 时间采样。
- [ ] 1280 / 1440 / 1920 三档 fresh load 的相对比例已记录。
- [ ] 参考/复刻尺寸、scale、舞台、DPR 已记录。
- [ ] 卡片/分区/组件 bbox 已测量，差值在容忍度内。
- [ ] 标题每行 band、行距、行宽、字高已测量。
- [ ] 字体替代和逐行 tracking 已记录。
- [ ] 平坦色、渐变 stops、半透明 alpha、照片 palette 已记录。
- [ ] 复刻后同坐标颜色核对，ΔRGB 已记录。
- [ ] side-by-side 和 50% overlay 已生成。
- [ ] 照片/字体/动效/响应式/a11y 缺口已写。

没有测量表和 overlay，不声明 F1 通过。测量表里的“复刻实际”必须来自复刻截图或 DOM，不能填 CSS 里写的值。

## 取色器

三种输入：`selector` 读 `getComputedStyle`（含 color、gradient、opacity）；`point` 采样截图像素；`image` 采样用户图片。输出带来源、坐标、透明度和对比度；渐变 stops 从 selector 或手动分段采样得到。

截图用 `scripts/color-pick.mjs`：

```bash
node scripts/color-pick.mjs --image shot.png --x 320 --y 180 --dpr 2
node scripts/color-pick.mjs --image shot.png --region 0,0,400,200 --top 5
```

选择器模式在浏览器里跑 eval，读 computed style；工具只负责把结果记进证据。

取色器只解决采样。渐变、半透明、照片按「量颜色」的规则补 stops、alpha、palette；复刻后用同一坐标再跑一次 `point`，记录 sample/render/ΔRGB。取到的 hex 不是最终渲染颜色。

## 视觉细节扫描

复刻前先做一次“整体 → 分区 → 状态”的扫描，落成 `templates/visual-spec.md`。没有这份稿，不进入实现；只看首屏主视觉就开始写页面，通常会把边角细节全部漏掉。

### 1. 主效果

先只看整体，不写代码：

- 全页截图、首屏截图、滚动到各区块的截图。
- 录屏或定时帧，记录页面进入、滚动、hover、点击的主动线。
- 记录首屏构图、滚动叙事、主要交互，以及哪些元素是静态、哪些是动效。
- 这一遍只记录“用户第一眼看到什么”，不评价实现。

### 2. 分区

把页面切成区域，逐个区域看。首屏至少覆盖：

| 区域 | 必看 |
| --- | --- |
| page chrome | 背景、纹理、滚动条、光标、选中色、页面转场 |
| header | logo、导航、下拉箭头、语言/主题、登录、按钮、滚动后状态 |
| hero copy | mark、标题、副标题、CTA、命令框、间距、基线 |
| hero media | 视频/图片容器、边框、圆角、背景、遮罩、失败回退 |
| proof / logo wall | 标签、网格、logo 字体、透明度、分隔、stagger |
| 后续区块 | 每个 section 的容器、标题、卡片、列表、图表、装饰 |
| footer | 分栏、链接、版权、社交、背景 |

每个区域按 7 类扫：

1. 容器：bbox、padding、margin、border、radius、shadow、background、overflow、z-index。
2. 文字：family、size、weight、line-height、tracking、transform、颜色、断行。
3. 控件：按钮、链接、输入、下拉、tab、分页、复制、图标；含 hover/focus/active/disabled。
4. 装饰：分隔线、角标、箭头、点、渐变、噪点、纹理、mask、光晕、图标。
5. 状态：默认、滚动、sticky、展开、收起、加载、空、错误、选中。
6. 动效：触发、时长、延迟、easing、序列、是否影响布局。
7. 层：谁真正在画这个效果。滚动内容从导航下面过时，毛玻璃常挂在 header 子层的绝对定位 div 上（`backdrop-filter` + `mask-image`），header 自身是 `background: transparent`、`backdrop-filter: none`；只量 header 就会得出“参考没有模糊”的错误结论，进而删掉真实行为。`document.elementsFromPoint` 看不到 `pointer-events: none` 的层，必须扫子树里带 `backdrop-filter`/`filter`/`mask-image`/背景色的元素，再用截图确认。

边角检查固定问一遍：

- 四个角有没有圆角/描边/缺口？
- 元素之间有没有 1px 的缝、分隔线、阴影或叠层？
- 图标和文字是否同一基线？箭头是装饰还是可点击？
- 滚动内容从 header 下面过的时候，是被背景色盖住、被模糊糊掉、还是硬叠？三者的实现完全不同，截图也要在这一态取。
- hover 是变色、位移、图案、还是打开菜单？
- 空状态、加载态、失败态有没有视觉呈现？
- 滚动到边界时，header、marquee、sticky 元素怎么变？

### 3. 状态与时间

- 每个交互至少记录 default / hover / focus / active / open / closed。
- 每个可交互元素都要抓 hover 帧，尤其是 logo/wordmark、按钮、导航、split CTA、复制按钮。不能只读 class 推断“应该有 hover”；要看到 hover 前后的 DOM 变换或帧。
- 先判断 hover 是持续态还是一次性序列。一次性序列要按 60ms 采样 transform / opacity，记录起点、停顿、峰值、结束值和复位时刻；只看 hover 结束态会把“转 360° 后复位”误写成“停在 120°”，120ms 采样会漏掉 150–250ms 的停顿和两段运动的分界。
- 多视口：至少 fresh load 1280 / 1440 / 1920 三档，记录 h1、mark、容器宽度、纵向间距的相对比例。只在 1440 对齐不算布局复刻；viewport resize 后的重排也要抽查，不能只看初始加载。
- 变宽/可变字体在 resize 后可能复用旧 kerning，同一 font-size 下 h1 宽度会漂移。交叉 resize 测一遍；必要时给 h1 固定 `font-kerning: none`，再用 fresh load 的值验证。
- 每个动效记录触发源、目标、属性、from/to、duration、delay、easing、是否 loop。
- 动效要和帧对上；没有帧证据不写“已复刻”。

### 4. 落成设计稿

`visual-spec.md` 每条至少包含：

| region | element | state | property | reference | evidence | replica | delta | status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |

- `reference` 写测量值或截图坐标，不写“看起来像”。
- `evidence` 写截图/帧/DOM 选择器/computed style。
- `status` 只能是 `match / fix / accepted-gap / unverified`。
- 动效另附 `motion-sequence.md`。

### 5. 缺口

- 把 `fix` 按影响排序，先修首屏、CTA、导航、命令框、媒体容器这些高频可见项。
- 资产类缺口（logo、字体、照片）单独标 `accepted-gap`，不混进布局缺口。
- 修完逐条复测，更新 `replica` 和 `delta`，不能只改代码不改稿。

### 门禁

- 没有 `visual-spec.md`，不声明 F1/F2。
- 首屏区域表没有逐项结论，不说“首屏完成”。
- 动效没有帧/时间线，不说“动效复刻”。
- 交互没有状态记录，不说“交互完成”。
- 可交互元素没有 hover 帧，不说“hover 已复刻”。
- 只有 hover 结束态、没有中间时间采样，不说“hover 序列已复刻”。
- 只在 1440 对齐、没有 1280/1920 比例记录，不说“布局已复刻”。
- 声称“参考没有某效果”（或据此删代码）之前，必须有同状态截图 + 覆盖该元素父链和子树的层扫描；默认样式值不算缺席证明。

## 动效

需要确定性逐帧证据时，用本仓库自带的 `scripts/motion.mjs`：`discover → capture → verify --self-test`（见 `references/capture.md`、`references/verify.md`）。它把虚拟时钟、CSS/WAAPI keyframes、逐帧 track 和反转/hold 校验放在一条命令链里；本节的清单和门禁仍然适用。

1. 清单：`document.getAnimations()`，再检测 GSAP、Framer Motion、Lottie、Lenis、ScrollTrigger。
2. 帧捕获：CDP screencast 或固定间隔截图；没有就录屏加抽帧。
3. 事件时间线：rAF、scroll、pointer、intersection、animationstart/end。
4. 序列图：JSON 加 Mermaid，节点是动画，边是触发和依赖。
5. 回放对比：同触发重放，按时间戳比位置、透明度、颜色、尺寸。
6. 属性在 computed style 里变化不等于画出来了：`transform`/`translate` 在 `display: inline` 上不生效，`width`/`height` 对 inline 也一样。动画有没有画出来只看帧里目标墨迹的位置，不看 `getComputedStyle` 的读数。

没有序列图和帧证据，不声明动效复刻完成。Canvas、WebGL、3D、物理只捕获视觉序列，不承诺源码级。

## 交互与语义

- 交互：事件、请求、状态变化、导航、表单、键盘路径。
- 语义：a11y 树、landmarks、标题层级、role、label、焦点顺序。
- 响应式：手机、平板、桌面，横竖屏，暗色，减少动效。

## Kit

kit 是可累积的库，默认放 `ui-kits/`，一个 kit 一个目录，`index.json` 做目录。同一项目可以并存多个 kit，一个 kit 对应一个风格加一个目标栈。

```text
ui-kits/
├── index.json
└── <kit-id>/
    ├── manifest.json
    ├── tokens/
    ├── components/ui/
    ├── sections/
    ├── patterns/
    ├── assets/
    ├── docs/
    └── tests/
```

宿主项目已有约定时跟随宿主：easy-loop 项目用 `.easy-loop/kits/`，结构完全相同。位置由调用方给，不写死在 skill 里。

五层：tokens、components、sections、patterns、brand。brand 只在有授权时提取。

新建 kit 默认 `stack: shadcn`：React + TypeScript + Tailwind，组件按 shadcn 源码放 `components/ui/`，token 导出 `tokens.json`、shadcn HSL 变量和 `tailwind.config.js`。其他栈只在显式声明时支持，不自动跨栈转换。

Token 用 W3C Design Tokens 作中间格式，再导出 CSS 变量、Tailwind 配置和目标框架主题。命名按语义，不按外观。Token 值来自测量：平坦色用采样值，渐变存 stops，半透明存合成后的实际色；照片/插画只存 palette 和近似标记。

组件 `meta.json` 写 anatomy、variants、states、props、a11y、来源选择器和置信度。`apply-kit` 先按 id 选 kit，再核对栈；不匹配就停下确认。

## 证据门禁

`templates/visual-evidence.md` 至少包含：

- 来源环境、复刻舞台、scale、测量工具和阈值。
- 归一化表：参考 bbox、换算值、复刻实际、差值。
- 布局和字体测量表：容器、分区、每行 band、行距、行宽、cap height、字体替代和 tracking。
- 颜色表：平坦色、渐变 stops、半透明 alpha、照片 palette；sample/render/ΔRGB。
- side-by-side 和 50% overlay；区域 diff 只在同资产同字体时使用。
- 动效序列、交互 trace、a11y、响应式截图。
- 缺口：照片/插画/字体/动效/响应式/a11y 哪些没做、为什么、降到哪一级。

建议容忍度：

- 同字体同资产：位置/尺寸 ±2px，平坦色每通道 ±3。
- 替换字体：文本 band ±2px，行长 ±5px；不承诺字形。
- 渐变/半透明 UI：同坐标 ΔRGB 每通道 ±10，并记录 sample/render。
- 照片/插画：给 palette 和近似声明，不用单点 hex 判通过。
- 区域 diff 只在同资产同字体时用；否则用结构表 + overlay，不拿 0.1% 裸像素当门禁。

跨 OS 和浏览器先声明参考环境；字体可用性也要声明，缺字体会改变行宽和断行。

## 法律

- 外部站点只作参考；不复制 logo、专有字体、受版权保护的文案和插画。
- 生产使用替换品牌资产。
- kit 带 provenance 和 license；来源不明的资产不进 kit。

## Contract

- Inputs：参考图或 URL、目标保真度、目标栈（默认 shadcn）、kit id、授权、可用浏览器能力。
- Outputs：页面或 kit（写入 `<kits-dir>/<kit-id>/` 并更新 `index.json`）、visual evidence、缺口清单。
- Gate：保真度声明；`visual-spec.md` 分区扫描；归一化/布局/字体测量表；sample/render 颜色核对；动效序列；a11y 和响应式检查；资产许可证。
- Handoff：Build / Prove / Review / Ship。
- Not responsible：资产版权清理、后端数据、宿主能力建设。
- Bootstrap：先定入口和保真度；能力不足时走降级路径并写明。
