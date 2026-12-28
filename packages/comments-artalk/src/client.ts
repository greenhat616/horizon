/**
 * client.ts — Lazy-load the Artalk comment widget & attach `@horizon/ui`
 * shared rich-content styling + code card / terminal window enhancement.
 *
 * Zero runtime npm deps. Artalk CSS+JS are injected from CDN with SRI only
 * when the comment container enters the viewport (or is clicked).
 *
 * Uses type-safe CSS Module exports from `./styles/artalk-theme.module.css`
 * and `@horizon/ui/rich-content.module.css`, and reuses
 * `@horizon/astro-markdown/shell-lines` + the injected code-card copy listener
 * so comment Markdown matches post typography, rounded 8px tables, and
 * terminal code cards identically.
 */

import artalkStyles from "@horizon/comments-artalk/artalk-theme.module.css";
import richStyles from "@horizon/ui/rich-content.module.css";
import {
  classifyShellLines,
  resolveCodeFrame,
  shortLangLabel,
  terminalCaption,
} from "@horizon/astro-markdown/shell-lines";
import { ARTALK_CDN_ASSETS, type ArtalkCdnAsset } from "./cdn.ts";

const CSS_LOAD_TIMEOUT_MS = 3000;
const ARTALK_CSS = ARTALK_CDN_ASSETS["artalk-css"];
const ARTALK_JS = ARTALK_CDN_ASSETS["artalk-js"];
const SVG_NS = "http://www.w3.org/2000/svg";

export interface ArtalkClientOptions {
  readonly server: string;
  readonly site?: string;
  readonly locale?: string;
  readonly placeholder?: string;
  readonly noComment?: string;
  readonly flatMode?: boolean | "auto";
  readonly uaBadge?: boolean;
  readonly imgUpload?: boolean;
}

export interface ArtalkMountContext {
  readonly locale?: string;
  readonly i18n?: {
    readonly loading?: string;
    readonly loadFailed?: string;
    readonly reloading?: string;
    readonly retry?: string;
    readonly placeholder?: string;
    readonly noComment?: string;
    readonly copyCode?: string;
    readonly copyCommandsOnly?: string;
    readonly copyCommandsTitle?: string;
    readonly copied?: string;
  };
}

const DEFAULT_I18N = {
  loading: "评论区加载中…",
  loadFailed: "评论区加载失败，请检查网络后重试。",
  reloading: "评论区重新加载中…",
  retry: "点击重试",
  placeholder: "写下你的想法，支持 Markdown 语法…",
  noComment: "暂无评论，欢迎留下你的想法",
  copyCode: "复制代码",
  copyCommandsOnly: "仅复制命令",
  copyCommandsTitle: "仅复制命令（跳过输出与提示符）",
  copied: "已复制",
} as const;

type ResolvedI18n = {
  readonly [K in keyof typeof DEFAULT_I18N]: string;
};

// Minimal Artalk type surface — avoids importing the artalk package into the bundle.
// `opts` uses `unknown` values because Artalk's config bag accepts mixed
// primitives, DOM nodes, and optional nested objects.
interface ArtalkInstance {
  setDarkMode(value: boolean | "auto"): void;
  on?(event: string, handler: () => void): void;
  destroy(): void;
}
interface ArtalkStatic {
  init(opts: Record<string, unknown>): ArtalkInstance;
}

declare global {
  interface Window {
    Artalk?: ArtalkStatic;
  }
}

const isNight = (): boolean =>
  document.documentElement.classList.contains("night") ||
  document.documentElement.classList.contains("dark");

