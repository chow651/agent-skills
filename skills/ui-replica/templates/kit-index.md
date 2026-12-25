# Kit Index

`ui-kits/index.json`（默认位置；easy-loop 项目里是 `.easy-loop/kits/index.json`），一个 kit 一条。只由 controller 或用户写，worker 不改。

```json
{
  "version": 1,
  "updated_at": "<date>",
  "kits": [
    {
      "id": "<kit-id>",
      "name": "<kit name>",
      "stack": "shadcn",
      "tags": ["<style>", "<domain>"],
      "source": "<url or image>",
      "status": "draft | ready | deprecated",
      "path": "<kit-id>/",
      "updated_at": "<date>"
    }
  ]
}
```

## 规则

- `id` 唯一且稳定，与目录名一致；重命名要同时改目录和引用。
- `stack` 默认 `shadcn`；Vue、Svelte、原生 CSS 等只在显式声明时写。
- `status: ready` 前至少完成一次 apply-kit 复用测试。
- 删除 kit 先标 `deprecated`，再移出目录，不改写历史引用。
- 同一项目可以并存多个 kit；`index.json` 是唯一目录，不在 kit 目录内重复维护。
