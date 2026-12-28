/**
 * @horizon/theme — Core Astro 7 theme integration for Horizon.
 *
 * Aggregates:
 *   - `@horizon/astro-css-dts` (optional, enabled by default)
 *   - `@horizon/astro-markdown` (registered before `@astrojs/mdx`)
 *   - `@horizon/astro-site-guard` (URL manifest parity + CDN/SRI scanner)
 *   - `@astrojs/sitemap` (exact pathname exclusion)
 *   - `@astrojs/mdx`
 *   - `@tailwindcss/vite` (Tailwind v4)
 *   - Vite virtual modules: `virtual:horizon/{config,i18n,comments-runtime,user-css,components/*}`
 *   - Standard injected routes (`/`, `/posts/`, `/posts/page/[page]`, `/posts/[...id]`,
 *     `/categories/`, `/categories/[category]`, `/tags/`, `/tags/[tag]`,
 *     `/friends/`, `/index.xml`, `/404`, `/[...page]`)
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AstroIntegration } from "astro";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import cssModuleDts from "@horizon/astro-css-dts";
import horizonMarkdown from "@horizon/astro-markdown";
import siteGuard from "@horizon/astro-site-guard";
import type {
  CommentCdnAsset,
  HorizonCommentPlugin,
} from "./comments-types.ts";
import {
  HORIZON_COMPONENT_SLOTS,
  resolveHorizonConfig,
  type HorizonComponentSlot,
  type HorizonConfigWithComments,
  type ResolvedHorizonConfig,
} from "./config.ts";
import { buildCommentMountContext, createTranslator } from "./i18n/index.ts";
import { BANNED_CDN, CDN } from "./internal/cdn.ts";
import {
  buildSitemapExcludeSet,
  shouldIncludeInSitemap,
} from "./internal/sitemap-exclude.ts";

export { defineHorizonConfig, resolveHorizonConfig } from "./config.ts";

const CONFIG_VIRTUAL_ID = "virtual:horizon/config";
const CONFIG_RESOLVED_ID = `\0${CONFIG_VIRTUAL_ID}`;

const I18N_VIRTUAL_ID = "virtual:horizon/i18n";
const I18N_RESOLVED_ID = `\0${I18N_VIRTUAL_ID}`;

const COMMENTS_VIRTUAL_ID = "virtual:horizon/comments-runtime";
const COMMENTS_RESOLVED_ID = `\0${COMMENTS_VIRTUAL_ID}`;

const USER_CSS_VIRTUAL_ID = "virtual:horizon/user-css";
const USER_CSS_RESOLVED_ID = `\0${USER_CSS_VIRTUAL_ID}`;

const COMPONENT_VIRTUAL_PREFIX = "virtual:horizon/components/";
const COMPONENT_SLOT_SET: ReadonlySet<string> = new Set(
  HORIZON_COMPONENT_SLOTS,
);

export interface ResolvedHorizonComments {
  readonly provider: string;
  readonly plugin: HorizonCommentPlugin | null;
  /**
   * Output of the active plugin's `optionsSchema.parse(...)` (or `null` when
   * `provider === "none"`). Typed `unknown` because each plugin defines its
   * own Zod schema output shape.
   */
  readonly parsedOptions: unknown;
  readonly cdnAssets: Readonly<Record<string, CommentCdnAsset>>;
}

/**
 * Resolve and validate the active comment plugin from `horizon.config.ts`.
 */
export function resolveHorizonComments<
  TPlugins extends readonly HorizonCommentPlugin[],
>(config: HorizonConfigWithComments<TPlugins>): ResolvedHorizonComments {
  const plugins = config.commentPlugins ?? [];
  const seenNames = new Set<string>();

  for (const plugin of plugins) {
    if (plugin.name === "none") {
      throw new Error(
        `[@horizon/theme] Comment plugin name "none" is reserved.`,
      );
    }
    if (seenNames.has(plugin.name)) {
      throw new Error(
        `[@horizon/theme] Duplicate comment plugin name "${plugin.name}".`,
      );
    }
    seenNames.add(plugin.name);
  }

  const comments = config.comments ?? { provider: "none" as const };
  if (comments.provider === "none") {
    return {
      provider: "none",
      plugin: null,
      parsedOptions: null,
      cdnAssets: {},
    };
  }

  const activePlugin = plugins.find((p) => p.name === comments.provider);
  if (!activePlugin) {
    const available =
      plugins.length > 0
        ? plugins.map((p) => `"${p.name}"`).join(", ")
        : "none";
    throw new Error(
      `[@horizon/theme] Comment provider "${comments.provider}" is not registered in \`commentPlugins\` (registered: ${available}).`,
    );
  }

  const { provider: _provider, ...rawOptions } = comments as Record<
    string,
    unknown
  >;
  void _provider;

  const parsedOptions: unknown = activePlugin.optionsSchema.parse(rawOptions);
  return {
    provider: activePlugin.name,
    plugin: activePlugin,
    parsedOptions,
    cdnAssets: activePlugin.cdnAssets ?? {},
  };
}

