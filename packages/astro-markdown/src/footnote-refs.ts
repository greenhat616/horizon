/**
 * footnote-refs.ts — Configurable rehype plugin tagging GFM footnote reference anchors.
 *
 * Adds a configurable CSS class (default `footnote-ref`) to every `<a data-footnote-ref>`
 * emitted by remark-gfm so stylesheets can render compact pills without touching
 * back-reference anchors (`data-footnote-backref`).
 */

import type { RehypePlugin } from "@astrojs/markdown-remark";
import type { Root } from "hast";
import { visit } from "unist-util-visit";

export interface FootnoteRefsOptions {
  /** CSS class appended to GFM `[data-footnote-ref]` anchors (default: "footnote-ref"). */
  className?: string;
}

/** Rehype plugin that appends a styling class to GFM in-text footnote refs. */
export const rehypeFootnoteRefs: RehypePlugin<[FootnoteRefsOptions?]> = (
  options: FootnoteRefsOptions = {},
) => {
  const className = options.className ?? "footnote-ref";

  return (tree: Root) => {
    visit(tree, "element", (node) => {
      if (
        node.tagName !== "a" ||
        !node.properties ||
        !("dataFootnoteRef" in node.properties)
      ) {
        return;
      }

      const list = (node.properties.className ??= []);
      if (!list.includes(className)) {
        list.push(className);
      }
    });
  };
};

export default rehypeFootnoteRefs;
