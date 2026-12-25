# Kit Manifest

```json
{
  "id": "<kit-id>",
  "name": "<kit name>",
  "stack": "shadcn",
  "base": null,
  "source": {
    "url": "<url or image>",
    "captured_at": "<date>",
    "viewport": "<w x h>",
    "dpr": 2,
    "browser": "<name/version>",
    "fonts": ["<family>"]
  },
  "license": {
    "status": "unknown | permitted | restricted",
    "notes": "<字体、图片、品牌资产的授权情况>"
  },
  "confidence": "high | medium | low",
  "coverage": {
    "tokens": true,
    "components": ["Button", "Card"],
    "sections": ["Hero"],
    "patterns": ["layout", "motion"],
    "brand": false
  },
  "gaps": [
    "<没提取到的组件或状态>"
  ],
  "tools": [
    "<使用的提取器或脚本>"
  ],
  "created_at": "<date>",
  "updated_at": "<date>"
}
```

`id` 与目录名一致；`stack` 默认 `shadcn`（React + TypeScript + Tailwind），其他栈显式声明；`base` 指向继承的基线 kit 或 `null`。

## Provenance

| 资产 | 来源 | 许可证 | 是否可再分发 |
| --- | --- | --- | --- |
