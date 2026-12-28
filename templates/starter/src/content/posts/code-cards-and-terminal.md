---
title: 代码卡片与终端会话排版示例
slug: code-cards-and-terminal
date: 2026-01-10T14:30:00+08:00
description: 展示 @horizon/astro-markdown 的终端命令词法高亮、仅复制命令与多语言代码卡片能力。
tags:
  - Markdown
  - Shiki
categories:
  - 排版示例
draft: false
---

`@horizon/astro-markdown` 会自动为代码块包装卡片、行号、语言标识与一键复制按钮。

## 终端会话（仅复制命令）

当代码块语言为 `bash`、`sh`、`zsh` 或 `powershell` 且包含提示符时，卡片会自动识别命令与输出行，并提供「仅复制命令」按钮：

```bash
$ pnpm install
Packages: +128
Done in 2.1s
$ pnpm build
[build] Complete!
```

## 普通代码与双主题高亮

浅色模式下使用 `github-light`，暗色模式（`.night`）下自动切换至 `monokai`：

```ts
import { defineHorizonConfig } from "@horizon/theme/config";

export default defineHorizonConfig({
  site: {
    title: "My Blog",
    description: "Static blog powered by Horizon",
    url: "https://example.org",
  },
  nav: [{ name: "文章", url: "/posts/", weight: 1 }],
  theme: {
    accent: { light: "#7c3aed", dark: "#a78bfa" },
  },
});
```

## 响应式表格

宽表格会自动包裹在 `.hz-table-scroll` 容器内，在窄屏下平滑横向滚动：

| 命令 | 作用 | 环境要求 |
| --- | --- | --- |
| `pnpm dev` | 本地热更新开发预览 | Node >= 22.12 |
| `pnpm check` | Astro 与 TypeScript 类型检查 | Node >= 22.12 |
| `pnpm build` | 静态构建与 SRI / CDN 校验 | Node >= 22.12 |
