import type { z } from "astro/zod";

/** 评论插件声明的外部 CDN 资产（与 @horizon/astro-site-guard/cdn 的 CdnAssetEntry 结构对齐） */
export interface CommentCdnAsset {
  readonly primary: string;
  readonly fallback: string;
  readonly integrity: string;
  readonly crossorigin: "anonymous";
  readonly type: "script" | "style";
}

/** 评论客户端运行时接收的宿主上下文（明暗模式与本地化文案） */
export interface CommentMountContext {
  readonly locale: string;
  readonly i18n: {
    readonly loading: string;
    readonly loadFailed: string;
    readonly reloading: string;
    readonly retry: string;
    readonly placeholder: string;
    readonly noComment: string;
    readonly copyCode: string;
    readonly copyCommandsOnly: string;
    readonly copyCommandsTitle: string;
    readonly copied: string;
  };
}

/**
 * 单个评论后端插件契约。
 *
 * 设计要点：
 * - `TName` 为字面量字符串（且禁止占用内置保留名 `"none"`）；
 * - `TSchema` 使用 Zod v4 标准的 `z.ZodType`，校验该后端专属选项；
 * - 插件包只需结构化满足本接口，无需反向依赖宿主 `src/`。
 */
export interface HorizonCommentPlugin<
  TName extends string = string,
  TSchema extends z.ZodType = z.ZodType,
> {
  readonly name: TName;
  readonly optionsSchema: TSchema;
  /**
   * 仅当 `comments.provider === name` 时由 `virtual:horizon/comments-runtime` 静态引入的客户端入口包路径
   * （例如 "@horizon/comments-artalk/client"），须导出 `mount(container, options, context)`。
   */
  readonly clientEntry?: string;
  /** 仅在插件激活时按需注入的样式模块路径（可留空，由 clientEntry 内部直接 import） */
  readonly styles?: readonly string[];
  /** 仅在插件激活时注册到 @horizon/astro-site-guard CDN 校验表的资产 */
  readonly cdnAssets?: Readonly<Record<string, CommentCdnAsset>>;
  /**
   * 将校验后的选项过滤为允许序列化进入浏览器客户端的公开子集；
   * 省略时默认透传 `optionsSchema.parse(...)` 的输出。
   * 使用方法签名以保持参数位置双向协变，使具体插件可赋值给 `HorizonCommentPlugin`。
   */
  serializeClientOptions?(parsed: z.output<TSchema>): Record<string, unknown>;
}

/** 禁止插件名称占用内置保留字 `"none"` */
export type ValidCommentPluginName<TName extends string> = TName extends "none"
  ? never
  : TName;

/** 定义评论插件的强类型工厂，利用 `const` 泛型自动锁定 `name` 字面量类型 */
export function defineCommentPlugin<
  const TName extends string,
  TSchema extends z.ZodType,
>(
  plugin: HorizonCommentPlugin<ValidCommentPluginName<TName>, TSchema>,
): HorizonCommentPlugin<ValidCommentPluginName<TName>, TSchema> {
  return plugin;
}

/**
 * 根据已注册插件元组 `TPlugins`，动态推导 `comments` 字段的精确判别联合类型：
 * - `TPlugins = readonly []` → 仅允许 `{ readonly provider: "none" }`
 * - `TPlugins = readonly [ArtalkPlugin]` → `{ provider: "none" } | ({ provider: "artalk" } & ArtalkInput)`
 * - `TPlugins = readonly [ArtalkPlugin, GiscusPlugin]` → 三路精确判别联合，禁止跨插件混写字段
 */
export type InferCommentsConfig<
  TPlugins extends readonly HorizonCommentPlugin[],
> =
  | { readonly provider: "none" }
  | {
      [K in keyof TPlugins]: TPlugins[K] extends HorizonCommentPlugin<
        infer TName,
        infer TSchema
      >
        ? { readonly provider: TName } & z.input<TSchema>
        : never;
    }[number];

/** 解析后的运行时评论配置（供 Astro Integration 与布局读取） */
export type ResolvedCommentsConfig<
  TPlugins extends readonly HorizonCommentPlugin[] =
    readonly HorizonCommentPlugin[],
> =
  | { readonly provider: "none" }
  | {
      [K in keyof TPlugins]: TPlugins[K] extends HorizonCommentPlugin<
        infer TName,
        infer TSchema
      >
        ? { readonly provider: TName } & z.output<TSchema>
        : never;
    }[number];
