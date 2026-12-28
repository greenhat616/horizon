import type {
  HorizonCommentPlugin,
  InferCommentsConfig,
} from "./comments/types.ts";

export interface HorizonBaseConfigInput {
  site: {
    title: string;
    subtitle?: string;
    description: string;
    url: string;
    base?: string;
    lang?: "zh-CN" | "en";
    timeZone?: string;
    author?: string;
    favicon?: string;
    ogImage?: string;
  };
  nav: ReadonlyArray<{
    readonly url: string;
    readonly name: string;
    readonly weight: number;
  }>;
  theme?: {
    accent?: { readonly light?: string; readonly dark?: string };
    fonts?: {
      readonly preset?: "system" | "yecdn" | "google";
      readonly stylesheets?: readonly string[];
    };
    pageSize?: number;
    toc?: { readonly minDepth?: number; readonly maxDepth?: number };
    outdatedNotice?: { readonly enabled?: boolean; readonly months?: number };
    imageViewer?: boolean;
    storageKey?: string;
    i18nOverrides?: Readonly<Record<string, string>>;
  };
  footer?: {
    copyright?: string;
    icp?: { readonly text: string; readonly url?: string };
    policeBeian?: { readonly text: string; readonly url?: string };
    showThemeCredit?: boolean;
  };
  license?: {
    enabled?: boolean;
    preset?:
      | "cc-by-nc-sa-4.0"
      | "cc-by-4.0"
      | "mit"
      | { readonly name: string; readonly url: string };
    showCopywritingGuide?: boolean;
  };
  friends?: {
    enabled?: boolean;
    defaultAvatar?: string;
    gravatarHost?: string;
    shuffle?: boolean;
    sitemap?: boolean;
  };
  features?: {
    rss?: { readonly enabled?: boolean; readonly fullContent?: boolean };
    latex?: boolean;
    hugoCompat?: boolean;
  };
  guard?: {
    urlManifest?:
      | false
      | {
          readonly file?: string;
          readonly exclude?: readonly RegExp[];
          readonly onMissing?: "error" | "skip";
          readonly allowNewRoutes?: boolean;
        };
  };
}

export interface HorizonConfigWithComments<
  TCommentPlugins extends readonly HorizonCommentPlugin[] = readonly [],
> extends HorizonBaseConfigInput {
  readonly commentPlugins?: TCommentPlugins;
  /**
   * 关键点：`NoInfer<...>` 阻断反向推断，保证 `TCommentPlugins` 仅由 `commentPlugins` 推导。
   * 省略 `commentPlugins` 时 `TCommentPlugins` 默认为 `readonly []`，`comments` 仅接受 `{ provider: "none" }`。
   */
  readonly comments?: NoInfer<InferCommentsConfig<TCommentPlugins>>;
}

/**
 * 唯一站点配置定义入口：
 * 1. `const TCommentPlugins` 锁定插件元组及各自的字面量 `name`；
 * 2. 对 `nav` 按 `weight` 升序归一化，保留完整的插件与配置静态类型。
 */
export function defineHorizonConfig<
  const TCommentPlugins extends readonly HorizonCommentPlugin[] = readonly [],
>(
  config: HorizonConfigWithComments<TCommentPlugins>,
): HorizonConfigWithComments<TCommentPlugins> {
  return {
    ...config,
    nav: [...config.nav].sort((a, b) => a.weight - b.weight),
  };
}
