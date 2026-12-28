/**
 * @horizon/astro-markdown — Configurable Astro integration unifying the Markdown,
 * Remark, Rehype, and Shiki code-card / terminal pipeline.
 *
 * Hooks into `astro:config:setup`:
 *   - Assembles remark/rehype plugins via Astro v7's native `markdown.processor: unified(...)`
 *   - Wires the 4-variant `.code-card` + Traffic Light terminal Shiki transformer
 *   - Injects the delegated `.code-card` copy listener via `injectScript("page", ...)`
 *   - Exposes `extraRemarkPlugins`, `extraRehypePlugins`, and `shikiTransformers`
 *     so host sites can layer site-specific shortcodes or custom Shiki transformers
 *     cleanly without forking the package.
 */

import { fileURLToPath } from "node:url";
import type { AstroIntegration } from "astro";
import {
  isUnifiedProcessor,
  unified as astroUnified,
  type RehypePlugins,
  type RemarkPlugins,
  type ShikiConfig,
} from "@astrojs/markdown-remark";
import type { ShikiTransformer } from "shiki";
import rehypeCodeGroup from "rehype-code-group";
import remarkDirective from "remark-directive";
import remarkRubyDirective from "remark-ruby-directive";
import {
  transformerCodeCard,
  type CodeCardTransformerOptions,
} from "./code-card.ts";
import {
  rehypeFootnoteRefs,
  type FootnoteRefsOptions,
} from "./footnote-refs.ts";
import { remarkHugoShortcodes, type HugoCompatOptions } from "./hugo-compat.ts";
import {
  remarkModifiedTime,
  type ModifiedTimeOptions,
} from "./modified-time.ts";
import { rehypeReadingTime, type ReadingTimeOptions } from "./reading-time.ts";
import { rehypeTableWrap, type TableWrapOptions } from "./table-wrap.ts";

export {
  transformerCodeCard,
  type CodeCardTransformerOptions,
} from "./code-card.ts";
export {
  copyText,
  initCodeCard,
  type CodeCardClientOptions,
} from "./code-card-client.ts";
export {
  classifyShellLines,
  parseCodeMeta,
  resolveCodeFrame,
  SHORT_LANG_LABELS,
  shortLangLabel,
  TERMINAL_LANGS,
  terminalCaption,
  type CodeFrameKind,
  type ParsedCodeMeta,
  type ResolvedCodeFrame,
  type ShellClassification,
  type ShellLineInfo,
  type ShellLineKind,
  type ShellMode,
} from "./shell-lines.ts";
export { rehypeTableWrap, type TableWrapOptions } from "./table-wrap.ts";
export {
  rehypeFootnoteRefs,
  type FootnoteRefsOptions,
} from "./footnote-refs.ts";
export {
  remarkHugoShortcodes,
  stripShortcodes,
  type HugoCompatOptions,
} from "./hugo-compat.ts";
export {
  DEFAULT_IGNORE_REVS_FILE,
  DEFAULT_SKIP_COMMIT_PATTERN,
  remarkModifiedTime,
  type ModifiedTimeOptions,
} from "./modified-time.ts";
export {
  createMarkdownProcessor,
  type MarkdownProcessor,
  type MarkdownProcessorOptions,
} from "./processor.ts";
export {
  countWordsHugo,
  countWordsStandard,
  formatReadingTime,
  rehypeReadingTime,
  type ReadingTimeOptions,
} from "./reading-time.ts";

export interface CodeCardOptions extends CodeCardTransformerOptions {
  /** Enable the `.code-card` Shiki transformer (default: true). */
  enabled?: boolean;
  /** Enable `rehype-code-group` for VitePress-style `::: code-group` tabs (default: true). */
  codeGroup?: boolean;
  /** Inject delegated copy-to-clipboard listener via `injectScript("page")` (default: true). */
  injectCopyScript?: boolean;
}

export interface DirectivesOptions {
  /** Enable `remark-directive` (default: true). */
  enabled?: boolean;
  /** Enable `remark-ruby-directive` (`:ruby[base]{rt}`) (default: true). */
  ruby?: boolean;
}

export interface ShikiOptions {
  themes?: ShikiConfig["themes"];
  defaultColor?: ShikiConfig["defaultColor"];
  langAlias?: ShikiConfig["langAlias"];
  /** Additional Shiki transformers appended after the built-in code-card transformer. */
  transformers?: ShikiTransformer[];
}

export interface HorizonMarkdownOptions {
  /** `.code-card` / terminal frame, `rehype-code-group`, and client copy injection (false to disable). */
  codeCard?: CodeCardOptions | false;
  /** Responsive scroll wrapper for Markdown `<table>` elements (false to disable). */
  tableWrap?: TableWrapOptions | false;
  /** Shiki dual themes, language aliases, and extra transformers. */
  shiki?: ShikiOptions;
  /** HAST reading-time plugin (false to disable). */
  readingTime?: ReadingTimeOptions | false;
  /** Git last-modified remark plugin with `[skip lastmod]` / ignore-revs protection (false to disable). */
  modifiedTime?: ModifiedTimeOptions | false;
  /** GFM footnote reference pill class plugin (false to disable). */
  footnoteRefs?: FootnoteRefsOptions | false;
  /** `remark-directive` + `remark-ruby-directive` support (false to disable). */
  directives?: DirectivesOptions | false;
  /** Optional Hugo shortcode compatibility pre-processor (default: false). */
  hugoCompat?: boolean | HugoCompatOptions;
  /** Remark plugins prepended BEFORE directives & modifiedTime (e.g. site-specific shortcodes). */
  extraRemarkPlugins?: RemarkPlugins;
  /** Rehype plugins appended AFTER built-in rehype plugins. */
  extraRehypePlugins?: RehypePlugins;
  /** Shorthand for extra Shiki transformers appended after code-card. */
  shikiTransformers?: ShikiTransformer[];
}

