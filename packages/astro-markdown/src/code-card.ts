/**
 * code-card.ts — Configurable Shiki transformer implementing the 4-variant
 * `@horizon/ui` code family:
 *   1. Bare untitled code card (`.code-card--bare`): no heavy top bar, floating
 *      top-right `.code-card__slot` (desktop hover morph: quiet lang badge ->
 *      SVG copy button; mobile/touch: persistent compact copy button).
 *   2. Titled code file card (`.code-card`): clean header bar with file title
 *      left + `.code-card__slot` right + CSS counter line numbers.
 *   3. Terminal window card (`.code-card--terminal`): decorative Traffic Light
 *      dots + window caption + `.code-card__slot` right + non-copyable CSS
 *      `::before` Shell prompts powered by `./shell-lines.ts` (6-rule multi-line
 *      lexer, session prompt-stripping, and commands-only copy).
 *   4. Code Group (`.rehype-code-group`): composes seamlessly with
 *      `rehype-code-group` including Windows Terminal bottom-connected tabs.
 */

import type { ShikiTransformer } from "shiki";
import type { Element, ElementContent, Properties, Text } from "hast";
import {
  classifyShellLines,
  resolveCodeFrame,
  shortLangLabel,
  terminalCaption,
  type ResolvedCodeFrame,
  type ShellClassification,
} from "./shell-lines.ts";

export interface CodeCardTransformerOptions {
  /** Enable CSS-counter line numbers on titled code cards unless `no-line-numbers` is set (default: true). */
  lineNumbers?: boolean;
  /** Enable Expressive-Code-style terminal window routing & Shell line lexing (default: true). */
  terminal?: boolean;
  /** Custom compact language badge overrides merged over `SHORT_LANG_LABELS`. */
  langLabels?: Record<string, string>;
  /** Accessible `aria-label` on standard copy buttons (default: "复制代码"). */
  copyLabel?: string;
  /** Accessible `aria-label` on session commands-only copy buttons (default: "仅复制命令"). */
  commandsCopyLabel?: string;
  /** Tooltip `title` on session commands-only copy buttons (default: "仅复制命令（跳过输出与提示符）"). */
  commandsCopyTitle?: string;
  /** Inline feedback label shown after copy (default: "已复制"). */
  copiedLabel?: string;
}

const h = (
  tagName: string,
  properties: Properties = {},
  children: ElementContent[] = [],
): Element => ({
  type: "element",
  tagName,
  properties,
  children,
});

const t = (value: string): Text => ({ type: "text", value });

function icon(kind: "copy" | "done"): Element {
  const base: Properties = {
    viewBox: "0 0 24 24",
    width: "14",
    height: "14",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: kind === "done" ? "2.2" : "2",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true",
  };
  if (kind === "copy") {
    return h(
      "svg",
      { ...base, className: ["code-card__icon", "code-card__icon--copy"] },
      [
        h("rect", { x: "9", y: "9", width: "13", height: "13", rx: "2" }),
        h("path", {
          d: "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1",
        }),
      ],
    );
  }
  return h(
    "svg",
    { ...base, className: ["code-card__icon", "code-card__icon--done"] },
    [h("polyline", { points: "20 6 9 17 4 12" })],
  );
}

function toClassList(className: Properties[string]): string[] {
  if (Array.isArray(className)) return className.map(String);
  if (typeof className === "string") {
    return className.split(/\s+/).filter(Boolean);
  }
  return [];
}

/**
 * Strip `count` leading characters across the leading text nodes of a Shiki
 * `.line` element so handwritten prompts (`❯ `, `$ `, `gpg> `) are replaced
 * cleanly by non-copyable CSS `::before` prompts without breaking token spans.
 */
function stripLeadingChars(node: Element, count: number): void {
  let remaining = count;

  function walk(children: ElementContent[]): ElementContent[] {
    const out: ElementContent[] = [];
    for (const child of children) {
      if (remaining <= 0) {
        out.push(child);
        continue;
      }
      if (child.type === "text") {
        if (child.value.length <= remaining) {
          remaining -= child.value.length;
        } else {
          out.push({ type: "text", value: child.value.slice(remaining) });
          remaining = 0;
        }
      } else if (child.type === "element") {
        const nextChildren = walk(child.children);
        if (nextChildren.length > 0) {
          out.push({ ...child, children: nextChildren });
        }
      } else {
        out.push(child);
      }
    }
    return out;
  }

  node.children = walk(node.children);
}

interface BlockPlan {
  lang: string;
  resolved: ResolvedCodeFrame;
  shell?: ShellClassification;
}

