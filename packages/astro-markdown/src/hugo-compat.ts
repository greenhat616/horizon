/**
 * hugo-compat.ts — Optional Hugo shortcode compatibility layer for
 * `@horizon/astro-markdown` (disabled by default; opt in via `hugoCompat: true`).
 *
 * Strips / transforms legacy Hugo shortcode syntax at two levels while
 * preserving fenced code blocks verbatim so documentation showing literal
 * `{{<...>}}` examples is never corrupted:
 *   1. `stripShortcodes(markdown, options?)` — pure string pre-pass (also used
 *      by RSS full-content pipelines).
 *   2. `remarkHugoShortcodes` — parser wrapper + defensive mdast walk.
 *
 * Supported shortcodes:
 *   - `{{<row>}}` / `{{</row>}}`: unwrap tags, preserve inner content
 *   - `{{<friends>}}` / `{{</friends>}}` / `{{<friends-list>}}`: remove
 *   - `{{<bilibili BVID [PAGE]>}}`: responsive 16:9 iframe embed
 *   - `{{<notice TYPE>}} … {{</notice>}}`: `<blockquote data-notice-type="TYPE">`
 */

import { visit, SKIP, CONTINUE } from "unist-util-visit";
import type { RemarkPlugin } from "@astrojs/markdown-remark";
import type { Processor } from "unified";
import type { VFile } from "vfile";

export interface HugoCompatOptions {
  /** Unwrap `{{<row>}}` / `{{</row>}}` wrappers (default: true). */
  readonly row?: boolean;
  /** Strip `{{<friends>}}` / `{{<friends-list>}}` placeholders (default: true). */
  readonly friends?: boolean;
  /** Transform `{{<bilibili BVID [PAGE]>}}` into responsive iframes (default: true). */
  readonly bilibili?: boolean;
  /** Transform `{{<notice TYPE>}}…{{</notice>}}` blocks (default: true). */
  readonly notice?: boolean;
}

/** Matches fenced code blocks (` ``` ` or `~~~`, optionally indented) to shield them. */
const FENCED_CODE_RE =
  /^([ \t]*)(`{3,}|~{3,})[^\n]*\r?\n[\s\S]*?^\1\2[ \t]*$/gm;

/** {{<row>}} opening tag */
const ROW_OPEN_RE = /\{\{<\s*row\s*>\}\}/g;
/** {{</row>}} closing tag */
const ROW_CLOSE_RE = /\{\{<\s*\/row\s*>\}\}/g;

/** {{<friends>}}, {{</friends>}}, or {{<friends-list>}} */
const FRIENDS_RE = /\{\{<\s*\/?friends(?:-list)?\s*>\}\}/g;

/** {{<notice TYPE>}} … {{</notice>}} blocks. */
const NOTICE_RE =
  /\{\{<\s*notice\s+(\S+)\s*>\}\}([\s\S]*?)\{\{<\s*\/notice\s*>\}\}/g;

/** {{<bilibili BVID>}} or {{<bilibili BVID PAGE>}}. */
const BILIBILI_RE = /\{\{<\s*bilibili\s+(BV\w+)(?:\s+(\d+))?\s*>\}\}/g;

/** Matches any remaining shortcode tag — used in the defensive AST walk. */
const ANY_SHORTCODE_RE = /\{\{<[^>]*>\}\}/;

function bilibiliEmbed(bvid: string, page?: string): string {
  const pageParam = page ? `&page=${page}` : "";
  return (
    `<div style="position:relative;padding-bottom:56.25%;height:0;overflow:hidden;">` +
    `<iframe src="//player.bilibili.com/player.html?bvid=${bvid}${pageParam}&high_quality=1&danmaku=0" ` +
    `style="position:absolute;top:0;left:0;width:100%;height:100%;" ` +
    `scrolling="no" border="0" frameborder="no" framespacing="0" allowfullscreen="true" ` +
    `loading="lazy"></iframe>` +
    `</div>`
  );
}

/**
 * Strip / transform Hugo shortcode syntax in raw Markdown text while leaving
 * fenced code blocks completely untouched.
 */
export function stripShortcodes(
  markdown: string,
  options: HugoCompatOptions = {},
): string {
  const enableNotice = options.notice ?? true;
  const enableBilibili = options.bilibili ?? true;
  const enableRow = options.row ?? true;
  const enableFriends = options.friends ?? true;

  const fences: string[] = [];
  let src = markdown.replace(FENCED_CODE_RE, (block) => {
    const idx = fences.length;
    fences.push(block);
    return `\0HZ_FENCE_${idx}\0`;
  });

  if (enableNotice) {
    src = src.replace(
      NOTICE_RE,
      (_match: string, type: string, inner: string) => {
        const escaped = type.toLowerCase().replace(/[^a-z0-9-]/g, "");
        return `<blockquote data-notice-type="${escaped}">\n\n${inner.trim()}\n\n</blockquote>`;
      },
    );
  }

  if (enableBilibili) {
    src = src.replace(
      BILIBILI_RE,
      (_match: string, bvid: string, page?: string) =>
        bilibiliEmbed(bvid, page),
    );
  }

  if (enableRow) {
    src = src.replace(ROW_OPEN_RE, "");
    src = src.replace(ROW_CLOSE_RE, "");
  }

  if (enableFriends) {
    src = src.replace(FRIENDS_RE, "");
  }

  if (fences.length > 0) {
    src = src.replace(/\0HZ_FENCE_(\d+)\0/g, (_m, idxStr: string) => {
      return fences[Number(idxStr)] ?? "";
    });
  }

  return src;
}

/**
 * Remark plugin that strips/transforms Hugo shortcodes before Markdown parsing
 * (preserving fenced code blocks) and runs a defensive AST sweep for residuals.
 */
export const remarkHugoShortcodes: RemarkPlugin<[HugoCompatOptions?]> =
  function (this: Processor, options: HugoCompatOptions = {}) {
    const originalParser = this.parser;

    if (typeof originalParser === "function") {
      this.parser = function shortcodesParser(
        this: Processor,
        doc: string,
        file: VFile,
      ) {
        const cleaned = stripShortcodes(String(doc), options);
        if (file && "value" in file) file.value = cleaned;
        return originalParser.call(this, cleaned, file);
      };
    }

    return (tree) => {
      visit(tree, "paragraph", (node, index, parent) => {
        const rawText = node.children
          .map((c) => ("value" in c ? c.value : ""))
          .join("");

        if (!ANY_SHORTCODE_RE.test(rawText)) return CONTINUE;

        if (parent && typeof index === "number") {
          parent.children.splice(index, 1);
          return [SKIP, index];
        }

        for (const child of node.children) {
          if (child.type === "text" && ANY_SHORTCODE_RE.test(child.value)) {
            child.value = child.value.replace(/\{\{<[^>]*>\}\}/g, "");
          }
        }
        return CONTINUE;
      });

      visit(tree, "html", (node, index, parent) => {
        if (!ANY_SHORTCODE_RE.test(node.value)) return CONTINUE;

        node.value = node.value.replace(/\{\{<[^>]*>\}\}/g, "");
        if (!node.value.trim() && parent && typeof index === "number") {
          parent.children.splice(index, 1);
          return [SKIP, index];
        }
        return CONTINUE;
      });
    };
  };

export default remarkHugoShortcodes;
