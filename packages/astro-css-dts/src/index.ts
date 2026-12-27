/**
 * @horizon/astro-css-dts — Astro integration for automatic CSS Module `.d.ts` generation.
 *
 * Hooks into:
 *   - `astro:config:setup` → attaches a lightweight Vite plugin for dev/HMR sync
 *   - `astro:build:start`  → enforces drift gate when `failOnDrift: true` (recommended in CI),
 *                            or syncs declarations before compilation otherwise
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AstroIntegration } from "astro";
import {
  DEFAULT_CSS_MODULE_PATTERN,
  DEFAULT_IGNORE_DIRS,
  syncCssModuleDts,
  syncSingleCssModuleDts,
} from "./core.ts";

export {
  DEFAULT_CSS_MODULE_PATTERN,
  DEFAULT_IGNORE_DIRS,
  extractCssModuleExports,
  findCssModules,
  formatCssModuleDts,
  syncCssModuleDts,
  syncSingleCssModuleDts,
  type SyncOptions,
  type SyncResult,
} from "./core.ts";

export interface CssModuleDtsOptions {
  /** Relative root directories to scan for CSS Modules (default: ["src"]). */
  roots?: string[];
  /** Directory names to skip while recursing. */
  ignoreDirs?: string[];
  /** Filename matcher for CSS Modules (default: /\.module\.css$/). */
  pattern?: RegExp;
  /**
   * Fail `astro:build:start` if any `.d.ts` file is missing or out of date
   * instead of rewriting it on the fly (default: false).
   */
  failOnDrift?: boolean;
  /** Regenerate `.d.ts` on HMR edits during `astro dev` (default: true). */
  watch?: boolean;
}

export interface CssDtsVitePlugin {
  name: string;
  configResolved(config: { root: string }): void;
  buildStart(): void;
  handleHotUpdate(ctx: { file: string }): void;
}

/** Create the underlying Vite plugin (also usable standalone outside Astro). */
export function createViteCssDtsPlugin(
  options: CssModuleDtsOptions & { autoWriteOnBuildStart?: boolean } = {},
): CssDtsVitePlugin {
  const roots = options.roots ?? ["src"];
  const ignoreDirs = options.ignoreDirs ?? [...DEFAULT_IGNORE_DIRS];
  const pattern = options.pattern ?? DEFAULT_CSS_MODULE_PATTERN;
  const watch = options.watch ?? true;
  const autoWriteOnBuildStart = options.autoWriteOnBuildStart ?? true;

  let resolvedDirs = roots.map((r) => path.resolve(r));

  return {
    name: "horizon-astro-css-dts",
    configResolved(config) {
      resolvedDirs = roots.map((r) => path.resolve(config.root, r));
    },
    buildStart() {
      if (!autoWriteOnBuildStart) return;
      syncCssModuleDts(resolvedDirs, false, { ignoreDirs, pattern });
    },
    handleHotUpdate({ file }) {
      if (!watch) return;
      const normalized = path.resolve(file);
      if (
        pattern.test(normalized) &&
        resolvedDirs.some((dir) => normalized.startsWith(dir + path.sep))
      ) {
        syncSingleCssModuleDts(normalized, false);
      }
    },
  };
}

/** Astro integration that keeps `*.module.css.d.ts` files strictly in sync. */
export function cssModuleDts(
  options: CssModuleDtsOptions = {},
): AstroIntegration {
  const roots = options.roots ?? ["src"];
  const ignoreDirs = options.ignoreDirs ?? [...DEFAULT_IGNORE_DIRS];
  const pattern = options.pattern ?? DEFAULT_CSS_MODULE_PATTERN;
  const failOnDrift = options.failOnDrift ?? false;
  const watch = options.watch ?? true;

  let projectRoot = process.cwd();

  return {
    name: "@horizon/astro-css-dts",
    hooks: {
      "astro:config:setup": ({ config, command, updateConfig }) => {
        projectRoot = fileURLToPath(config.root);
        const vitePlugin = createViteCssDtsPlugin({
          roots,
          ignoreDirs,
          pattern,
          watch: command === "dev" && watch,
          // In `build` with `failOnDrift: true`, let `astro:build:start` fail
          // loudly instead of silently rewriting files inside Vite's buildStart.
          autoWriteOnBuildStart: command !== "build" || !failOnDrift,
        });

        updateConfig({
          vite: {
            plugins: [vitePlugin],
          },
        });
      },

      "astro:build:start": ({ logger }) => {
        const resolvedDirs = roots.map((r) => path.resolve(projectRoot, r));
        const { total, changed } = syncCssModuleDts(resolvedDirs, failOnDrift, {
          ignoreDirs,
          pattern,
        });

        if (failOnDrift && changed.length > 0) {
          const list = changed
            .map((file) => `  - ${path.relative(projectRoot, file)}`)
            .join("\n");
          throw new Error(
            `[@horizon/astro-css-dts] Stale or missing CSS Module type declarations:\n${list}\nRun \`pnpm css:types\` to regenerate.`,
          );
        }

        if (changed.length > 0) {
          logger.info(
            `Synced ${changed.length}/${total} CSS Module type declaration(s).`,
          );
        } else {
          logger.info(
            `CSS Module types up to date (${total} module(s) checked).`,
          );
        }
      },
    },
  };
}

export default cssModuleDts;
