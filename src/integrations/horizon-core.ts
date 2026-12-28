/**
 * horizon-core.ts — Core Astro integration for Horizon's normalized site config
 * and pluggable comment architecture.
 *
 * Provides two Vite virtual modules:
 *   1. `virtual:horizon/config` — read-only Zod-validated `horizonConfig` plus
 *      `withBase()` / `stripBase()` helpers bound to `site.base`.
 *   2. `virtual:horizon/comments-runtime` — zero-dependency no-op when
 *      `provider === "none"`, or static import of the active comment plugin's
 *      `clientEntry` with validated options and localized `CommentMountContext`.
 */

import type { AstroIntegration } from "astro";
import type {
  CommentCdnAsset,
  HorizonCommentPlugin,
} from "../lib/comments/types.ts";
import {
  resolveHorizonConfig,
  type HorizonConfigWithComments,
  type ResolvedHorizonConfig,
} from "../lib/horizon-config.ts";
import { buildCommentMountContext } from "../lib/i18n/index.ts";

const CONFIG_VIRTUAL_ID = "virtual:horizon/config";
const CONFIG_RESOLVED_ID = `\0${CONFIG_VIRTUAL_ID}`;

const COMMENTS_VIRTUAL_ID = "virtual:horizon/comments-runtime";
const COMMENTS_RESOLVED_ID = `\0${COMMENTS_VIRTUAL_ID}`;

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
 * Throws immediately on reserved plugin names, unknown providers, or invalid
 * plugin options (e.g. malformed Artalk server URL).
 */
export function resolveHorizonComments<
  TPlugins extends readonly HorizonCommentPlugin[],
>(config: HorizonConfigWithComments<TPlugins>): ResolvedHorizonComments {
  const plugins = config.commentPlugins ?? [];
  const seenNames = new Set<string>();

  for (const plugin of plugins) {
    if (plugin.name === "none") {
      throw new Error(`[horizon-core] Comment plugin name "none" is reserved.`);
    }
    if (seenNames.has(plugin.name)) {
      throw new Error(
        `[horizon-core] Duplicate comment plugin name "${plugin.name}".`,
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
      `[horizon-core] Comment provider "${comments.provider}" is not registered in \`commentPlugins\` (registered: ${available}).`,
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

/** Astro integration registering `virtual:horizon/config` and `virtual:horizon/comments-runtime`. */
export function horizonCore<TPlugins extends readonly HorizonCommentPlugin[]>(
  config: HorizonConfigWithComments<TPlugins>,
): AstroIntegration {
  return {
    name: "horizon-core",
    hooks: {
      "astro:config:setup": ({ updateConfig, logger }) => {
        const resolvedConfig = resolveHorizonConfig(config);
        const resolvedComments = resolveHorizonComments(config);
        const defaultCommentContext = buildCommentMountContext(
          resolvedConfig.site.lang,
          resolvedConfig.theme.i18nOverrides,
        );

        logger.info(
          `Site config loaded: "${resolvedConfig.site.title}" (lang=${resolvedConfig.site.lang}, tz=${resolvedConfig.site.timeZone}, base=${resolvedConfig.site.base}).`,
        );

        if (resolvedComments.plugin) {
          logger.info(
            `Comment backend enabled: "${resolvedComments.provider}".`,
          );
        } else {
          logger.info('Comments disabled (provider: "none").');
        }

        updateConfig({
          vite: {
            plugins: [
              {
                name: "horizon-core-virtual",
                resolveId(id) {
                  if (id === CONFIG_VIRTUAL_ID) return CONFIG_RESOLVED_ID;
                  if (id === COMMENTS_VIRTUAL_ID) return COMMENTS_RESOLVED_ID;
                  return undefined;
                },
                load(id) {
                  if (id === CONFIG_RESOLVED_ID) {
                    return buildConfigModuleSource(resolvedConfig);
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

                    const styleImports = (
                      resolvedComments.plugin.styles ?? []
                    ).map(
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
              },
            ],
          },
        });
      },
    },
  };
}

export default horizonCore;
