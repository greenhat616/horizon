/**
 * cdn.ts — Build-time CDN host allow/deny enforcement, SRI verification,
 * HTML output scanning, and `__cdnfb` inline failover loader.
 */

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/** CDN providers that are permanently banned by default (compromised / injected). */
export const DEFAULT_BANNED_CDN = [
  "staticfile",
  "bytecdntp",
  "bootcdn",
] as const;

/** Compute a W3C Subresource Integrity hash string for raw asset bytes. */
export function computeSriHash(
  data: Uint8Array | ArrayBuffer,
  algorithm: "sha256" | "sha384" | "sha512" = "sha384",
): string {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const digest = createHash(algorithm).update(bytes).digest("base64");
  return `${algorithm}-${digest}`;
}

export interface CdnAssetEntry {
  primary: string;
  fallback?: string;
  integrity?: string;
}

export interface CdnGuardOptions {
  /** Optional CDN asset registry to validate eagerly during `astro:config:setup`. */
  assets?: Record<string, CdnAssetEntry>;
  /** Case-insensitive hostnames or substrings that are permanently banned. */
  bannedHosts: readonly string[];
  /** Scan all built `*.html` files under `dist/` for external `<script>`/`<link>` tags (default: true). */
  scanBuiltHtml?: boolean;
  /** Require valid W3C SRI `integrity` on external `<script>` and loadable `<link>` tags (default: true). */
  requireSri?: boolean;
  /** URL prefixes or RegExps exempt from the SRI requirement (e.g. dynamic font CSS). */
  sriAllowlist?: readonly (string | RegExp)[];
  /** Inject `window.__cdnfb` inline into `<head>` via `injectScript("head-inline")` (default: false). */
  injectFallbackScript?: boolean;
}

export interface CdnViolation {
  file: string;
  tag: "script" | "link" | "registry";
  url: string;
  reason: string;
}

export interface CdnScanSummary {
  scannedFiles: number;
  checkedAssets: number;
  violations: CdnViolation[];
}

/**
 * Inline script for the CDN failover loader (`window.__cdnfb`).
 * Swaps primary → `data-fb` fallback URL on network / 404 / SRI failure.
 */
export const CDNFB_SCRIPT = `window.__cdnfb = function (el) {
  el.onerror = null;
  var fb = el.getAttribute('data-fb');
  if (!fb) return;
  var n = document.createElement(el.tagName);
  if (el.tagName === 'LINK') { n.rel = 'stylesheet'; n.href = fb; }
  else { n.src = fb; n.defer = el.defer; n.async = false; }
  if (el.integrity) { n.integrity = el.integrity; n.crossOrigin = 'anonymous'; }
  var p = el.parentNode;
  if (p) { p.insertBefore(n, el.nextSibling); p.removeChild(el); }
};`;

const EXTERNAL_URL_RE = /^(?:https?:)?\/\//i;
const SRI_TOKEN_RE = /^sha(?:256|384|512)-[A-Za-z0-9+/=]+$/;
const HTML_COMMENT_RE = /<!--[\s\S]*?-->/g;
const TAG_RE = /<(script|link)\b([^>]*)>/gi;
const ATTR_RE =
  /([a-zA-Z0-9:_-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
const SRI_LINK_RELS = new Set(["stylesheet", "preload", "modulepreload"]);

/** Return the matching banned host token, or `null` if clean. */
export function matchBannedCdnHost(
  url: string,
  bannedHosts: readonly string[],
): string | null {
  const lower = url.toLowerCase();
  for (const banned of bannedHosts) {
    if (banned && lower.includes(banned.toLowerCase())) {
      return banned;
    }
  }
  return null;
}

/** Return true when `url` matches any entry in `bannedHosts`. */
export function isBannedCdnUrl(
  url: string,
  bannedHosts: readonly string[],
): boolean {
  return matchBannedCdnHost(url, bannedHosts) !== null;
}

/** Throw if `url` references a banned CDN provider. */
export function assertNoBannedCdnUrl(
  url: string,
  bannedHosts: readonly string[],
): void {
  const hit = matchBannedCdnHost(url, bannedHosts);
  if (hit) {
    throw new Error(`Banned CDN provider "${hit}" found in URL: ${url}`);
  }
}

/** Validate a W3C Subresource Integrity attribute string. */
export function isValidSriHash(integrity: string | undefined): boolean {
  if (!integrity) return false;
  const tokens = integrity.trim().split(/\s+/).filter(Boolean);
  return tokens.length > 0 && tokens.every((tok) => SRI_TOKEN_RE.test(tok));
}

function isSriAllowlisted(
  url: string,
  allowlist: readonly (string | RegExp)[] = [],
): boolean {
  return allowlist.some((rule) =>
    typeof rule === "string" ? url.startsWith(rule) : rule.test(url),
  );
}

/** Validate an in-memory CDN registry object against banned hosts and SRI rules. */
export function validateCdnRegistry(
  assets: Record<string, CdnAssetEntry>,
  options: Pick<CdnGuardOptions, "bannedHosts" | "requireSri" | "sriAllowlist">,
): CdnViolation[] {
  const requireSri = options.requireSri ?? true;
  const violations: CdnViolation[] = [];

  for (const [key, entry] of Object.entries(assets)) {
    const primaryHit = matchBannedCdnHost(entry.primary, options.bannedHosts);
    if (primaryHit) {
      violations.push({
        file: `registry:${key}`,
        tag: "registry",
        url: entry.primary,
        reason: `primary URL matches banned host "${primaryHit}"`,
      });
    }

    if (entry.fallback) {
      const fallbackHit = matchBannedCdnHost(
        entry.fallback,
        options.bannedHosts,
      );
      if (fallbackHit) {
        violations.push({
          file: `registry:${key}`,
          tag: "registry",
          url: entry.fallback,
          reason: `fallback URL matches banned host "${fallbackHit}"`,
        });
      }
    }

    if (
      requireSri &&
      !isSriAllowlisted(entry.primary, options.sriAllowlist) &&
      !isValidSriHash(entry.integrity)
    ) {
      violations.push({
        file: `registry:${key}`,
        tag: "registry",
        url: entry.primary,
        reason: "missing valid sha256/sha384/sha512 SRI integrity hash",
      });
    }
  }

  return violations;
}

function parseAttributes(attrText: string): Map<string, string> {
  const attrs = new Map<string, string>();
  ATTR_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = ATTR_RE.exec(attrText)) !== null) {
    const name = match[1].toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? "";
    attrs.set(name, value);
  }
  return attrs;
}