function toPosixPath(filePath: string): string {
  return filePath.replaceAll("\\", "/");
}

function resolvePackageFile(relativePath: string): string {
  return toPosixPath(fileURLToPath(new URL(relativePath, import.meta.url)));
}

function buildConfigModuleSource(resolved: ResolvedHorizonConfig): string {
  const baseLiteral = JSON.stringify(resolved.site.base);
  return [
    `export const horizonConfig = ${JSON.stringify(resolved)};`,
    `const BASE = ${baseLiteral};`,
    `const EXTERNAL_RE = /^(?:[a-z][a-z0-9+.-]*:|\\/\\/|#)/i;`,
    `export function withBase(path) {`,
    `  if (!path || EXTERNAL_RE.test(path)) return path;`,
    `  const p = path.startsWith("/") ? path : "/" + path;`,
    `  if (BASE === "/") return p;`,
    `  const baseNoTrail = BASE.slice(0, -1);`,
    `  if (p === baseNoTrail || p.startsWith(BASE)) return p;`,
    `  return baseNoTrail + p;`,
    `}`,
    `export function stripBase(pathname) {`,
    `  const p = pathname.startsWith("/") ? pathname : "/" + pathname;`,
    `  if (BASE === "/") return p;`,
    `  const baseNoTrail = BASE.slice(0, -1);`,
    `  if (p === baseNoTrail || p === BASE) return "/";`,
    `  if (p.startsWith(BASE)) return "/" + p.slice(BASE.length);`,
    `  return p;`,
    `}`,
    `export default horizonConfig;`,
  ].join("\n");
}

function buildI18nModuleSource(resolved: ResolvedHorizonConfig): string {
  const i18nEntry = resolvePackageFile("./i18n.mjs");
  return [
    `import { createTranslator, formatReadingTimeForLocale } from ${JSON.stringify(i18nEntry)};`,
    `export const lang = ${JSON.stringify(resolved.site.lang)};`,
    `export const overrides = ${JSON.stringify(resolved.theme.i18nOverrides)};`,
    `export const t = createTranslator(lang, overrides);`,
    `export function formatReadingTime(readSeconds) { return formatReadingTimeForLocale(readSeconds, lang, overrides); }`,
    `export default t;`,
  ].join("\n");
}

