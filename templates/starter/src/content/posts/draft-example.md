---
title: 草稿文章示例（生产构建自动隐藏）
slug: draft-example
date: 2026-01-20T18:00:00+08:00
description: 仅在 pnpm dev 本地预览可见，执行 pnpm post:publish draft-example 后正式发布。
tags:
  - 草稿
categories:
  - 入门指南
draft: true
---

这是一篇带有 `draft: true` 的草稿文章：

- 执行 `pnpm dev` 时可在首页、归档与详情页正常预览并显示草稿角标；
- 执行 `pnpm build` 时会自动从页面、RSS 与 Sitemap 中排除；
- 准备好发布时运行 `pnpm post:publish draft-example`，CLI 会自动将 `draft` 切换为 `false` 并更新发布时间戳。
