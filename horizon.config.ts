/**
 * horizon.config.ts — Single source of truth for site identity, behavior,
 * attribution, i18n, and pluggable comment backend configuration.
 *
 * Calls `loadLocalEnv()` first so local `.env` values are available before
 * reading `process.env` regardless of ESM import hoisting order.
 *
 * When `PUBLIC_ARTALK_SERVER` is absent (e.g. zero-config local checkout or
 * fork PR), comments automatically fall back to `{ provider: "none" }` so the
 * site builds cleanly with zero Artalk JS/CSS. When set, Artalk is enabled and
 * validated by `@horizon/comments-artalk`'s Zod URL schema.
 */

import { artalkPlugin } from "@horizon/comments-artalk";
import { defineHorizonConfig } from "./src/lib/horizon-config.ts";
import { loadLocalEnv } from "./src/lib/load-env.ts";

loadLocalEnv();

const siteUrl = process.env.PUBLIC_SITE_URL?.trim() || "https://i.a632079.me";
const artalkServer = process.env.PUBLIC_ARTALK_SERVER?.trim();

export default defineHorizonConfig({
  site: {
    title: "藤之青",
    subtitle: "亲眼所见，亦非真实",
    description: "亲眼所见，亦非真实",
    url: siteUrl,
    lang: "zh-CN",
    timeZone: "Asia/Shanghai",
    author: "a632079",
    favicon: "https://cdn.a632079.me/favicon.ico",
  },
  nav: [
    { url: "https://github.com/greenhat616", name: "Github", weight: 1 },
    { url: "https://moebako.a632079.me/", name: "Moebako", weight: 2 },
    { url: "/friends/", name: "朋友们", weight: 3 },
    { url: "/posts/", name: "文章", weight: 4 },
    { url: "/index.xml", name: "RSS", weight: 5 },
  ],
  theme: {
    fonts: { preset: "yecdn" },
    pageSize: 10,
    toc: { minDepth: 1, maxDepth: 4 },
    outdatedNotice: { enabled: true, months: 6 },
    imageViewer: true,
    storageKey: "night",
  },
  footer: {
    copyright: "2026 a632079",
    icp: {
      text: "苏ICP备17002503号",
      url: "https://beian.miit.gov.cn/",
    },
    showThemeCredit: true,
  },
  license: {
    enabled: true,
    preset: "cc-by-nc-sa-4.0",
    showCopywritingGuide: true,
  },
  friends: {
    enabled: true,
    defaultAvatar: "/images/default-avatar.svg",
    gravatarHost: "gravatar.loli.net",
    shuffle: true,
    sitemap: false,
  },
  features: {
    rss: { enabled: true, fullContent: true },
    latex: true,
    hugoCompat: true,
  },
  commentPlugins: [artalkPlugin()],
  comments: artalkServer
    ? {
        provider: "artalk",
        server: artalkServer,
        site: "藤之青",
        imgUpload: false,
      }
    : {
        provider: "none",
      },
  guard: {
    urlManifest: {
      file: "./url-manifest.json",
      exclude: [/^\/404/, /^\/workers\//],
      onMissing: "error",
    },
  },
});