function resolveI18n(context?: ArtalkMountContext): ResolvedI18n {
  const custom = context?.i18n;
  return {
    loading: custom?.loading ?? DEFAULT_I18N.loading,
    loadFailed: custom?.loadFailed ?? DEFAULT_I18N.loadFailed,
    reloading: custom?.reloading ?? DEFAULT_I18N.reloading,
    retry: custom?.retry ?? DEFAULT_I18N.retry,
    placeholder: custom?.placeholder ?? DEFAULT_I18N.placeholder,
    noComment: custom?.noComment ?? DEFAULT_I18N.noComment,
    copyCode: custom?.copyCode ?? DEFAULT_I18N.copyCode,
    copyCommandsOnly: custom?.copyCommandsOnly ?? DEFAULT_I18N.copyCommandsOnly,
    copyCommandsTitle:
      custom?.copyCommandsTitle ?? DEFAULT_I18N.copyCommandsTitle,
    copied: custom?.copied ?? DEFAULT_I18N.copied,
  };
}

// ─── shared rich-content & code-card DOM enhancement for Artalk ──────────────

function createSvgIcon(kind: "copy" | "done"): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "14");
  svg.setAttribute("height", "14");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", kind === "done" ? "2.2" : "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", `code-card__icon code-card__icon--${kind}`);

  if (kind === "copy") {
    const rect = document.createElementNS(SVG_NS, "rect");
    rect.setAttribute("x", "9");
    rect.setAttribute("y", "9");
    rect.setAttribute("width", "13");
    rect.setAttribute("height", "13");
    rect.setAttribute("rx", "2");
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute(
      "d",
      "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1",
    );
    svg.append(rect, path);
  } else {
    const poly = document.createElementNS(SVG_NS, "polyline");
    poly.setAttribute("points", "20 6 9 17 4 12");
    svg.append(poly);
  }

  return svg;
}

function buildCopySlot(
  lang: string,
  commandsOnly: boolean,
  i18n: ResolvedI18n,
): HTMLDivElement {
  const slot = document.createElement("div");
  slot.className = "code-card__slot";

  const langEl = document.createElement("span");
  langEl.className = "code-card__lang";
  langEl.textContent = shortLangLabel(lang);

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "code-card__copy";
  btn.setAttribute(
    "aria-label",
    commandsOnly ? i18n.copyCommandsOnly : i18n.copyCode,
  );
  btn.title = commandsOnly ? i18n.copyCommandsTitle : i18n.copyCode;
  if (commandsOnly) {
    btn.dataset.copyMode = "commands";
  }

  const label = document.createElement("span");
  label.className = "code-card__copied-label";
  label.textContent = i18n.copied;

  btn.append(createSvgIcon("copy"), createSvgIcon("done"), label);
  slot.append(langEl, btn);
  return slot;
}

function detectCodeLang(codeEl: HTMLElement): string {
  for (const cls of Array.from(codeEl.classList)) {
    const match = cls.match(/^(?:language|lang)-([a-z0-9_+-]+)$/i);
    if (match?.[1]) return match[1].toLowerCase();
  }
  return "text";
}

