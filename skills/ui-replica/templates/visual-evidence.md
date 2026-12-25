# Visual Evidence

- source: <URL 或图片路径>
- 参考环境：viewport / DPR / 浏览器 / OS / 字体
- 参考尺寸：
- 复刻舞台：
- scale：scaleX = replicaWidth / referenceWidth；scaleY = replicaHeight / referenceHeight
- 测量工具与阈值：
- 保真度：F0 / F1 / F2 / F3
- 日期：
- 适配器能力：capture / snapshot / eval / input / network / performance / video / color / measure
- 缺失能力与降级：

## Normalization

| 项目 | 参考 | 复刻 | 换算 / 备注 |
| --- | --- | --- | --- |
| 画布宽高 | | | scaleX / scaleY，比例是否一致 |
| 卡片 bbox | | | 参考 bbox × scale |
| 底栏 / 白条 | | | |
| 固定舞台 vs 响应式 | | | 固定舞台是捕获基线，响应式另测 |

## Regions

| 区域 | 裁剪文件 | 放大 | 参考 bbox | 换算到舞台 | 复刻 bbox | 差值 |
| --- | --- | --- | --- | --- | --- | --- |
| full | crops/full.png | 1x | | | | |
| header | | 2x | | | | |
| hero | crops/hero@2x.png | 2x | | | | |
| nav | | | | | | |
| card | | | | | | |
| form | | | | | | |
| footer | | | | | | |

## Layout Measurements

| 元素 | 参考 px | 换算到舞台 | 复刻实际 | Δpx | 结论 |
| --- | --- | --- | --- | --- | --- |
| 卡片左/上/宽/高 | | | | | |
| 标题第 1/2/3 行 y | | | | | |
| 段落左/上/宽 | | | | | |
| 导航胶囊 | | | | | |
| CTA 胶囊 | | | | | |
| 白条高度 | | | | | |

## Typography

| 元素 | family | weight | size | line-height | letter-spacing | cap height | line pitch | 行宽（参考→复刻） | 来源 / 替代 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| | | | | | | | | | computed-style / pixel / 近似 |

字体替代：

- 原字体：
- 近似字体：
- 每行 tracking：
- 不承诺：字形、字重细节、断行完全一致。

## Color

| 用途 | 类型 | 参考值 / 坐标 | 复刻渲染值 / 坐标 | ΔRGB | 来源 | 备注 |
| --- | --- | --- | --- | --- | --- | --- |
| | flat / gradient / translucent / photo | | | | pixel / computed-style / image / render | |

渐变 stops：

| 用途 | 方向 | stop 位置 | Hex |
| --- | --- | --- | --- |

半透明合成：

| 用途 | 背景 | 前景 | alpha | 合成后 |
| --- | --- | --- | --- | --- |

照片 / 插画 palette：

| 区域 | 代表色 | 近似说明 |
| --- | --- | --- |

来源只能是 `computed-style`、`pixel`、`image` 或 `render`，不允许写「看起来像」。取色器输出是采样值，不是最终渲染值；复刻后必须同坐标复测。

## Compare

- side-by-side：
- 50% overlay：
- diff 方法：
- 区域 diff（仅同资产同字体）：
- 结论：

## Components and states

| 组件 | variants | states | 备注 |
| --- | --- | --- | --- |

## Motion

- 详见 `motion-sequence.md`
- 覆盖级别：inventory / frames / replay / source

## Interaction

| 路径 | 触发 | 结果 | trace |
| --- | --- | --- | --- |

## Accessibility

- landmarks：
- 标题层级：
- 焦点顺序：
- 对比度：
- 键盘路径：

## Responsive

| 视口 | 截图 | 结论 |
| --- | --- | --- |
| 390 | | |
| 768 | | |
| 1280 | | |
| dark | | |
| reduced motion | | |

## Gaps

| 缺口 | 类型 | 原因 | 影响级别 |
| --- | --- | --- | --- |
| | 照片 / 字体 / 动效 / 响应式 / a11y | | F0 / F1 / F2 / F3 |

## Verdict

| AC | 结论 | 测量 / 对比证据 |
| --- | --- | --- |
| | pass / fail / unverified | |
