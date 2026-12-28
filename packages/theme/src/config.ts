import { z } from "astro/zod";
import type {
  HorizonCommentPlugin,
  InferCommentsConfig,
} from "./comments-types.ts";

export {
  defineCommentPlugin,
  type CommentCdnAsset,
  type CommentMountContext,
  type HorizonCommentPlugin,
  type InferCommentsConfig,
  type ResolvedCommentsConfig,
  type ValidCommentPluginName,
} from "./comments-types.ts";

// ─── Idempotent native .env loader ──────────────────────────────────────────

let envLoaded = false;

/**
 * Load local `.env` once via Node's native `process.loadEnvFile()`.
 * A missing `.env` (CI or zero-config build) is ignored; parse/permission
 * errors are rethrown.
 */
export function loadLocalEnv(): void {
  if (envLoaded) return;
  envLoaded = true;

  try {
    process.loadEnvFile();
  } catch (error) {
    // `error` is typed `unknown` in catch clauses; narrow before reading `.code`.
    if (
      error instanceof Error &&
      (error as NodeJS.ErrnoException).code !== "ENOENT"
    ) {
      throw error;
    }
  }
}

// ─── Config types ───────────────────────────────────────────────────────────

export interface HorizonNavItem {
  readonly url: string;
  readonly name: string;
  readonly weight: number;
}

export type HorizonLicensePreset =
  | "cc-by-nc-sa-4.0"
  | "cc-by-4.0"
  | "mit"
  | { readonly name: string; readonly url: string };

/** Overridable built-in theme components (Component Shadowing slots). */
export const HORIZON_COMPONENT_SLOTS = [
  "HeadMeta",
  "MobileHeader",
  "MobileDrawer",
  "SidebarNav",
  "ExtraBar",
  "Footer",
  "SiteAttribution",
  "PostCard",
  "PostMeta",
  "PostPager",
  "TableOfContents",
  "OutdatedNotice",
  "CCLicense",
  "Comments",
  "FriendsGrid",
  "DraftBadge",
  "DarkModeToggle",
] as const;

export type HorizonComponentSlot = (typeof HORIZON_COMPONENT_SLOTS)[number];

export type HorizonComponentsConfig = Partial<
  Record<HorizonComponentSlot, string>
>;

