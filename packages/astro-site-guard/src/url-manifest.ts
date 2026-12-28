/**
 * url-manifest.ts — Deterministic URL manifest freezing and regression checking
 * built directly on Astro's `astro:build:done({ pages })` route list.
 */

import fs from "node:fs";
import path from "node:path";

export interface UrlManifestOptions {
  /** Path to the baseline JSON file, relative to project root (default: "./url-manifest.json"). */
  file?: string;
  /** Optional allowlist; when non-empty, only matching routes are tracked. */
  include?: readonly RegExp[];
  /** Route patterns to exclude (e.g. [/^\/404/, /^\/workers\//]). */
  exclude?: readonly RegExp[];
  /**
   * - "verify": fail the build if any route in the baseline manifest is missing (default).
   * - "update": rewrite the baseline manifest from the current build's real routes.
   * - "off": skip manifest processing.
   */
  mode?: "verify" | "update" | "off";
  /**
   * Behavior when the manifest file does not exist in `"verify"` mode:
   * - `"skip"`: log an info message and skip parity check (default).
   * - `"error"`: fail the build and prompt to generate the manifest.
   */
  onMissing?: "error" | "skip";
  /** Allow newly added routes that are not yet in the baseline (default: true). */
  allowNewRoutes?: boolean;
}

export interface UrlManifestDocument {
  version: 2;
  routes: string[];
}

export interface UrlManifestDiff {
  missing: string[];
  added: string[];
}

/** Normalize an Astro page pathname into a canonical leading-slash route string. */
export function normalizeRoutePath(pathname: string): string {
  const trimmed = pathname.trim();
  const withLeading = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;

  // Decode percent-encoded CJK segments safely so manifests stay human-readable
  // and identical across platforms.
  const decoded = withLeading
    .split("/")
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    })
    .join("/");

  return decoded === "" ? "/" : decoded;
}

/** Filter, normalize, deduplicate, and deterministically sort Astro's built `pages`. */
export function collectTrackedRoutes(
  pages: readonly { pathname: string }[],
  options: Pick<UrlManifestOptions, "include" | "exclude"> = {},
): string[] {
  const include = options.include ?? [];
  const exclude = options.exclude ?? [];
  const seen = new Set<string>();

  for (const page of pages) {
    const normalized = normalizeRoutePath(page.pathname);
    if (include.length > 0 && !include.some((re) => re.test(normalized))) {
      continue;
    }
    if (exclude.some((re) => re.test(normalized))) {
      continue;
    }
    seen.add(normalized);
  }

  return [...seen].sort();
}

/**
 * Read baseline routes from disk.
 * Supports v2 `{ version: 2, routes: string[] }`, flat `string[]`, and legacy
 * `Array<{ url: string }>` manifests.
 */
export function readManifestRoutes(filePath: string): string[] {
  const raw = JSON.parse(fs.readFileSync(filePath, "utf-8")) as unknown;

  if (Array.isArray(raw)) {
    const routes: string[] = [];
    for (const item of raw) {
      if (typeof item === "string") {
        routes.push(normalizeRoutePath(item));
      } else if (
        item &&
        typeof item === "object" &&
        "url" in item &&
        typeof (item as { url: unknown }).url === "string"
      ) {
        routes.push(normalizeRoutePath((item as { url: string }).url));
      }
    }
    return [...new Set(routes)].sort();
  }

  if (
    raw &&
    typeof raw === "object" &&
    "routes" in raw &&
    Array.isArray((raw as { routes: unknown }).routes)
  ) {
    const routes = (raw as { routes: unknown[] }).routes
      .filter((r): r is string => typeof r === "string")
      .map(normalizeRoutePath);
    return [...new Set(routes)].sort();
  }

  throw new Error(
    `Invalid URL manifest format in ${filePath}: expected { version: 2, routes: string[] } or an array of routes.`,
  );
}

/** Persist a v2 URL manifest JSON file with stable formatting. */
export function writeManifestRoutes(
  filePath: string,
  routes: readonly string[],
): void {
  const doc: UrlManifestDocument = {
    version: 2,
    routes: [...new Set(routes.map(normalizeRoutePath))].sort(),
  };
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(doc, null, 2)}\n`, "utf-8");
}

/** Compare baseline manifest routes against the actual built routes. */
export function diffManifestRoutes(
  baseline: readonly string[],
  actual: readonly string[],
): UrlManifestDiff {
  const baselineSet = new Set(baseline);
  const actualSet = new Set(actual);

  const missing = baseline.filter((route) => !actualSet.has(route));
  const added = actual.filter((route) => !baselineSet.has(route));
  return { missing, added };
}