function upgradeCommentCodeBlock(
  pre: HTMLPreElement,
  i18n: ResolvedI18n,
): void {
  if (pre.dataset.hzCodeUpgraded === "1" || pre.closest(".code-card")) return;

  const code = pre.querySelector("code");
  if (!code) return;

  pre.dataset.hzCodeUpgraded = "1";
  const rawText = code.textContent ?? "";
  const lang = detectCodeLang(code);
  const resolved = resolveCodeFrame(rawText, lang);

  const figure = document.createElement("figure");
  figure.dataset.lang = lang;
  figure.dataset.frame = resolved.frame;

  if (resolved.frame === "terminal") {
    const shell = classifyShellLines(rawText, lang);
    figure.className = "code-card code-card--terminal";
    figure.dataset.shellMode = shell.mode;
    pre.classList.add("shell-prompt");

    // Rebuild line spans using textContent (XSS-safe) with non-copyable CSS prompts.
    const rawLines = rawText
      .replace(/\r\n/g, "\n")
      .replace(/\n$/, "")
      .split("\n");
    const frag = document.createDocumentFragment();

    rawLines.forEach((lineText, idx) => {
      const info = shell.lines[idx];
      const span = document.createElement("span");
      span.className = info ? `line line--${info.kind}` : "line";
      if (info?.kind === "cmd" && info.prompt) {
        span.dataset.prompt = info.prompt;
      }
      span.textContent =
        info && info.stripLength > 0
          ? lineText.slice(info.stripLength)
          : lineText;
      frag.appendChild(span);
      if (idx < rawLines.length - 1) {
        frag.appendChild(document.createTextNode("\n"));
      }
    });
    code.replaceChildren(frag);

    const bar = document.createElement("div");
    bar.className = "code-card__bar";

    const dots = document.createElement("span");
    dots.className = "code-card__dots";
    dots.setAttribute("aria-hidden", "true");
    dots.append(
      document.createElement("i"),
      document.createElement("i"),
      document.createElement("i"),
    );

    const caption = document.createElement("span");
    caption.className = "code-card__caption";
    caption.textContent = terminalCaption(lang);

    bar.append(
      dots,
      caption,
      buildCopySlot(lang, shell.mode === "session", i18n),
    );
    pre.replaceWith(figure);
    figure.append(bar, pre);
    return;
  }

  figure.className = "code-card code-card--bare";
  pre.replaceWith(figure);
  figure.append(buildCopySlot(lang, false, i18n), pre);
}

/**
 * Attach `@horizon/ui` shared rich-content classes, scroll-wrap rounded tables,
 * and upgrade `pre > code` blocks inside Artalk comments and live preview.
 */
function enhanceArtalkMarkdown(root: ParentNode, i18n: ResolvedI18n): void {
  const containers = root.querySelectorAll<HTMLElement>(
    ".atk-content, .atk-editor-plug-preview",
  );

  for (const el of containers) {
    if (!el.classList.contains(richStyles.richContent)) {
      el.classList.add(richStyles.richContent, richStyles.compact);
    }

    for (const table of el.querySelectorAll("table")) {
      if (table.parentElement?.classList.contains("hz-table-scroll")) continue;
      const wrap = document.createElement("div");
      wrap.className = "hz-table-scroll";
      table.replaceWith(wrap);
      wrap.appendChild(table);
    }

    for (const pre of el.querySelectorAll("pre")) {
      upgradeCommentCodeBlock(pre, i18n);
    }
  }
}

// ─── asset injection helpers ─────────────────────────────────────────────────

function injectCSS(res: ArtalkCdnAsset): Promise<void> {
  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLLinkElement>(
      `link[href="${res.primary}"], link[href="${res.fallback}"]`,
    );
    if (existing) {
      resolve();
      return;
    }

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve();
    };

    const timer = window.setTimeout(finish, CSS_LOAD_TIMEOUT_MS);

    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = res.primary;
    link.integrity = res.integrity;
    link.crossOrigin = res.crossorigin;
    link.onload = finish;
    link.onerror = () => {
      link.remove();
      const fb = document.createElement("link");
      fb.rel = "stylesheet";
      fb.href = res.fallback;
      fb.integrity = res.integrity;
      fb.crossOrigin = res.crossorigin;
      fb.onload = finish;
      fb.onerror = finish;
      document.head.appendChild(fb);
    };
    document.head.appendChild(link);
  });
}

function injectJS(res: ArtalkCdnAsset): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.Artalk) {
      resolve();
      return;
    }
    const script = document.createElement("script");
    script.src = res.primary;
    script.integrity = res.integrity;
    script.crossOrigin = res.crossorigin;
    script.async = false;
    script.onerror = () => {
      script.remove();
      const fb = document.createElement("script");
      fb.src = res.fallback;
      fb.integrity = res.integrity;
      fb.crossOrigin = res.crossorigin;
      fb.onload = () => resolve();
      fb.onerror = () => {
        fb.remove();
        reject(new Error("Artalk JS failed to load from both CDNs"));
      };
      document.head.appendChild(fb);
    };
    script.onload = () => resolve();
    document.head.appendChild(script);
  });
}

