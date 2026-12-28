import { z } from "astro/zod";
import { ARTALK_CDN_ASSETS, type ArtalkCdnAsset } from "./cdn.ts";

export { ARTALK_CDN_ASSETS, type ArtalkCdnAsset };

/** Artalk 专属配置 Zod Schema：承接原 astro.config.ts 中 PUBLIC_ARTALK_SERVER 的 URL 校验 */
export const artalkOptionsSchema = z.object({
  /** Artalk 后端根地址（原 PUBLIC_ARTALK_SERVER） */
  server: z
    .url({
      error:
        "Artalk `server` must be a valid HTTP(S) URL (e.g. from PUBLIC_ARTALK_SERVER).",
    })
    .refine((url) => url.startsWith("https://") || url.startsWith("http://"), {
      error: "Artalk `server` must use the http:// or https:// protocol.",
    }),
  /** Artalk 站点名（须与后端及历史导入数据的 site 字段完全一致） */
  site: z.string().optional(),
  locale: z.string().optional(),
  placeholder: z.string().optional(),
  noComment: z.string().optional(),
  flatMode: z.union([z.boolean(), z.literal("auto")]).default("auto"),
  uaBadge: z.boolean().default(true),
  imgUpload: z.boolean().default(false),
});

export type ArtalkCommentInput = z.input<typeof artalkOptionsSchema>;
export type ArtalkCommentOptions = z.output<typeof artalkOptionsSchema>;

/** 构造 Artalk 评论插件实例（结构化满足 HorizonCommentPlugin<"artalk", typeof artalkOptionsSchema>） */
export function artalkPlugin() {
  return {
    name: "artalk" as const,
    optionsSchema: artalkOptionsSchema,
    clientEntry: "@horizon/comments-artalk/client",
    cdnAssets: ARTALK_CDN_ASSETS,
  } as const;
}

export default artalkPlugin;
