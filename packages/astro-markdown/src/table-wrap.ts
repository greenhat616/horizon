/**
 * table-wrap.ts — Configurable rehype plugin wrapping Markdown `<table>` nodes
 * in a horizontal scroll container (default `<div class="hz-table-scroll">`).
 *
 * Keeps wide tables cleanly scrollable on mobile viewports while preserving
 * rounded outer borders (`border-collapse: separate; border-radius: 8px`).
 */

import type { RehypePlugin } from "@astrojs/markdown-remark";
import type { Element, Root } from "hast";
import { visit } from "unist-util-visit";

export interface TableWrapOptions {
  /** Wrapper `<div>` class name (default: "hz-table-scroll"). */
  className?: string;
}

/** Rehype plugin that wraps every unwrapped `<table>` in a scroll container. */
export const rehypeTableWrap: RehypePlugin<[TableWrapOptions?]> = (
  options: TableWrapOptions = {},
) => {
  const className = options.className ?? "hz-table-scroll";

  return (tree: Root) => {
    visit(
      tree,
      "element",
      (
        node: Element,
        index: number | undefined,
        parent: Root | Element | undefined,
      ) => {
        if (node.tagName !== "table" || index === undefined || !parent) return;

        if (
          parent.type === "element" &&
          Array.isArray(parent.properties?.className) &&
          parent.properties.className.includes(className)
        ) {
          return;
        }

        const wrapper: Element = {
          type: "element",
          tagName: "div",
          properties: { className: [className] },
          children: [node],
        };

        parent.children[index] = wrapper;
      },
    );
  };
};

export default rehypeTableWrap;