// ─── skeleton error / retry UI ───────────────────────────────────────────────

function showLoadError(
  container: HTMLElement,
  i18n: ResolvedI18n,
  onRetry: () => void,
): void {
  const skeleton = container.querySelector<HTMLElement>(
    "[data-comments-skeleton]",
  );
  if (!skeleton) return;

  skeleton.setAttribute("aria-busy", "false");
  const status = skeleton.querySelector<HTMLElement>("[data-comments-status]");
  if (status) {
    status.textContent = i18n.loadFailed;
  }

  const foot = skeleton.querySelector<HTMLElement>("[data-comments-foot]");
  if (!foot) return;

  foot.querySelector("[data-comments-placeholder-btn]")?.remove();
  if (!foot.querySelector("[data-comments-retry]")) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = artalkStyles.retryBtn;
    btn.setAttribute("data-comments-retry", "");
    btn.textContent = i18n.retry;
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      btn.remove();
      skeleton.setAttribute("aria-busy", "true");
      if (status) status.textContent = i18n.reloading;
      onRetry();
    });
    foot.appendChild(btn);
  }
}

// ─── Artalk init ─────────────────────────────────────────────────────────────

async function loadArtalk(
  container: HTMLElement,
  options: ArtalkClientOptions,
  context: ArtalkMountContext | undefined,
  i18n: ResolvedI18n,
): Promise<void> {
  await Promise.all([injectCSS(ARTALK_CSS), injectJS(ARTALK_JS)]);

  const Artalk = window.Artalk;
  if (!Artalk) {
    throw new Error("Artalk global unavailable after script load");
  }

  const artalk = Artalk.init({
    el: container,
    // Invariant: pageKey MUST equal location.pathname.
    pageKey: location.pathname,
    pageTitle: document.title,
    server: options.server,
    site: options.site || undefined,
    locale: options.locale ?? context?.locale ?? "zh-CN",
    placeholder: options.placeholder ?? i18n.placeholder,
    noComment: options.noComment ?? i18n.noComment,
    flatMode: options.flatMode ?? "auto",
    darkMode: isNight(),
    uaBadge: options.uaBadge ?? true,
    imgUpload: options.imgUpload ?? false,
  });

  const syncMarkdown = () => enhanceArtalkMarkdown(container, i18n);
  artalk.on?.("comment-rendered", syncMarkdown);
  artalk.on?.("list-fetched", syncMarkdown);
  syncMarkdown();

  // Catch nested replies, load-more batches, and live editor Markdown preview.
  let rafId = 0;
  new MutationObserver(() => {
    if (rafId) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = 0;
      syncMarkdown();
    });
  }).observe(container, { childList: true, subtree: true });

  new MutationObserver(() => artalk.setDarkMode(isNight())).observe(
    document.documentElement,
    {
      attributes: true,
      attributeFilter: ["class"],
    },
  );
}

// ─── public API ──────────────────────────────────────────────────────────────

export function mount(
  container: HTMLElement,
  options: ArtalkClientOptions,
  context?: ArtalkMountContext,
): void {
  const i18n = resolveI18n(context);
  let loadingOrLoaded = false;

  const load = () => {
    if (loadingOrLoaded) return;
    loadingOrLoaded = true;
    loadArtalk(container, options, context, i18n)
      .then(() => {
        container.removeEventListener("click", load);
      })
      .catch((error) => {
        // `error` is typed `unknown` in catch callbacks; log and offer manual retry.
        console.error(error);
        loadingOrLoaded = false;
        showLoadError(container, i18n, load);
      });
  };

  container.addEventListener("click", load);

  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          io.disconnect();
          load();
        }
      },
      { rootMargin: "200px" },
    );
    io.observe(container);
  } else {
    load();
  }
}