function buildSriAllowlist(
  resolved: ResolvedHorizonConfig,
  extra: readonly (string | RegExp)[] = [],
): (string | RegExp)[] {
  const allowlist: (string | RegExp)[] = [...extra];
  const fontPreset = resolved.theme.fonts.preset;
  if (
    fontPreset === "yecdn" ||
    resolved.theme.fonts.stylesheets.some((u) =>
      u.startsWith("https://fonts.yecdn.com/"),
    )
  ) {
    allowlist.push(/^https:\/\/fonts\.yecdn\.com\//);
  }
  if (
    fontPreset === "google" ||
    resolved.theme.fonts.stylesheets.some((u) =>
      u.startsWith("https://fonts.googleapis.com/"),
    )
  ) {
    allowlist.push(/^https:\/\/fonts\.googleapis\.com\//);
  }
  for (const sheetUrl of resolved.theme.fonts.stylesheets) {
    if (
      !sheetUrl.startsWith("https://fonts.yecdn.com/") &&
      !sheetUrl.startsWith("https://fonts.googleapis.com/")
    ) {
      allowlist.push(sheetUrl);
    }
  }
  return allowlist;
}

function buildInjectedTypesDts(): string {
  const componentDeclarations = HORIZON_COMPONENT_SLOTS.map(
    (slot) =>
      `declare module "virtual:horizon/components/${slot}" {\n  export { default } from "@horizon/theme/components/${slot}.astro";\n}`,
  ).join("\n");

  return [
    `declare module "virtual:horizon/config" {`,
    `  export const horizonConfig: import("@horizon/theme/config").ResolvedHorizonConfig;`,
    `  export function withBase(path: string): string;`,
    `  export function stripBase(pathname: string): string;`,
    `  export default horizonConfig;`,
    `}`,
    ``,
    `declare module "virtual:horizon/i18n" {`,
    `  export const lang: import("@horizon/theme/i18n").SupportedLocale;`,
    `  export const overrides: Readonly<Record<string, string>>;`,
    `  export const t: import("@horizon/theme/i18n").Translator;`,
    `  export function formatReadingTime(readSeconds: number): string;`,
    `  export default t;`,
    `}`,
    ``,
    `declare module "virtual:horizon/comments-runtime" {`,
    `  export const commentsProvider: string;`,
    `  export function mountComments(`,
    `    container: HTMLElement,`,
    `    context?: import("@horizon/theme/config").CommentMountContext,`,
    `  ): void;`,
    `}`,
    ``,
    `declare module "virtual:horizon/user-css" {}`,
    ``,
    componentDeclarations,
    ``,
  ].join("\n");
}

/**
 * Complete Horizon Astro 7 theme integration.
 *
 * ```ts
 * // astro.config.ts
 * import { defineConfig } from "astro/config";
 * import horizonTheme from "@horizon/theme";
 * import horizonConfig from "./horizon.config";
 *
 * export default defineConfig({
 *   integrations: [horizonTheme(horizonConfig)],
 * });
 * ```
 */
export function horizonTheme<TPlugins extends readonly HorizonCommentPlugin[]>(
  config: HorizonConfigWithComments<TPlugins>,
): AstroIntegration {
  return {
    name: "@horizon/theme",
    hooks: {
      "astro:config:setup": ({
        config: astroConfig,
        updateConfig,
        injectRoute,
        logger,
      }) => {
        const resolvedConfig = resolveHorizonConfig(config);
        const resolvedComments = resolveHorizonComments(config);
        const projectRoot = fileURLToPath(astroConfig.root);
        const t = createTranslator(
          resolvedConfig.site.lang,
          resolvedConfig.theme.i18nOverrides,
        );
        const defaultCommentContext = buildCommentMountContext(
          resolvedConfig.site.lang,
          resolvedConfig.theme.i18nOverrides,
        );

        const componentOverrides = config.components ?? {};
        for (const key of Object.keys(componentOverrides)) {
          if (!COMPONENT_SLOT_SET.has(key)) {
            throw new Error(
              `[@horizon/theme] Unknown component override slot "${key}". Allowed slots: ${HORIZON_COMPONENT_SLOTS.join(", ")}.`,
            );
          }
        }

        logger.info(
          `Loaded "${resolvedConfig.site.title}" (lang=${resolvedConfig.site.lang}, tz=${resolvedConfig.site.timeZone}, base=${resolvedConfig.site.base}).`,
        );

        if (resolvedComments.plugin) {
          logger.info(
            `Comment backend enabled: "${resolvedComments.provider}".`,
          );
        } else {
          logger.info('Comments disabled (provider: "none").');
        }

        const sitemapExcludeSet = buildSitemapExcludeSet(
          resolvedConfig,
          path.join(projectRoot, "src", "content"),
        );
        const sriAllowlist = buildSriAllowlist(
          resolvedConfig,
          config.assets?.sriAllowlist,
        );

        const hasMdx = astroConfig.integrations.some(
          (i) => i.name === "@astrojs/mdx",
        );
        const hasSitemap = astroConfig.integrations.some(
          (i) => i.name === "@astrojs/sitemap",
        );

        const cssDtsOption = config.features?.cssDts ?? true;
        const urlManifestOption = config.guard?.urlManifest ?? false;

        const childIntegrations: AstroIntegration[] = [];

        if (cssDtsOption !== false) {
          const cssDtsOpts = cssDtsOption === true ? {} : cssDtsOption;
          childIntegrations.push(
            cssModuleDts({
              roots: cssDtsOpts.roots ? [...cssDtsOpts.roots] : ["src"],
              failOnDrift: cssDtsOpts.failOnDrift ?? Boolean(process.env.CI),
            }),
          );
        }

        // Register horizonMarkdown before mdx() so MDX inherits the assembled
        // remark/rehype/Shiki pipeline cleanly via `astro:config:setup`.
        childIntegrations.push(
          horizonMarkdown({
            codeCard: {
              lineNumbers: true,
              terminal: true,
              codeGroup: true,
              injectCopyScript: true,
              copyLabel: t("codeCard.copy"),
              commandsCopyLabel: t("codeCard.copyCommandsOnly"),
              commandsCopyTitle: t("codeCard.copyCommandsTitle"),
              copiedLabel: t("codeCard.copied"),
            },
            tableWrap: {
              className: "hz-table-scroll",
            },
            shiki: {
              themes: {
                light: "github-light",
                dark: "monokai",
              },
              defaultColor: "light",
              langAlias: {
                HTML: "html",
                PHP: "php",
                JavaScript: "js",
                conf: "ini",
              },
            },
            readingTime: {
              wordsPerMinute: 220,
              cjkMode: "hugo",
            },
            modifiedTime: {
              skipWhenFrontmatterHas: ["lastmod", "updated"],
            },
            footnoteRefs: {
              className: "footnote-ref",
            },
            directives: {
              enabled: true,
              ruby: true,
            },
            hugoCompat: resolvedConfig.features.hugoCompat,
          }),
        );

        childIntegrations.push(
          siteGuard({
            urlManifest:
              urlManifestOption === false
                ? false
                : {
                    file: urlManifestOption.file ?? "./url-manifest.json",
                    exclude: urlManifestOption.exclude
                      ? [...urlManifestOption.exclude]
                      : [/^\/404/, /^\/workers\//],
                    onMissing: urlManifestOption.onMissing ?? "skip",
                    allowNewRoutes: urlManifestOption.allowNewRoutes,
                    mode: process.env.UPDATE_URL_MANIFEST ? "update" : "verify",
                  },
            cdn: {
              assets: { ...CDN, ...resolvedComments.cdnAssets },
              bannedHosts: [...BANNED_CDN],
              scanBuiltHtml: true,
              requireSri: config.assets?.requireSri ?? true,
              sriAllowlist,
              injectFallbackScript: true,
            },
          }),
        );

        if (!hasSitemap) {
          childIntegrations.push(
            sitemap({
              filter: (page) =>
                shouldIncludeInSitemap(
                  page,
                  sitemapExcludeSet,
                  resolvedConfig.site.base,
                ),
            }),
          );
        }

        if (!hasMdx) {
          childIntegrations.push(mdx());
        }

        const horizonVirtualPlugin = {
          name: "horizon-theme-virtual",
          resolveId(id: string) {
            if (id === CONFIG_VIRTUAL_ID) return CONFIG_RESOLVED_ID;
            if (id === I18N_VIRTUAL_ID) return I18N_RESOLVED_ID;
            if (id === COMMENTS_VIRTUAL_ID) return COMMENTS_RESOLVED_ID;
            if (id === USER_CSS_VIRTUAL_ID) return USER_CSS_RESOLVED_ID;

            if (id.startsWith(COMPONENT_VIRTUAL_PREFIX)) {
              const slot = id.slice(
                COMPONENT_VIRTUAL_PREFIX.length,
              ) as HorizonComponentSlot;
              if (!COMPONENT_SLOT_SET.has(slot)) return undefined;

              const override = componentOverrides[slot];
              if (override) {
                if (
                  override.startsWith(".") ||
                  override.startsWith("/") ||
                  path.isAbsolute(override)
                ) {
                  return toPosixPath(path.resolve(projectRoot, override));
                }
                return override;
              }
              return resolvePackageFile(`../src/components/${slot}.astro`);
            }

            return undefined;
          },
          load(id: string) {
            if (id === CONFIG_RESOLVED_ID) {
              return buildConfigModuleSource(resolvedConfig);
            }

            if (id === I18N_RESOLVED_ID) {
              return buildI18nModuleSource(resolvedConfig);
            }

            if (id === USER_CSS_RESOLVED_ID) {
              if (resolvedConfig.theme.customCss.length === 0) {
                return "export {};";
              }
              return resolvedConfig.theme.customCss
                .map((cssPath) => {
                  const target =
                    cssPath.startsWith(".") ||
                    cssPath.startsWith("/") ||
                    path.isAbsolute(cssPath)
                      ? toPosixPath(path.resolve(projectRoot, cssPath))
                      : cssPath;
                  return `import ${JSON.stringify(target)};`;
                })
                .join("\n");
            }

            if (id === COMMENTS_RESOLVED_ID) {
              if (!resolvedComments.plugin?.clientEntry) {
                return [
                  `export const commentsProvider = ${JSON.stringify(resolvedComments.provider)};`,
                  `export function mountComments() {}`,
                ].join("\n");
              }

              const clientOptions = resolvedComments.plugin
                .serializeClientOptions
                ? resolvedComments.plugin.serializeClientOptions(
                    resolvedComments.parsedOptions,
                  )
                : resolvedComments.parsedOptions;

              const styleImports = (resolvedComments.plugin.styles ?? []).map(
                (stylePath) => `import ${JSON.stringify(stylePath)};`,
              );

              return [
                ...styleImports,
                `import { mount } from ${JSON.stringify(resolvedComments.plugin.clientEntry)};`,
                `export const commentsProvider = ${JSON.stringify(resolvedComments.provider)};`,
                `const OPTIONS = ${JSON.stringify(clientOptions)};`,
                `const DEFAULT_CONTEXT = ${JSON.stringify(defaultCommentContext)};`,
                `export function mountComments(container, context = DEFAULT_CONTEXT) { return mount(container, OPTIONS, context); }`,
              ].join("\n");
            }

            return undefined;
          },
        };

        updateConfig({
          output: "static",
          site: resolvedConfig.site.url,
          base:
            resolvedConfig.site.base !== "/"
              ? resolvedConfig.site.base
              : undefined,
          trailingSlash: "always",
          compressHTML: true,
          integrations: childIntegrations,
          vite: {
            plugins: [tailwindcss(), horizonVirtualPlugin],
          },
        });

        // Inject standard Horizon routes (host-agnostic entrypoints).
        const standardRoutes: Array<{ pattern: string; entrypoint: string }> = [
          {
            pattern: "/",
            entrypoint: resolvePackageFile("../src/routes/index.astro"),
          },
          {
            pattern: "/posts",
            entrypoint: resolvePackageFile("../src/routes/posts/index.astro"),
          },
          {
            pattern: "/posts/page/[page]",
            entrypoint: resolvePackageFile(
              "../src/routes/posts/page/[page].astro",
            ),
          },
          {
            pattern: "/posts/[...id]",
            entrypoint: resolvePackageFile("../src/routes/posts/[...id].astro"),
          },
          {
            pattern: "/categories",
            entrypoint: resolvePackageFile(
              "../src/routes/categories/index.astro",
            ),
          },
          {
            pattern: "/categories/[category]",
            entrypoint: resolvePackageFile(
              "../src/routes/categories/[category].astro",
            ),
          },
          {
            pattern: "/tags",
            entrypoint: resolvePackageFile("../src/routes/tags/index.astro"),
          },
          {
            pattern: "/tags/[tag]",
            entrypoint: resolvePackageFile("../src/routes/tags/[tag].astro"),
          },
          {
            pattern: "/404",
            entrypoint: resolvePackageFile("../src/routes/404.astro"),
          },
          {
            pattern: "/[...page]",
            entrypoint: resolvePackageFile("../src/routes/[...page].astro"),
          },
        ];

        if (resolvedConfig.friends.enabled) {
          standardRoutes.push({
            pattern: "/friends",
            entrypoint: resolvePackageFile("../src/routes/friends.astro"),
          });
        }

        if (resolvedConfig.features.rss.enabled) {
          standardRoutes.push({
            pattern: "/index.xml",
            entrypoint: resolvePackageFile("./routes/index.xml.mjs"),
          });
        }

        for (const route of standardRoutes) {
          injectRoute({
            pattern: route.pattern,
            entrypoint: route.entrypoint,
            prerender: true,
          });
        }
      },

      "astro:config:done": ({ injectTypes }) => {
        injectTypes({
          filename: "horizon-theme.d.ts",
          content: buildInjectedTypesDts(),
        });
      },
    },
  };
}

export default horizonTheme;