export interface HorizonCssDtsConfig {
  readonly roots?: readonly string[];
  readonly failOnDrift?: boolean;
}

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
  nav: ReadonlyArray<HorizonNavItem>;
  theme?: {
    accent?: { readonly light?: string; readonly dark?: string };
    fonts?: {
      readonly preset?: "system" | "yecdn" | "google";
      readonly stylesheets?: readonly string[];
    };
    customCss?: readonly string[];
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
    preset?: HorizonLicensePreset;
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
    cssDts?: boolean | HorizonCssDtsConfig;
  };
  assets?: {
    requireSri?: boolean;
    sriAllowlist?: readonly (string | RegExp)[];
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
  /**
   * Component Shadowing: replace any built-in theme component with a local
   * Astro component path resolved relative to the project root.
   */
  components?: HorizonComponentsConfig;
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

// ─── Base path normalization helpers ─────────────────────────────────────────

const EXTERNAL_URL_RE = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i;

/** Normalize a configured base path so it always starts and ends with `/`. */
export function normalizeBase(base?: string): string {
  const trimmed = (base ?? "/").trim();
  if (!trimmed || trimmed === "/") return "/";
  const core = trimmed.replace(/^\/+|\/+$/g, "");
  return core ? `/${core}/` : "/";
}

/** Prefix an internal root-relative path with `base`; external URLs pass through unchanged. */
export function withBase(path: string, base = "/"): string {
  if (!path || EXTERNAL_URL_RE.test(path)) return path;
  const normalizedBase = normalizeBase(base);
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  if (normalizedBase === "/") return normalizedPath;
  if (
    normalizedPath === normalizedBase.slice(0, -1) ||
    normalizedPath.startsWith(normalizedBase)
  ) {
    return normalizedPath;
  }
  return `${normalizedBase.slice(0, -1)}${normalizedPath}`;
}

/** Strip a configured `base` prefix from a request pathname, returning a root-relative path. */
export function stripBase(pathname: string, base = "/"): string {
  const normalizedBase = normalizeBase(base);
  const normalizedPath = pathname.startsWith("/") ? pathname : `/${pathname}`;
  if (normalizedBase === "/") return normalizedPath;
  const baseNoTrail = normalizedBase.slice(0, -1);
  if (normalizedPath === baseNoTrail || normalizedPath === normalizedBase) {
    return "/";
  }
  if (normalizedPath.startsWith(normalizedBase)) {
    return `/${normalizedPath.slice(normalizedBase.length)}`;
  }
  return normalizedPath;
}

// ─── Zod v4 validation & normalized public config ────────────────────────────

const httpUrlSchema = z
  .url()
  .refine((u) => u.startsWith("https://") || u.startsWith("http://"), {
    error: "URL must use the http:// or https:// protocol.",
  });

const timeZoneSchema = z.string().refine(
  (tz) => {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  },
  { error: "Must be a valid IANA time zone (e.g. Asia/Shanghai, UTC)." },
);

const licensePresetSchema = z.union([
  z.literal("cc-by-nc-sa-4.0"),
  z.literal("cc-by-4.0"),
  z.literal("mit"),
  z.object({
    name: z.string().min(1),
    url: httpUrlSchema,
  }),
]);

const cssColorSchema = z
  .string()
  .trim()
  .min(1)
  .refine((v) => !/[{};<>]/.test(v), {
    error: "Theme accent color must be a plain CSS color value.",
  });

const beianEntrySchema = z.object({
  text: z.string().min(1),
  url: httpUrlSchema.optional(),
});

export const horizonBaseConfigSchema = z.object({
  site: z.object({
    title: z.string().min(1),
    subtitle: z.string().default(""),
    description: z.string(),
    url: httpUrlSchema.transform((u) => u.replace(/\/+$/, "")),
    base: z.string().optional().transform(normalizeBase),
    lang: z.enum(["zh-CN", "en"]).default("zh-CN"),
    timeZone: timeZoneSchema.default("Asia/Shanghai"),
    author: z.string().default(""),
    favicon: z.string().min(1).default("/favicon.svg"),
    ogImage: z.string().min(1).optional(),
  }),
  nav: z
    .array(
      z.object({
        url: z.string().min(1),
        name: z.string().min(1),
        weight: z.number(),
      }),
    )
    .transform((items) => [...items].sort((a, b) => a.weight - b.weight)),
  theme: z
    .object({
      accent: z
        .object({
          light: cssColorSchema.optional(),
          dark: cssColorSchema.optional(),
        })
        .optional(),
      fonts: z
        .object({
          preset: z.enum(["system", "yecdn", "google"]).default("system"),
          stylesheets: z.array(httpUrlSchema).default([]),
        })
        .default({ preset: "system", stylesheets: [] }),
      customCss: z.array(z.string().min(1)).default([]),
      pageSize: z.number().int().min(1).default(10),
      toc: z
        .object({
          minDepth: z.number().int().min(1).max(6).default(1),
          maxDepth: z.number().int().min(1).max(6).default(4),
        })
        .default({ minDepth: 1, maxDepth: 4 }),
      outdatedNotice: z
        .object({
          enabled: z.boolean().default(true),
          months: z.number().int().min(1).default(6),
        })
        .default({ enabled: true, months: 6 }),
      imageViewer: z.boolean().default(true),
      storageKey: z.string().min(1).default("horizon-theme"),
      i18nOverrides: z.record(z.string(), z.string()).default({}),
    })
    .default({
      fonts: { preset: "system", stylesheets: [] },
      customCss: [],
      pageSize: 10,
      toc: { minDepth: 1, maxDepth: 4 },
      outdatedNotice: { enabled: true, months: 6 },
      imageViewer: true,
      storageKey: "horizon-theme",
      i18nOverrides: {},
    }),
  footer: z
    .object({
      copyright: z.string().default(""),
      icp: beianEntrySchema.optional(),
      policeBeian: beianEntrySchema.optional(),
      showThemeCredit: z.boolean().default(true),
    })
    .default({
      copyright: "",
      showThemeCredit: true,
    }),
  license: z
    .object({
      enabled: z.boolean().default(true),
      preset: licensePresetSchema.default("cc-by-nc-sa-4.0"),
      showCopywritingGuide: z.boolean().default(false),
    })
    .default({
      enabled: true,
      preset: "cc-by-nc-sa-4.0",
      showCopywritingGuide: false,
    }),
  friends: z
    .object({
      enabled: z.boolean().default(true),
      defaultAvatar: z.string().min(1).default("/images/default-avatar.svg"),
      gravatarHost: z.string().min(1).default("www.gravatar.com"),
      shuffle: z.boolean().default(false),
      sitemap: z.boolean().default(false),
    })
    .default({
      enabled: true,
      defaultAvatar: "/images/default-avatar.svg",
      gravatarHost: "www.gravatar.com",
      shuffle: false,
      sitemap: false,
    }),
  features: z
    .object({
      rss: z
        .object({
          enabled: z.boolean().default(true),
          fullContent: z.boolean().default(true),
        })
        .default({ enabled: true, fullContent: true }),
      latex: z.boolean().default(true),
      hugoCompat: z.boolean().default(false),
    })
    .default({
      rss: { enabled: true, fullContent: true },
      latex: true,
      hugoCompat: false,
    }),
});

export interface ResolvedHorizonConfig {
  readonly site: {
    readonly title: string;
    readonly subtitle: string;
    readonly description: string;
    readonly url: string;
    readonly base: string;
    readonly lang: "zh-CN" | "en";
    readonly timeZone: string;
    readonly author: string;
    readonly favicon: string;
    readonly ogImage?: string;
  };
  readonly nav: ReadonlyArray<HorizonNavItem>;
  readonly theme: {
    readonly accent?: { readonly light?: string; readonly dark?: string };
    readonly fonts: {
      readonly preset: "system" | "yecdn" | "google";
      readonly stylesheets: ReadonlyArray<string>;
    };
    readonly customCss: ReadonlyArray<string>;
    readonly pageSize: number;
    readonly toc: { readonly minDepth: number; readonly maxDepth: number };
    readonly outdatedNotice: {
      readonly enabled: boolean;
      readonly months: number;
    };
    readonly imageViewer: boolean;
    readonly storageKey: string;
    readonly i18nOverrides: Readonly<Record<string, string>>;
  };
  readonly footer: {
    readonly copyright: string;
    readonly icp?: { readonly text: string; readonly url?: string };
    readonly policeBeian?: { readonly text: string; readonly url?: string };
    readonly showThemeCredit: boolean;
  };
  readonly license: {
    readonly enabled: boolean;
    readonly preset: HorizonLicensePreset;
    readonly showCopywritingGuide: boolean;
  };
  readonly friends: {
    readonly enabled: boolean;
    readonly defaultAvatar: string;
    readonly gravatarHost: string;
    readonly shuffle: boolean;
    readonly sitemap: boolean;
  };
  readonly features: {
    readonly rss: { readonly enabled: boolean; readonly fullContent: boolean };
    readonly latex: boolean;
    readonly hugoCompat: boolean;
  };
}

/** Validate and fill defaults for the public portion of `horizon.config.ts`. */
export function resolveHorizonConfig(
  config: HorizonBaseConfigInput,
): ResolvedHorizonConfig {
  return horizonBaseConfigSchema.parse(config);
}
