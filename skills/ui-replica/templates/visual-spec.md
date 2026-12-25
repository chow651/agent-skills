# Visual Spec

- 页面 / 入口：
- 参考环境：viewport / DPR / 浏览器 / OS / 字体
- 参考截图：
- 参考录屏 / 帧目录：
- 复刻：
- 日期：
- 保真度目标：F0 / F1 / F2 / F3

## 1. 主效果

- 首屏构图：
- 滚动叙事：
- 主要交互：
- 静态资产 / 动效资产：
- 第一眼最容易被忽略的三件事：

## 2. 区域清单

| 区域 | 已扫 | 证据 | 备注 |
| --- | --- | --- | --- |
| page chrome | | | 背景、纹理、滚动条、光标、选中色、转场 |
| header | | | logo、导航、箭头、语言、登录、按钮、滚动后 |
| hero copy | | | mark、标题、副标题、CTA、命令框、间距、基线 |
| hero media | | | 视频/图片容器、边框、圆角、背景、遮罩、回退 |
| proof / logo wall | | | 标签、网格、logo 字体、透明度、分隔、stagger |
| section 1 | | | |
| section 2 | | | |
| footer | | | 分栏、链接、版权、社交、背景 |

## 3. 视觉细节

| region | element | state | property | reference | evidence | replica | delta | status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| header | logo | default | bbox | | | | | |
| header | logo | hover | transform / stagger / icon | | | | | |
| header | nav link | default | font-size / tracking / color | | | | | |
| header | CTA | hover | background / pattern | | | | | |
| hero | mark | default | bbox | | | | | |
| hero | h1 | default | bbox / size / tracking | | | | | |
| hero | primary CTA | default | bbox / padding / font | | | | | |
| hero | split button | open | menu bbox / items | | | | | |
| hero | secondary CTA | default | bbox / arrow | | | | | |
| hero | command box | default | bbox / bg / text | | | | | |
| hero | copy button | hover | size / icon / bg | | | | | |
| hero | media frame | default | border / radius / background | | | | | |
| proof | logo grid | scroll-in | columns / stagger | | | | | |
| footer | | | | | | | | |

`status`：`match / fix / accepted-gap / unverified`。

## 3b. 多视口相对值

三档都要 fresh load，并做一次交叉 resize 重排；只测后者会掩盖字形缓存问题。

| 视口 | 元素 | reference bbox | replica bbox | 相对比例（元素/视口） | delta | status |
| --- | --- | --- | --- | --- | --- | --- |
| 1280 | h1 | | | | | |
| 1280 | mark | | | | | |
| 1280 | media | | | | | |
| 1440 | h1 | | | | | |
| 1440 | mark | | | | | |
| 1440 | media | | | | | |
| 1920 | h1 | | | | | |
| 1920 | mark | | | | | |
| 1920 | media | | | | | |

## 4. 状态

| 元素 | default | hover | focus | active | open | closed | loading | error |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| logo / wordmark | | | | | | | | |
| nav trigger | | | | | | | | |
| download split | | | | | | | | |
| book demo | | | | | | | | |
| copy button | | | | | | | | |
| media | | | | | | | | |

### hover 序列采样

持续性 hover 只记结束态；一次性序列按 60ms 采样，直到复位。

| 时间 | 元素 | transform | opacity | 备注 |
| --- | --- | --- | --- | --- |
| 0ms | | | | |
| 60ms | | | | |
| 120ms | | | | |
| 180ms | | | | |
| 240ms | | | | |
| 360ms | | | | |
| 480ms | | | | |
| 600ms | | | | |
| 900ms | | | | |
| 1200ms | | | | |
| 复位 | | | | |

## 5. 动效

- 详见 `motion-sequence.md`
- 关键序列：
- 是否影响布局：
- 减少动效：

## 6. 缺口

| 缺口 | 类型 | 影响 | 处理 |
| --- | --- | --- | --- |
| | layout / type / color / control / asset / motion / interaction / a11y | F0 / F1 / F2 / F3 | fix / accepted-gap |

## 7. 结论

- 已修：
- 接受缺口：
- 未验证：
- 下一步：
