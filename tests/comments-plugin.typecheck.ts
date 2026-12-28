import { z } from "astro/zod";
import { artalkPlugin } from "@horizon/comments-artalk";
import {
  defineCommentPlugin,
  type InferCommentsConfig,
} from "../src/lib/comments/types.ts";
import { defineHorizonConfig } from "../src/lib/horizon-config.ts";

// ── 零依赖类型断言工具 ──────────────────────────────────────────────────────
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;
type Expect<T extends true> = T;

const baseSite = {
  site: { title: "Demo", description: "Demo", url: "https://example.org" },
  nav: [{ name: "Posts", url: "/posts/", weight: 1 }],
} as const;

// 模拟第二个评论插件（验证多插件判别联合与字段精确收窄）
const mockGiscusPlugin = () =>
  defineCommentPlugin({
    name: "giscus",
    optionsSchema: z.object({
      repo: z.string(),
      repoId: z.string(),
      category: z.string(),
      categoryId: z.string(),
      mapping: z.enum(["pathname", "url", "title"]).default("pathname"),
    }),
  });

// ── Case 1：未注册任何插件 → 仅允许 provider: "none"，禁止 "artalk" ─────────
type NoPluginsComments = InferCommentsConfig<readonly []>;
export type AssertNoneOnly = Expect<
  Equal<NoPluginsComments, { readonly provider: "none" }>
>;

defineHorizonConfig({
  ...baseSite,
  comments: { provider: "none" },
});

defineHorizonConfig({
  ...baseSite,
  // @ts-expect-error 未注册 artalkPlugin() 时禁止使用 provider: "artalk"
  comments: { provider: "artalk", server: "https://comments.example.org" },
});

defineHorizonConfig({
  ...baseSite,
  commentPlugins: [],
  // @ts-expect-error 空插件列表同样禁止使用 provider: "artalk"
  comments: { provider: "artalk", server: "https://comments.example.org" },
});

// ── Case 2：注册 artalkPlugin() → 缺必填 server 报错、多余字段报错、none 合法 ─
defineHorizonConfig({
  ...baseSite,
  commentPlugins: [artalkPlugin()],
  comments: { provider: "none" },
});

defineHorizonConfig({
  ...baseSite,
  commentPlugins: [artalkPlugin()],
  comments: {
    provider: "artalk",
    server: "https://comments.example.org",
    site: "Demo",
    imgUpload: false,
  },
});

defineHorizonConfig({
  ...baseSite,
  commentPlugins: [artalkPlugin()],
  // @ts-expect-error 选中 "artalk" 时必填项 `server` 缺失必须报编译错
  comments: { provider: "artalk", site: "Demo" },
});

defineHorizonConfig({
  ...baseSite,
  commentPlugins: [artalkPlugin()],
  comments: {
    provider: "artalk",
    server: "https://comments.example.org",
    // @ts-expect-error 禁止传入不属于 artalkOptionsSchema 的字段
    repo: "owner/repo",
  },
});

defineHorizonConfig({
  ...baseSite,
  commentPlugins: [artalkPlugin()],
  // @ts-expect-error 未注册 giscusPlugin() 时禁止使用 provider: "giscus"
  comments: { provider: "giscus", repo: "a/b" },
});

// ── Case 3：多插件注册 → 判别联合精确收窄，严禁跨插件字段混用 ───────────────
const multiPlugins = [artalkPlugin(), mockGiscusPlugin()] as const;
type MultiComments = InferCommentsConfig<typeof multiPlugins>;

function narrowCheck(cfg: MultiComments): string {
  switch (cfg.provider) {
    case "none":
      return "off";
    case "artalk": {
      // 精确收窄：此处必然拥有 server: string，无 repo
      const s: string = cfg.server;
      // @ts-expect-error artalk 分支不存在 giscus 的 repo 属性
      void cfg.repo;
      return s;
    }
    case "giscus": {
      // 精确收窄：此处必然拥有 repo: string，无 server
      const r: string = cfg.repo;
      // @ts-expect-error giscus 分支不存在 artalk 的 server 属性
      void cfg.server;
      return r;
    }
  }
}
void narrowCheck;

defineHorizonConfig({
  ...baseSite,
  commentPlugins: multiPlugins,
  comments: {
    provider: "giscus",
    repo: "owner/repo",
    repoId: "R_123",
    category: "Announcements",
    categoryId: "DIC_456",
  },
});

defineHorizonConfig({
  ...baseSite,
  commentPlugins: [artalkPlugin(), mockGiscusPlugin()],
  // @ts-expect-error 选中 giscus 却误填 artalk 的 server 且缺少 giscus 必填项
  comments: { provider: "giscus", server: "https://comments.example.org" },
});

// ── Case 4：禁止自定义插件占用保留名 "none" ─────────────────────────────────
defineCommentPlugin({
  // @ts-expect-error "none" 为内置保留名，不可被插件注册
  name: "none",
  optionsSchema: z.object({}),
});
