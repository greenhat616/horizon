/**
 * reading-time.ts — Configurable HAST reading-time plugin & formatter.
 *
 * Counts text-node content at the HAST stage (mirroring Hugo's `countwords .Content`,
 * which strips raw inline HTML tags before counting) and writes `readingSeconds`
 * and `wordCount` into `file.data.astro.frontmatter`.
 */

import type { RehypePlugin } from "@astrojs/markdown-remark";
import type { Nodes, Root } from "hast";

export interface ReadingTimeOptions {
  /** Reading speed in words per minute (default: 220, matching Hugo diary theme). */
  wordsPerMinute?: number;
  /**
   * Word counting algorithm:
   *   - "hugo": multi-byte (CJK) tokens contribute their rune count, pure-ASCII tokens contribute 1
   *   - "standard": whitespace-delimited token count
   * Default: "hugo".
   */
  cjkMode?: "hugo" | "standard";
  /** Frontmatter key for reading time in seconds (default: "readingSeconds"). */
  secondsKey?: string;
  /** Frontmatter key for word count (default: "wordCount"). */
  wordCountKey?: string;
}

const encoder = new TextEncoder();

function hastText(node: Nodes): string {
  if (node.type === "text") return node.value;
  if ("children" in node) {
    let out = "";
    for (const child of node.children) out += hastText(child);
    return out;
  }
  return "";
}

/**
 * Hugo `countwords`: CJK (multi-byte) tokens contribute their rune count,
 * pure-ASCII tokens contribute 1.
 */
export function countWordsHugo(text: string): number {
  let count = 0;
  for (const token of text.split(/\s+/)) {
    if (!token) continue;
    const runeCount = [...token].length;
    const byteLength = encoder.encode(token).length;
    count += byteLength === runeCount ? 1 : runeCount;
  }
  return count;
}

/** Standard whitespace-separated word counter. */
export function countWordsStandard(text: string): number {
  let count = 0;
  for (const token of text.split(/\s+/)) {
    if (token) count += 1;
  }
  return count;
}

export interface ReadingTimeUnits {
  readonly minuteSingular?: string;
  readonly minutePlural?: string;
  readonly secondSingular?: string;
  readonly secondPlural?: string;
}

const DEFAULT_UNITS: Required<ReadingTimeUnits> = {
  minuteSingular: "minute",
  minutePlural: "min",
  secondSingular: "second",
  secondPlural: "s",
};

/**
 * Format reading time in seconds with optional localized unit strings.
 * Defaults to Hugo's diary theme English units when `units` is omitted:
 *   e.g. 1500.0 → "25 min 0 s", 24.5 → "24 s", 61 → "1 minute 1 second".
 */
export function formatReadingTime(
  readSeconds: number,
  units?: ReadingTimeUnits,
): string {
  const minutes = Math.floor(readSeconds / 60);
  const seconds = Math.trunc(readSeconds) % 60;
  const u = { ...DEFAULT_UNITS, ...units };

  const parts: string[] = [];
  if (minutes > 0) {
    parts.push(
      `${minutes} ${minutes === 1 ? u.minuteSingular : u.minutePlural}`,
    );
  }
  parts.push(`${seconds} ${seconds === 1 ? u.secondSingular : u.secondPlural}`);
  return parts.join(" ");
}

/** Rehype plugin that computes reading time and writes it to Astro frontmatter. */
export const rehypeReadingTime: RehypePlugin<[ReadingTimeOptions?]> = (
  options: ReadingTimeOptions = {},
) => {
  const wordsPerMinute = options.wordsPerMinute ?? 220;
  const cjkMode = options.cjkMode ?? "hugo";
  const secondsKey = options.secondsKey ?? "readingSeconds";
  const wordCountKey = options.wordCountKey ?? "wordCount";

  return (tree: Root, file) => {
    const text = hastText(tree);
    const words =
      cjkMode === "standard" ? countWordsStandard(text) : countWordsHugo(text);
    const readingSeconds = (words / wordsPerMinute) * 60;

    if (!file.data.astro) file.data.astro = {};
    if (!file.data.astro.frontmatter) file.data.astro.frontmatter = {};

    file.data.astro.frontmatter[secondsKey] = readingSeconds;
    file.data.astro.frontmatter[wordCountKey] = words;
  };
};

export default rehypeReadingTime;
