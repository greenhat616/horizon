/**
 * rehype-table-wrap
 *
 * Wraps every top-level Markdown `<table>` in `<div class="hz-table-scroll">`
 * so wide tables scroll cleanly on mobile (390px) while keeping crisp 8px
 * rounded corners (`border-collapse: separate; border-radius: 8px`).
 */

import type { RehypePlugin } from "@astrojs/markdown-remark";
import type { Element, Root } from "hast";
import { visit } from "unist-util-visit";

const rehypeTableWrap: RehypePlugin = () => {
  return (tree) => {
    visit(
      tree,
      "element",
      (
        node: Element,
        index: number | undefined,
        parent: Root | Element | undefined,
      ) => {
        if (node.tagName !== "table" || index === undefined || !parent) return;

        // Skip if already wrapped.
        if (
          parent.type === "element" &&
          Array.isArray(parent.properties?.className) &&
          parent.properties.className.includes("hz-table-scroll")
        ) {
          return;
        }

        const wrapper: Element = {
          type: "element",
          tagName: "div",
          properties: { className: ["hz-table-scroll"] },
          children: [node],
        };

        parent.children[index] = wrapper;
      },
    );
  };
};

export default rehypeTableWrap;
