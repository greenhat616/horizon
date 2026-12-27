/**
 * modified-time.ts — Configurable remark plugin injecting git last-commit date
 * with dual-layer non-content commit protection:
 *   1. Commit message marker / Git trailer exclusion (`--invert-grep`), default
 *      `[skip lastmod]` or `Lastmod-Ignore: true` (case-insensitive) — survives
 *      GitHub Squash Merge, Merge Commit, and Rebase.
 *   2. Optional `.git-lastmod-ignore-revs` file at the repository root (same
 *      format as `.git-blame-ignore-revs`) for retroactive SHA ignoring without
 *      rewriting git history.
 *
 * Explicit-wins precedence: skips git resolution when the source frontmatter
 * already carries an explicit `lastmod` / `updated` (configurable).
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { RemarkPlugin } from "@astrojs/markdown-remark";

export const DEFAULT_SKIP_COMMIT_PATTERN = String.raw`\[skip lastmod\]|^Lastmod-Ignore:\s*true`;
export const DEFAULT_IGNORE_REVS_FILE = ".git-lastmod-ignore-revs";

export interface ModifiedTimeOptions {
  /** Frontmatter keys that take precedence and skip git resolution (default: ["lastmod", "updated"]). */
  skipWhenFrontmatterHas?: readonly string[];
  /** Frontmatter key written with the ISO 8601 timestamp (default: "lastModified"). */
  outputKey?: string;
  /** Fall back to `new Date().toISOString()` when git history is unavailable (default: true). */
  fallbackToNow?: boolean;
  /**
   * Extended case-insensitive regex passed to `git log --invert-grep --grep=...`
   * to exclude non-content commits (default: `\[skip lastmod\]|^Lastmod-Ignore:\s*true`).
   * Set to `false` to disable commit message filtering.
   */
  skipCommitPattern?: string | false;
  /**
   * Optional ignore-revs file relative to repository root (default: ".git-lastmod-ignore-revs").
   * Set to `false` to disable ignore-revs lookup.
   */
  ignoreRevsFile?: string | false;
}

const ignoreRevsCache = new Map<string, Set<string>>();

function loadIgnoreRevs(filePath: string): Set<string> {
  const cached = ignoreRevsCache.get(filePath);
  if (cached) return cached;

  const set = new Set<string>();
  if (fs.existsSync(filePath)) {
    const content = fs.readFileSync(filePath, "utf8");
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.replace(/#.*$/, "").trim().toLowerCase();
      if (/^[0-9a-f]{7,40}$/.test(line)) {
        set.add(line);
      }
    }
  }

  ignoreRevsCache.set(filePath, set);
  return set;
}

function isIgnoredSha(sha: string, ignoreRevs: Set<string>): boolean {
  if (ignoreRevs.size === 0) return false;
  const lower = sha.toLowerCase();
  if (ignoreRevs.has(lower)) return true;
  for (const prefix of ignoreRevs) {
    if (lower.startsWith(prefix)) return true;
  }
  return false;
}

function resolveGitLastModified(
  filepath: string,
  skipCommitPattern: string | false,
  ignoreRevsFile: string | false,
): string | undefined {
  const ignoreRevs =
    ignoreRevsFile === false
      ? new Set<string>()
      : loadIgnoreRevs(path.resolve(process.cwd(), ignoreRevsFile));

  const filterArgs =
    skipCommitPattern !== false && skipCommitPattern.length > 0
      ? [
          "--extended-regexp",
          "--regexp-ignore-case",
          "--invert-grep",
          `--grep=${skipCommitPattern}`,
        ]
      : [];

  try {
    if (ignoreRevs.size === 0) {
      const filtered = execFileSync(
        "git",
        ["log", "-1", ...filterArgs, "--pretty=format:%cI", "--", filepath],
        {
          encoding: "utf8",
          stdio: ["pipe", "pipe", "pipe"],
        },
      ).trim();

      if (filtered) return filtered;
    } else {
      const history = execFileSync(
        "git",
        ["log", ...filterArgs, "--pretty=format:%H\t%cI", "--", filepath],
        {
          encoding: "utf8",
          stdio: ["pipe", "pipe", "pipe"],
        },
      ).trim();

      for (const line of history.split(/\r?\n/)) {
        const [sha, date] = line.split("\t");
        if (sha && date && !isIgnoredSha(sha, ignoreRevs)) {
          return date.trim();
        }
      }
    }

    // Fallback: if every commit touching this file was ignored, use latest commit.
    if (filterArgs.length > 0 || ignoreRevs.size > 0) {
      const latest = execFileSync(
        "git",
        ["log", "-1", "--pretty=format:%cI", "--", filepath],
        {
          encoding: "utf8",
          stdio: ["pipe", "pipe", "pipe"],
        },
      ).trim();

      if (latest) return latest;
    }

    return undefined;
  } catch {
    return undefined;
  }
}

/** Remark plugin that populates last-modified timestamp from git commit history. */
export const remarkModifiedTime: RemarkPlugin<[ModifiedTimeOptions?]> = (
  options: ModifiedTimeOptions = {},
) => {
  const skipFields = options.skipWhenFrontmatterHas ?? ["lastmod", "updated"];
  const outputKey = options.outputKey ?? "lastModified";
  const fallbackToNow = options.fallbackToNow ?? true;
  const skipCommitPattern =
    options.skipCommitPattern ?? DEFAULT_SKIP_COMMIT_PATTERN;
  const ignoreRevsFile = options.ignoreRevsFile ?? DEFAULT_IGNORE_REVS_FILE;

  return (_tree, file) => {
    const sourceFrontmatter = file.data.astro?.frontmatter;
    if (
      sourceFrontmatter &&
      skipFields.some((key) => sourceFrontmatter[key] != null)
    ) {
      return;
    }

    const filepath = file.history[0];
    let lastModified = filepath
      ? resolveGitLastModified(filepath, skipCommitPattern, ignoreRevsFile)
      : undefined;

    if (!lastModified) {
      if (!fallbackToNow) return;
      lastModified = new Date().toISOString();
    }

    if (!file.data.astro) file.data.astro = {};
    if (!file.data.astro.frontmatter) file.data.astro.frontmatter = {};

    file.data.astro.frontmatter[outputKey] = lastModified;
  };
};

export default remarkModifiedTime;
