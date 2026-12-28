---
title: 欢迎使用 Horizon
slug: welcome-to-horizon
date: 2026-01-15T10:00:00+08:00
description: 零客户端框架、基于 color-mix() 动态换肤与单点配置驱动的 Astro 7 静态博客主题。
tags:
  - Horizon
  - Astro
categories:
  - 入门指南
draft: false
---

欢迎来到你的新博客！本站由 **Astro 7** 与 **`@horizon/theme`** 驱动，开箱即具备以下特性：

## 核心特性

1. **零外部强依赖**：默认使用系统字体栈与内置 9 个内联 SVG 图标，离线即可完整渲染。
2. **单点配置驱动**：站点元数据、导航、语言（`zh-CN` / `en`）、时区、备案、许可协议与评论插件均集中在 `horizon.config.ts`。
3. **动态换肤**：修改 `theme.accent.light` / `theme.accent.dark`，全站边框、代码块、标签与暗色模式色阶通过原生 `color-mix()` 自动联动。
4. **插件化评论**：默认 `comments: { provider: "none" }`，零评论脚本与样式开销；按需安装 `@horizon/comments-artalk` 等插件即可启用。

## 常用写作命令

使用内置 `horizon` CLI 快速新建与发布文章：

```bash
$ pnpm post:new
$ pnpm post:publish welcome-to-horizon
```

需要深度定制局部 UI 时，可在 `horizon.config.ts` 中通过 `components` 覆写单个内置组件（Component Shadowing），无需脱离上游升级路径。