function walkHtmlFiles(rootDir: string): string[] {
  const files: string[] = [];
  if (!fs.existsSync(rootDir)) return files;

  function walk(dir: string): void {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && entry.name.endsWith(".html")) {
        files.push(full);
      }
    }
  }

  walk(rootDir);
  return files.sort();
}

/**
 * Scan every built `*.html` file in `distDir` for external `<script>` and `<link>`
 * assets violating `bannedHosts` or `requireSri`.
 */
export function scanBuiltHtmlForCdn(
  distDir: string,
  options: Pick<CdnGuardOptions, "bannedHosts" | "requireSri" | "sriAllowlist">,
): CdnScanSummary {
  const requireSri = options.requireSri ?? true;
  const htmlFiles = walkHtmlFiles(distDir);
  const violations: CdnViolation[] = [];
  let checkedAssets = 0;

  for (const filePath of htmlFiles) {
    const relFile = path.relative(distDir, filePath).replaceAll("\\", "/");
    const rawHtml = fs.readFileSync(filePath, "utf-8");
    const html = rawHtml.replace(HTML_COMMENT_RE, "");

    TAG_RE.lastIndex = 0;
    let tagMatch: RegExpExecArray | null;
    while ((tagMatch = TAG_RE.exec(html)) !== null) {
      const tag = tagMatch[1].toLowerCase() as "script" | "link";
      const attrs = parseAttributes(tagMatch[2]);
      const primaryUrl =
        tag === "script" ? attrs.get("src") : attrs.get("href");
      const fallbackUrl = attrs.get("data-fb");

      if (fallbackUrl && EXTERNAL_URL_RE.test(fallbackUrl)) {
        const hit = matchBannedCdnHost(fallbackUrl, options.bannedHosts);
        if (hit) {
          violations.push({
            file: relFile,
            tag,
            url: fallbackUrl,
            reason: `data-fb fallback matches banned host "${hit}"`,
          });
        }
      }

      if (!primaryUrl || !EXTERNAL_URL_RE.test(primaryUrl)) continue;
      checkedAssets += 1;

      const bannedHit = matchBannedCdnHost(primaryUrl, options.bannedHosts);
      if (bannedHit) {
        violations.push({
          file: relFile,
          tag,
          url: primaryUrl,
          reason: `matches banned host "${bannedHit}"`,
        });
      }

      if (!requireSri) continue;

      const needsSri =
        tag === "script" ||
        (tag === "link" &&
          (attrs.get("rel") ?? "")
            .toLowerCase()
            .split(/\s+/)
            .some((r) => SRI_LINK_RELS.has(r)));

      if (
        needsSri &&
        !isSriAllowlisted(primaryUrl, options.sriAllowlist) &&
        !isValidSriHash(attrs.get("integrity"))
      ) {
        violations.push({
          file: relFile,
          tag,
          url: primaryUrl,
          reason: "missing valid sha256/sha384/sha512 integrity attribute",
        });
      }
    }
  }

  return {
    scannedFiles: htmlFiles.length,
    checkedAssets,
    violations,
  };
}
