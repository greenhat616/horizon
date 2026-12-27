/**
 * remark-modified-time
 *
 * Reads the last meaningful content commit timestamp for the source file from
 * git history and writes it to `file.data.astro.frontmatter.lastModified` as
 * an ISO 8601 string.
 *
 * Explicit-wins precedence: when the source frontmatter already carries an
 * explicit `lastmod` or `updated`, git resolution is skipped entirely — the
 * consumer (`posts/[...id].astro`) resolves `data.lastmod ?? data.updated ??
 * gitLastModified`, so an authored value would override git anyway.
 *
 * Non-content commit exclusion (keeps article `lastmod` stable across bulk
 * syntax/format refactors until the author edits the article again):
 *   1. Commit message marker / Git trailer (survives GitHub Squash Merge,
 *      Merge Commit, and Rebase): commits matching `[skip lastmod]` or
 *      `Lastmod-Ignore: true` (case-insensitive) are skipped via `--invert-grep`.
 *   2. Optional `.git-lastmod-ignore-revs` file at the repository root
 *      (same format as `.git-blame-ignore-revs` / MkDocs `ignore_commits_file`):
 *      allows retroactively ignoring commit SHAs without rewriting git history.
 *
 * Falls back to the latest un-filtered git commit if all commits on a file
 * were ignored, or to `new Date().toISOString()` when untracked / no git.
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { RemarkPlugin } from "@astrojs/markdown-remark";

const SKIP_COMMIT_PATTERN = String.raw`\[skip lastmod\]|^Lastmod-Ignore:\s*true`;
const IGNORE_REVS_FILENAME = ".git-lastmod-ignore-revs";

let cachedIgnoreRevs: Set<string> | null = null;

/** Load optional `.git-lastmod-ignore-revs` once per build process. */
function loadIgnoreRevs(cwd: string): Set<string> {
  if (cachedIgnoreRevs) return cachedIgnoreRevs;

  const set = new Set<string>();
  const filePath = path.join(cwd, IGNORE_REVS_FILENAME);
  if (fs.existsSync(filePath)) {
    const content = fs.readFileSync(filePath, "utf8");
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.replace(/#.*$/, "").trim().toLowerCase();
      if (/^[0-9a-f]{7,40}$/.test(line)) {
        set.add(line);
      }
    }
  }

  cachedIgnoreRevs = set;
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

function resolveGitLastModified(filepath: string): string {
  const ignoreRevs = loadIgnoreRevs(process.cwd());

  try {
    if (ignoreRevs.size === 0) {
      const filtered = execFileSync(
        "git",
        [
          "log",
          "-1",
          "--extended-regexp",
          "--regexp-ignore-case",
          "--invert-grep",
          `--grep=${SKIP_COMMIT_PATTERN}`,
          "--pretty=format:%cI",
          "--",
          filepath,
        ],
        {
          encoding: "utf8",
          stdio: ["pipe", "pipe", "pipe"],
        },
      ).trim();

      if (filtered) return filtered;
    } else {
      const history = execFileSync(
        "git",
        [
          "log",
          "--extended-regexp",
          "--regexp-ignore-case",
          "--invert-grep",
          `--grep=${SKIP_COMMIT_PATTERN}`,
          "--pretty=format:%H\t%cI",
          "--",
          filepath,
        ],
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
    const latest = execFileSync(
      "git",
      ["log", "-1", "--pretty=format:%cI", "--", filepath],
      {
        encoding: "utf8",
        stdio: ["pipe", "pipe", "pipe"],
      },
    ).trim();

    return latest || new Date().toISOString();
  } catch {
    return new Date().toISOString();
  }
}

/** remark plugin factory — no options required. */
const remarkModifiedTime: RemarkPlugin = () => {
  return (_tree, file) => {
    // Explicit frontmatter wins: if the author pinned `lastmod`/`updated`,
    // skip git resolution — the consumer prefers those over the git value.
    const sourceFrontmatter = file.data.astro?.frontmatter;
    if (
      sourceFrontmatter?.lastmod != null ||
      sourceFrontmatter?.updated != null
    ) {
      return;
    }

    // file.history[0] is the absolute path to the source file
    const filepath = file.history[0];
    const lastModified = filepath
      ? resolveGitLastModified(filepath)
      : new Date().toISOString();

    if (!file.data.astro) file.data.astro = {};
    if (!file.data.astro.frontmatter) file.data.astro.frontmatter = {};

    file.data.astro.frontmatter.lastModified = lastModified;
  };
};

export default remarkModifiedTime;
