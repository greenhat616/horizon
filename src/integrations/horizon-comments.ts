/**
 * horizon-comments.ts — Astro integration for Horizon's pluggable comment architecture.
 *
 * Responsibilities:
 *   1. Validate `config.comments` against the matching registered plugin's Zod
 *      schema (`optionsSchema.parse(...)`) during config bootstrap / `astro:config:setup`.
 *   2. Provide Vite virtual module `virtual:horizon/comments-runtime`:
 *      - When `provider === "none"`, emits a zero-dependency no-op module so
 *        Vite's module graph never touches any comment backend JS or CSS.
 *      - When a plugin is active, statically imports its `clientEntry` (and
 *        optional `styles`) and binds validated client options into `mountComments`.
 *   3. Expose `resolveHorizonComments()` so `astro.config.ts` can merge only
 *      the active plugin's `cdnAssets` into `@horizon/astro-site-guard`.
 */

import type { AstroIntegration } from "astro";
import type {
  CommentCdnAsset,
  HorizonCommentPlugin,
} from "../lib/comments/types.ts";
import type { HorizonConfigWithComments } from "../lib/horizon-config.ts";

const VIRTUAL_ID = "virtual:horizon/comments-runtime";
const RESOLVED_ID = `\0${VIRTUAL_ID}`;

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
      throw new Error(
        `[horizon-comments] Comment plugin name "none" is reserved.`,
      );
    }
    if (seenNames.has(plugin.name)) {
      throw new Error(
        `[horizon-comments] Duplicate comment plugin name "${plugin.name}".`,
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
      `[horizon-comments] Comment provider "${comments.provider}" is not registered in \`commentPlugins\` (registered: ${available}).`,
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

/** Astro integration registering `virtual:horizon/comments-runtime`. */
export function horizonComments<
  TPlugins extends readonly HorizonCommentPlugin[],
>(config: HorizonConfigWithComments<TPlugins>): AstroIntegration {
  return {
    name: "horizon-comments",
    hooks: {
      "astro:config:setup": ({ updateConfig, logger }) => {
        const resolved = resolveHorizonComments(config);

        if (resolved.plugin) {
          logger.info(`Comment backend enabled: "${resolved.provider}".`);
        } else {
          logger.info('Comments disabled (provider: "none").');
        }

        updateConfig({
          vite: {
            plugins: [
              {
                name: "horizon-comments-virtual",
                resolveId(id) {
                  if (id === VIRTUAL_ID) return RESOLVED_ID;
                  return undefined;
                },
                load(id) {
                  if (id !== RESOLVED_ID) return undefined;

                  if (!resolved.plugin?.clientEntry) {
                    return [
                      `export const commentsProvider = ${JSON.stringify(resolved.provider)};`,
                      `export function mountComments() {}`,
                    ].join("\n");
                  }

                  const clientOptions = resolved.plugin.serializeClientOptions
                    ? resolved.plugin.serializeClientOptions(
                        resolved.parsedOptions,
                      )
                    : resolved.parsedOptions;

                  const styleImports = (resolved.plugin.styles ?? []).map(
                    (stylePath) => `import ${JSON.stringify(stylePath)};`,
                  );

                  return [
                    ...styleImports,
                    `import { mount } from ${JSON.stringify(resolved.plugin.clientEntry)};`,
                    `export const commentsProvider = ${JSON.stringify(resolved.provider)};`,
                    `const OPTIONS = ${JSON.stringify(clientOptions)};`,
                    `export function mountComments(container, context) { return mount(container, OPTIONS, context); }`,
                  ].join("\n");
                },
              },
            ],
          },
        });
      },
    },
  };
}

export default horizonComments;