/** Create a Shiki transformer wrapping `<pre>` blocks in `.code-card` figures. */
export function transformerCodeCard(
  options: CodeCardTransformerOptions = {},
): ShikiTransformer {
  const defaultLineNumbers = options.lineNumbers ?? true;
  const terminalEnabled = options.terminal ?? true;
  const copyLabel = options.copyLabel ?? "复制代码";
  const commandsCopyLabel = options.commandsCopyLabel ?? "仅复制命令";
  const commandsCopyTitle =
    options.commandsCopyTitle ?? "仅复制命令（跳过输出与提示符）";
  const copiedLabel = options.copiedLabel ?? "已复制";
  const langLabels = options.langLabels;

  const plans = new WeakMap<object, BlockPlan>();

  function buildSlot(lang: string, commandsOnly: boolean): Element {
    const btnProps: Properties = {
      type: "button",
      className: ["code-card__copy"],
      "aria-label": commandsOnly ? commandsCopyLabel : copyLabel,
      title: commandsOnly ? commandsCopyTitle : copyLabel,
    };
    if (commandsOnly) {
      btnProps["data-copy-mode"] = "commands";
    }

    return h("div", { className: ["code-card__slot"] }, [
      h("span", { className: ["code-card__lang"] }, [
        t(shortLangLabel(lang, langLabels)),
      ]),
      h("button", btnProps, [
        icon("copy"),
        icon("done"),
        h("span", { className: ["code-card__copied-label"] }, [t(copiedLabel)]),
      ]),
    ]);
  }

  function getPlan(
    metaBag: object,
    source: string,
    rawLang: string | undefined,
    rawMeta: string | undefined,
  ): BlockPlan {
    const cached = plans.get(metaBag);
    if (cached) return cached;

    const lang = String(rawLang || "text").toLowerCase();
    const baseResolved = resolveCodeFrame(source, lang, rawMeta ?? "");
    const resolved: ResolvedCodeFrame =
      !terminalEnabled && baseResolved.frame === "terminal"
        ? {
            ...baseResolved,
            frame: "code",
            isBare: !baseResolved.title,
          }
        : baseResolved;

    const shell =
      resolved.frame === "terminal"
        ? classifyShellLines(source, lang)
        : undefined;

    const plan: BlockPlan = { lang, resolved, shell };
    plans.set(metaBag, plan);
    return plan;
  }

  return {
    name: "horizon-code-card",

    line(node, lineNumber) {
      const plan = getPlan(
        this.meta,
        this.source,
        this.options.lang,
        this.options.meta?.__raw,
      );
      if (!plan.shell) return;

      const info = plan.shell.lines[lineNumber - 1];
      if (!info) return;

      const cls = toClassList(node.properties.className);
      cls.push(`line--${info.kind}`);
      node.properties.className = cls;

      if (info.kind === "cmd" && info.prompt) {
        node.properties["data-prompt"] = info.prompt;
      }

      if (info.stripLength > 0) {
        stripLeadingChars(node, info.stripLength);
      }
    },

    root(root) {
      const pre = root.children.find(
        (node): node is Element =>
          node.type === "element" && node.tagName === "pre",
      );
      if (!pre) return;

      const plan = getPlan(
        this.meta,
        this.source,
        this.options.lang,
        this.options.meta?.__raw,
      );
      const { lang, resolved, shell } = plan;

      const preCls = toClassList(pre.properties.className);
      if (resolved.frame === "terminal") {
        if (!preCls.includes("shell-prompt")) preCls.push("shell-prompt");
      } else if (
        defaultLineNumbers &&
        !resolved.noLineNumbers &&
        !preCls.includes("line-numbers")
      ) {
        preCls.push("line-numbers");
      }
      pre.properties.className = preCls;

      const figureClasses = ["code-card"];
      const figureProps: Properties = {
        className: figureClasses,
        "data-lang": lang,
        "data-frame": resolved.frame,
      };

      if (resolved.frame === "terminal") {
        figureClasses.push("code-card--terminal");
        const mode = shell?.mode ?? "command";
        figureProps["data-shell-mode"] = mode;

        const bar = h("div", { className: ["code-card__bar"] }, [
          h("span", { className: ["code-card__dots"], "aria-hidden": "true" }, [
            h("i"),
            h("i"),
            h("i"),
          ]),
          h("span", { className: ["code-card__caption"] }, [
            t(resolved.title || terminalCaption(lang)),
          ]),
          buildSlot(lang, mode === "session"),
        ]);

        root.children = [h("figure", figureProps, [bar, pre])];
        return;
      }

      if (resolved.isBare) {
        figureClasses.push("code-card--bare");
        root.children = [
          h("figure", figureProps, [buildSlot(lang, false), pre]),
        ];
        return;
      }

      // Titled code file card (`frame="code"` + `title="..."`).
      const bar = h("div", { className: ["code-card__bar"] }, [
        h("span", { className: ["code-card__title"] }, [
          t(resolved.title ?? shortLangLabel(lang, langLabels)),
        ]),
        buildSlot(lang, false),
      ]);

      root.children = [h("figure", figureProps, [bar, pre])];
    },
  };
}

export default transformerCodeCard;