/** Astro integration assembling the Horizon Markdown, Remark, Rehype, and Shiki pipeline. */
export function horizonMarkdown(
  options: HorizonMarkdownOptions = {},
): AstroIntegration {
  return {
    name: "@horizon/astro-markdown",
    hooks: {
      "astro:config:setup": ({ config, updateConfig, injectScript }) => {
        const remarkPlugins: RemarkPlugins = [];
        const rehypePlugins: RehypePlugins = [];
        const transformers: ShikiTransformer[] = [];

        // 1. Optional Hugo shortcode compatibility + host-supplied remark plugins
        if (options.hugoCompat) {
          const hugoOpts =
            typeof options.hugoCompat === "object" ? options.hugoCompat : {};
          remarkPlugins.push([remarkHugoShortcodes, hugoOpts]);
        }
        if (options.extraRemarkPlugins?.length) {
          remarkPlugins.push(...options.extraRemarkPlugins);
        }

        // 2. Directives (remark-directive + remark-ruby-directive)
        if (options.directives !== false) {
          const dirOpts = options.directives ?? {};
          if (dirOpts.enabled !== false) {
            remarkPlugins.push(remarkDirective);
            if (dirOpts.ruby !== false) {
              remarkPlugins.push(remarkRubyDirective);
            }
          }
        }

        // 3. Git last-modified time (with [skip lastmod] & ignore-revs protection)
        if (options.modifiedTime !== false) {
          remarkPlugins.push([remarkModifiedTime, options.modifiedTime ?? {}]);
        }

        // 4. Code-card & rehype-code-group
        const codeCardOpts: CodeCardOptions | false =
          options.codeCard === false ? false : (options.codeCard ?? {});

        if (codeCardOpts !== false) {
          if (codeCardOpts.codeGroup !== false) {
            rehypePlugins.push(rehypeCodeGroup);
          }
          if (codeCardOpts.enabled !== false) {
            transformers.push(
              transformerCodeCard({
                lineNumbers: codeCardOpts.lineNumbers,
                terminal: codeCardOpts.terminal,
                langLabels: codeCardOpts.langLabels,
                copyLabel: codeCardOpts.copyLabel,
                commandsCopyLabel: codeCardOpts.commandsCopyLabel,
                commandsCopyTitle: codeCardOpts.commandsCopyTitle,
                copiedLabel: codeCardOpts.copiedLabel,
              }),
            );
          }
        }

        // 5. Responsive table wrapper, reading time, and footnote refs
        if (options.tableWrap !== false) {
          rehypePlugins.push([rehypeTableWrap, options.tableWrap ?? {}]);
        }
        if (options.readingTime !== false) {
          rehypePlugins.push([rehypeReadingTime, options.readingTime ?? {}]);
        }
        if (options.footnoteRefs !== false) {
          rehypePlugins.push([rehypeFootnoteRefs, options.footnoteRefs ?? {}]);
        }

        // 6. Host-supplied rehype plugins & extra Shiki transformers
        if (options.extraRehypePlugins?.length) {
          rehypePlugins.push(...options.extraRehypePlugins);
        }
        if (options.shiki?.transformers?.length) {
          transformers.push(...options.shiki.transformers);
        }
        if (options.shikiTransformers?.length) {
          transformers.push(...options.shikiTransformers);
        }

        const existingMarkdown = config.markdown ?? {};
        const existingShiki = existingMarkdown.shikiConfig ?? {};
        const existingProcessor = existingMarkdown.processor;
        const existingUnifiedOpts =
          existingProcessor && isUnifiedProcessor(existingProcessor)
            ? existingProcessor.options
            : undefined;

        updateConfig({
          markdown: {
            processor: astroUnified({
              ...existingUnifiedOpts,
              remarkPlugins: [
                ...(existingUnifiedOpts?.remarkPlugins ?? []),
                ...remarkPlugins,
              ],
              rehypePlugins: [
                ...(existingUnifiedOpts?.rehypePlugins ?? []),
                ...rehypePlugins,
              ],
            }),
            shikiConfig: {
              ...existingShiki,
              ...(options.shiki?.themes
                ? { themes: options.shiki.themes }
                : {}),
              ...(options.shiki?.defaultColor !== undefined
                ? { defaultColor: options.shiki.defaultColor }
                : {}),
              ...(options.shiki?.langAlias
                ? {
                    langAlias: {
                      ...existingShiki.langAlias,
                      ...options.shiki.langAlias,
                    },
                  }
                : {}),
              transformers: [
                ...(existingShiki.transformers ?? []),
                ...transformers,
              ],
            },
          },
        });

        // 7. Automatically inject delegated copy listener into every page.
        // Resolve the compiled client module relative to `import.meta.url` so
        // strict pnpm isolation (`shamefully-hoist=false`) works even when
        // `@horizon/astro-markdown` is an indirect dependency of a theme package.
        if (
          codeCardOpts !== false &&
          codeCardOpts.enabled !== false &&
          codeCardOpts.injectCopyScript !== false
        ) {
          const clientPath = fileURLToPath(
            new URL("./code-card-client.mjs", import.meta.url),
          ).replaceAll("\\", "/");
          injectScript(
            "page",
            `import { initCodeCard } from ${JSON.stringify(clientPath)}; initCodeCard();`,
          );
        }
      },
    },
  };
}

export default horizonMarkdown;
