/**
 * comments.ts — Lazy-load the Artalk comment widget.
 * Zero runtime npm deps. Artalk CSS+JS are injected from CDN with SRI only
 * when the comment container enters the viewport (or is clicked).
 *
 * CDN URLs + SRI sourced from src/lib/cdn.ts (zstatic primary, cdnjs fallback).
 * Assets are NOT loaded on page load — they are injected only when the
 * #artalk container scrolls into view (IntersectionObserver, 200 px margin)
 * or is clicked.
 *
 * Expected DOM:
 *   <div id="artalk" data-comments>…skeleton…</div>
 *
 * Exports:
 *   initComments()  — call once on DOMContentLoaded
 */

import { CDN, type CdnResource } from "../lib/cdn";
import { ARTALK_SERVER } from "../lib/site";
import site from "../../site.config";

const ARTALK_SITE = site.artalkSite;
const CSS_LOAD_TIMEOUT_MS = 3000;

// Resolve CDN entries at module load time (build-time constants via cdn.ts).
const ARTALK_CSS = CDN["artalk-css"];
const ARTALK_JS = CDN["artalk-js"];

// Minimal Artalk type surface — avoids importing the artalk package into the bundle.
// `opts` uses `unknown` values because Artalk's config bag accepts mixed
// primitives, DOM nodes, and optional nested objects.
interface ArtalkInstance {
  setDarkMode(value: boolean | "auto"): void;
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
  document.documentElement.classList.contains("night");

// ─── asset injection helpers ─────────────────────────────────────────────────

function injectCSS(res: CdnResource): Promise<void> {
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

    // Guard against slow or blocked stylesheets stalling widget init forever.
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

function injectJS(res: CdnResource): Promise<void> {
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

function showLoadError(container: HTMLElement, onRetry: () => void): void {
  const skeleton = container.querySelector<HTMLElement>(
    "[data-comments-skeleton]",
  );
  if (!skeleton) return;

  skeleton.setAttribute("aria-busy", "false");
  const status = skeleton.querySelector<HTMLElement>("[data-comments-status]");
  if (status) {
    status.textContent = "评论区加载失败，请检查网络后重试。";
  }

  const foot = skeleton.querySelector<HTMLElement>(".artalk-skeleton__foot");
  if (!foot) return;

  foot.querySelector(".artalk-skeleton__btn")?.remove();
  if (!foot.querySelector(".artalk-skeleton__retry")) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "artalk-skeleton__retry";
    btn.textContent = "点击重试";
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      btn.remove();
      skeleton.setAttribute("aria-busy", "true");
      if (status) status.textContent = "评论区重新加载中…";
      onRetry();
    });
    foot.appendChild(btn);
  }
}

// ─── Artalk init ─────────────────────────────────────────────────────────────

async function loadArtalk(container: HTMLElement): Promise<void> {
  // Fetch CSS and JS in parallel; wait for both so the widget never mounts
  // unstyled DOM before Artalk.css arrives.
  await Promise.all([injectCSS(ARTALK_CSS), injectJS(ARTALK_JS)]);

  const Artalk = window.Artalk;
  if (!Artalk) {
    throw new Error("Artalk global unavailable after script load");
  }

  const artalk = Artalk.init({
    el: container,
    // Invariant: pageKey MUST equal location.pathname. Historical comments were
    // imported with path-style page keys (url_resolver:false) — never derive
    // this from canonical / Astro.url / a normalised URL. trailingSlash:'always'
    // means the path carries a trailing slash, matching the imported data.
    pageKey: location.pathname,
    pageTitle: document.title,
    server: ARTALK_SERVER,
    site: ARTALK_SITE || undefined,
    // Lock UI copy to zh-CN so initial paint and network errors never flash English.
    // Gravatar mirror is intentionally left to backend Artalk config (useBackendConf).
    locale: "zh-CN",
    placeholder: "写下你的想法，支持 Markdown 语法…",
    noComment: "暂无评论，欢迎留下你的想法",
    flatMode: "auto",
    // Boolean, not 'auto': dark mode follows html.night, not prefers-color-scheme.
    darkMode: isNight(),
    // Show each commenter's OS + browser, parsed from the backend-stored User-Agent.
    uaBadge: true,
    imgUpload: false,
  });

  // Keep the widget in sync with runtime theme toggles (theme.ts flips
  // html.night). Zero coupling — we only observe the class attribute.
  new MutationObserver(() => artalk.setDarkMode(isNight())).observe(
    document.documentElement,
    {
      attributes: true,
      attributeFilter: ["class"],
    },
  );
}

// ─── public API ──────────────────────────────────────────────────────────────

/**
 * Observe the comment container with IntersectionObserver. Artalk assets are
 * fetched only when the element scrolls into view or is clicked.
 * Call once on DOMContentLoaded.
 */
export function initComments(): void {
  const container = document.querySelector<HTMLElement>("[data-comments]");
  if (!container) return;

  let loadingOrLoaded = false;

  const load = () => {
    if (loadingOrLoaded) return;
    loadingOrLoaded = true;
    loadArtalk(container)
      .then(() => {
        container.removeEventListener("click", load);
      })
      .catch((error) => {
        // `error` is typed `unknown` in catch callbacks; log and offer manual retry.
        console.error(error);
        loadingOrLoaded = false;
        showLoadError(container, load);
      });
  };

  // click fallback
  container.addEventListener("click", load);

  // IntersectionObserver — trigger 200 px before viewport edge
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
    // No IO support — load immediately
    load();
  }
}
