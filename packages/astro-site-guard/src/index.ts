/**
 * @horizon/astro-site-guard — Zero-dependency Astro build guard integration.
 *
 * Unifies two build-time safety nets via official Astro lifecycle hooks:
 *   1. `urlManifest` — verifies (or refreshes) a route baseline against Astro's
 *      real built `pages[]` in `astro:build:done` (naturally excluding drafts).
 *   2. `cdn` — validates the CDN registry eagerly in `astro:config:setup`,
 *      optionally injects `window.__cdnfb` via `injectScript("head-inline")`,
 *      and scans every built HTML file under `dist/` in `astro:build:done`.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AstroIntegration } from "astro";
import {
  CDNFB_SCRIPT,
  scanBuiltHtmlForCdn,
  validateCdnRegistry,
  type CdnGuardOptions,
} from "./cdn.ts";
import {
  collectTrackedRoutes,
  diffManifestRoutes,
  readManifestRoutes,
  writeManifestRoutes,
  type UrlManifestOptions,
} from "./url-manifest.ts";

export {
  assertNoBannedCdnUrl,
  CDNFB_SCRIPT,
  computeSriHash,
  DEFAULT_BANNED_CDN,
  isBannedCdnUrl,
  isValidSriHash,
  matchBannedCdnHost,
  scanBuiltHtmlForCdn,
  validateCdnRegistry,
  type CdnAssetEntry,
  type CdnGuardOptions,
  type CdnScanSummary,
  type CdnViolation,
} from "./cdn.ts";

export {
  collectTrackedRoutes,
  diffManifestRoutes,
  normalizeRoutePath,
  readManifestRoutes,
  writeManifestRoutes,
  type UrlManifestDiff,
  type UrlManifestDocument,
  type UrlManifestOptions,
} from "./url-manifest.ts";

export interface SiteGuardOptions {
  /** Build-output URL parity guard (set to `false` to disable). */
  urlManifest?: UrlManifestOptions | false;
  /** External CDN host blacklist, SRI enforcement, and failover loader (set to `false` to disable). */
  cdn?: CdnGuardOptions | false;
}

/** Astro integration guarding URL parity and external CDN/SRI integrity. */
export function siteGuard(options: SiteGuardOptions = {}): AstroIntegration {
  let projectRoot = process.cwd();

  return {
    name: "@horizon/astro-site-guard",
    hooks: {
      "astro:config:setup": ({ config, injectScript, logger }) => {
        projectRoot = fileURLToPath(config.root);

        if (options.cdn) {
          if (options.cdn.assets) {
            const registryViolations = validateCdnRegistry(
              options.cdn.assets,
              options.cdn,
            );
            if (registryViolations.length > 0) {
              const details = registryViolations
                .map((v) => `  - [${v.file}] ${v.url}: ${v.reason}`)
                .join("\n");
              throw new Error(
                `[@horizon/astro-site-guard] CDN registry policy violations:\n${details}`,
              );
            }
            logger.info(
              `Validated ${Object.keys(options.cdn.assets).length} CDN registry asset(s).`,
            );
          }

          if (options.cdn.injectFallbackScript) {
            injectScript("head-inline", CDNFB_SCRIPT);
          }
        }
      },

      "astro:build:done": ({ pages, dir, logger }) => {
        // 1. URL manifest parity / refresh
        if (options.urlManifest && options.urlManifest.mode !== "off") {
          const manifestOpts = options.urlManifest;
          const mode = manifestOpts.mode ?? "verify";
          const onMissing = manifestOpts.onMissing ?? "skip";
          const allowNewRoutes = manifestOpts.allowNewRoutes ?? true;
          const manifestPath = path.resolve(
            projectRoot,
            manifestOpts.file ?? "./url-manifest.json",
          );
          const actualRoutes = collectTrackedRoutes(pages, manifestOpts);

          if (mode === "update") {
            writeManifestRoutes(manifestPath, actualRoutes);
            logger.info(
              `Updated ${path.relative(projectRoot, manifestPath)} with ${actualRoutes.length} built route(s).`,
            );
          } else if (!fs.existsSync(manifestPath)) {
            const relPath = path.relative(projectRoot, manifestPath);
            if (onMissing === "skip") {
              logger.info(
                `URL manifest not found at ${relPath}; skipping parity check (onMissing: "skip").`,
              );
            } else {
              throw new Error(
                `[@horizon/astro-site-guard] URL manifest not found at ${relPath}. ` +
                  `Run with UPDATE_URL_MANIFEST=1 (or \`astro-site-guard update-manifest\`) to generate it.`,
              );
            }
          } else {
            const baselineRoutes = readManifestRoutes(manifestPath);
            const { missing, added } = diffManifestRoutes(
              baselineRoutes,
              actualRoutes,
            );

            if (missing.length > 0) {
              const list = missing.map((r) => `  - ${r}`).join("\n");
              throw new Error(
                `[@horizon/astro-site-guard] URL parity check failed — ${missing.length} baseline route(s) missing from build output:\n${list}\n` +
                  `If this removal is intentional, refresh the baseline with \`astro-site-guard update-manifest\` (or UPDATE_URL_MANIFEST=1).`,
              );
            }

            if (!allowNewRoutes && added.length > 0) {
              const list = added.map((r) => `  + ${r}`).join("\n");
              throw new Error(
                `[@horizon/astro-site-guard] URL parity check failed — ${added.length} unfrozen new route(s) detected:\n${list}\n` +
                  `Refresh the baseline with \`astro-site-guard update-manifest\`.`,
              );
            }

            const addedNote =
              added.length > 0
                ? ` (+${added.length} new route(s) not yet frozen)`
                : "";
            logger.info(
              `URL parity verified: all ${baselineRoutes.length} baseline route(s) present across ${actualRoutes.length} built route(s)${addedNote}.`,
            );
          }
        }

        // 2. Built HTML external CDN / SRI scan
        if (options.cdn && options.cdn.scanBuiltHtml !== false) {
          const distDir = fileURLToPath(dir);
          const summary = scanBuiltHtmlForCdn(distDir, options.cdn);

          if (summary.violations.length > 0) {
            const list = summary.violations
              .map((v) => `  - ${v.file} <${v.tag}> ${v.url} (${v.reason})`)
              .join("\n");
            throw new Error(
              `[@horizon/astro-site-guard] CDN/SRI HTML scan failed with ${summary.violations.length} violation(s):\n${list}`,
            );
          }

          logger.info(
            `CDN/SRI HTML scan passed: ${summary.scannedFiles} HTML file(s), ${summary.checkedAssets} external asset reference(s).`,
          );
        }
      },
    },
  };
}

export default siteGuard;
