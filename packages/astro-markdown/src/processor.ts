/**
 * processor.ts — Shared standalone Markdown → HTML processor.
 *
 * Reuses the exact remark-gfm + remark-directive + remark-ruby-directive stack
 * outside Astro's page renderer (e.g. full-content RSS feeds in `index.xml.ts`)
 * without duplicating unified wiring or resorting to `as any` casts in host code.
 */

import { unified, type PluggableList } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkDirective from "remark-directive";
import remarkRubyDirective from "remark-ruby-directive";
import remarkRehype from "remark-rehype";
import rehypeStringify from "rehype-stringify";

export interface MarkdownProcessorOptions {
  /** Enable GitHub Flavored Markdown (default: true). */
  gfm?: boolean;
  /** Enable `remark-directive` (default: true). */
  directives?: boolean;
  /** Enable `remark-ruby-directive` (default: true when `directives` is true). */
  ruby?: boolean;
  /** Pass raw inline HTML through to the rendered output (default: true). */
  allowDangerousHtml?: boolean;
  /** Optional string preprocessor executed before parsing (e.g. stripping legacy shortcodes). */
  preprocess?: (markdown: string) => string;
  /** Additional unified plugins appended right after parsing. */
  extraRemarkPlugins?: PluggableList;
  /** Additional rehype plugins appended after remark-rehype. */
  extraRehypePlugins?: PluggableList;
}

export interface MarkdownProcessor {
  render(markdown: string): Promise<string>;
}

/** Create a reusable Markdown → HTML processor aligned with `@horizon/astro-markdown`. */
export function createMarkdownProcessor(
  options: MarkdownProcessorOptions = {},
): MarkdownProcessor {
  const gfm = options.gfm ?? true;
  const directives = options.directives ?? true;
  const ruby = options.ruby ?? true;
  const allowDangerousHtml = options.allowDangerousHtml ?? true;

  const plugins: PluggableList = [remarkParse];

  if (options.extraRemarkPlugins?.length) {
    plugins.push(...options.extraRemarkPlugins);
  }
  if (gfm) {
    plugins.push(remarkGfm);
  }
  if (directives) {
    plugins.push(remarkDirective);
    if (ruby) {
      plugins.push(remarkRubyDirective);
    }
  }

  plugins.push([remarkRehype, { allowDangerousHtml }]);

  if (options.extraRehypePlugins?.length) {
    plugins.push(...options.extraRehypePlugins);
  }

  plugins.push([rehypeStringify, { allowDangerousHtml }]);

  const runner = unified().use(plugins).freeze();

  return {
    async render(markdown: string): Promise<string> {
      const source = options.preprocess
        ? options.preprocess(markdown)
        : markdown;
      const file = await runner.process(source);
      return String(file);
    },
  };
}
