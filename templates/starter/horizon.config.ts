import { defineHorizonConfig, loadLocalEnv } from "@horizon/theme/config";

loadLocalEnv();

const siteUrl = process.env.PUBLIC_SITE_URL?.trim() || "https://example.org";

export default defineHorizonConfig({
  site: {
    title: "Horizon Starter",
    subtitle: "Notes on engineering and craft",
    description:
      "A fast, zero-framework static blog powered by Astro & Horizon.",
    url: siteUrl,
    base: "/",
    lang: "zh-CN",
    timeZone: "Asia/Shanghai",
    author: "Your Name",
    favicon: "/favicon.svg",
  },
  nav: [
    { name: "文章", url: "/posts/", weight: 1 },
    { name: "分类", url: "/categories/", weight: 2 },
    { name: "标签", url: "/tags/", weight: 3 },
    { name: "友链", url: "/friends/", weight: 4 },
    { name: "关于", url: "/about/", weight: 5 },
    { name: "RSS", url: "/index.xml", weight: 6 },
  ],
  theme: {
    accent: { light: "#01506f", dark: "#38bdf8" },
    fonts: { preset: "system" },
    pageSize: 10,
    toc: { minDepth: 1, maxDepth: 4 },
    outdatedNotice: { enabled: true, months: 6 },
    imageViewer: true,
    storageKey: "horizon-theme",
  },
  footer: {
    copyright: "2026 Your Name",
    showThemeCredit: true,
  },
  license: {
    enabled: true,
    preset: "cc-by-nc-sa-4.0",
    showCopywritingGuide: false,
  },
  friends: {
    enabled: true,
    defaultAvatar: "/images/default-avatar.svg",
    gravatarHost: "www.gravatar.com",
    shuffle: false,
    sitemap: false,
  },
  features: {
    rss: { enabled: true, fullContent: true },
    latex: true,
    hugoCompat: false,
  },
  comments: { provider: "none" },
  guard: {
    urlManifest: false,
  },
});
