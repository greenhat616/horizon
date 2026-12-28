/**
 * sitemap-exclude.ts — Pure-Node exact pathname exclusion table for `@astrojs/sitemap`.
 *
 * Replaces fragile substring checks (`page.includes("/friends/")`, which could
 * accidentally exclude posts with "friends" in their slug) with exact path
 * lookup derived from `horizonConfig` and frontmatter flags (`hidden: true`,
 * `sitemap: false`, `draft: true`) in `src/content/pages/` and `src/content/posts/`.
 */

import fs from "node:fs";
import path from "node:path";
import { stripBase, type ResolvedHorizonConfig } from "./horizon-config.ts";

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---/;

function normalizeRoute(route: string): string {
  const trimmed = route.trim().replace(/^\/+|\/+$/g, "");
  return trimmed ? `/${trimmed}/` : "/";
}

function walkMarkdownFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];

  function walk(current: string): void {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && /\.(?:md|mdx)$/i.test(entry.name)) {
        results.push(full);
      }
    }
  }

  walk(dir);
  return results;
}

function parseFrontmatterFlags(filePath: string): {
  slug?: string;
  hidden: boolean;
  sitemapFalse: boolean;
  draft: boolean;
} {
  const content = fs.readFileSync(filePath, "utf-8");
  const match = FRONTMATTER_RE.exec(content);
  if (!match) {
    return { hidden: false, sitemapFalse: false, draft: false };
  }

  const fm = match[1];
  const slugMatch = /^slug:\s*['"]?([^'"\r\n#]+?)['"]?\s*$/m.exec(fm);
  const hidden = /^hidden:\s*true\s*$/m.test(fm);
  const sitemapFalse = /^sitemap:\s*false\s*$/m.test(fm);
  const draft = /^draft:\s*true\s*$/m.test(fm);

  return {
    slug: slugMatch?.[1]?.trim(),
    hidden,
    sitemapFalse,
    draft,
  };
}

/**
 * Build an exact set of root-relative pathnames to exclude from `sitemap-0.xml`.
 */
export function buildSitemapExcludeSet(
  config: ResolvedHorizonConfig,
  contentRoot = path.resolve(process.cwd(), "src/content"),
): Set<string> {
  const excluded = new Set<string>(["/404/", "/404.html"]);

  if (!config.friends.sitemap) {
    excluded.add("/friends/");
  }

  const pagesDir = path.join(contentRoot, "pages");
  for (const filePath of walkMarkdownFiles(pagesDir)) {
    const flags = parseFrontmatterFlags(filePath);
    if (flags.hidden || flags.sitemapFalse || flags.draft) {
      const rel = path
        .relative(pagesDir, filePath)
        .replaceAll("\\", "/")
        .replace(/\.mdx?$/i, "");
      const slug = flags.slug || rel;
      excluded.add(normalizeRoute(slug));
    }
  }

  const postsDir = path.join(contentRoot, "posts");
  for (const filePath of walkMarkdownFiles(postsDir)) {
    const flags = parseFrontmatterFlags(filePath);
    if (flags.sitemapFalse || flags.hidden || flags.draft) {
      const rel = path
        .relative(postsDir, filePath)
        .replaceAll("\\", "/")
        .replace(/\.mdx?$/i, "");
      const slug = (flags.slug || rel)
        .split("/")
        .map((seg) => encodeURIComponent(seg))
        .join("/");
      excluded.add(normalizeRoute(`/posts/${slug}`));
    }
  }

  return excluded;
}

/**
 * Exact sitemap filter predicate using `new URL(pageUrl).pathname` and `stripBase()`.
 */
export function shouldIncludeInSitemap(
  pageUrl: string,
  excludeSet: ReadonlySet<string>,
  base = "/",
): boolean {
  let pathname: string;
  try {
    pathname = stripBase(new URL(pageUrl).pathname, base);
  } catch {
    pathname = stripBase(pageUrl, base);
  }

  if (excludeSet.has(pathname)) return false;
  const withTrailing = pathname.endsWith("/") ? pathname : `${pathname}/`;
  if (excludeSet.has(withTrailing)) return false;
  return true;
}
