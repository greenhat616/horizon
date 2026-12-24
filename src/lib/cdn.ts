/**
 * CDN resource registry.
 *
 * Policy: zstatic (s4.zstatic.net) is primary, cdnjs is fallback.
 * Banned CDNs are listed in BANNED_CDN — never use them.
 * Update both URLs together and verify the SHA-384 digest on both hosts.
 */

export interface CdnResource {
  /** Primary URL (zstatic) */
  primary: string;
  /** Fallback URL (cdnjs) */
  fallback: string;
  /** SRI integrity hash */
  integrity: string;
  crossorigin: "anonymous";
  /** 'script' | 'style' — hints for the consumer */
  type: "script" | "style";
}

/** CDN providers that are permanently banned (compromised / injected). */
export const BANNED_CDN = ["staticfile", "bytecdntp", "bootcdn"] as const;

/** Validate that a URL does not reference a banned CDN provider. */
export function assertNoBannedCdn(url: string): void {
  for (const banned of BANNED_CDN) {
    if (url.toLowerCase().includes(banned)) {
      throw new Error(`Banned CDN provider "${banned}" found in URL: ${url}`);
    }
  }
}

/** Return true when the URL contains a banned CDN provider. */
export function isBannedCdn(url: string): boolean {
  return BANNED_CDN.some((b) => url.toLowerCase().includes(b));
}

/**
 * External CDN resource registry.
 * Keys match the logical name used across components and scripts.
 * Each primary/fallback pair must serve byte-identical files for SRI.
 *
 * Removed entries (no longer used in this Astro build):
 *   js-cookie   — replaced by native document.cookie in theme.ts
 *   vue-disqus  — Vue dependency dropped; Artalk is the sole comment system
 *   waline-css/js — replaced by Artalk
 *   twikoo-js   — comment system not in use
 *   gitalk-css/js — comment system not in use
 */
export const CDN: Record<string, CdnResource> = {
  // ── Artalk (comments) ─────────────────────────────────────────────────
  "artalk-css": {
    primary: "https://s4.zstatic.net/ajax/libs/artalk/2.11.0/Artalk.css",
    fallback: "https://cdnjs.cloudflare.com/ajax/libs/artalk/2.11.0/Artalk.css",
    integrity:
      "sha384-alL9I9Tj91ae62Ev4bMJAwbycxozszeF2ypultpHf1kRLRwi8tz72T2VLrG8SL33",
    crossorigin: "anonymous",
    type: "style",
  },
  "artalk-js": {
    primary: "https://s4.zstatic.net/ajax/libs/artalk/2.11.0/Artalk.js",
    fallback: "https://cdnjs.cloudflare.com/ajax/libs/artalk/2.11.0/Artalk.js",
    integrity:
      "sha384-S0KsRcHuD0K7LSeayi+gCVPY9SydTX5ZSziYS+OaaXxZZaIzZ10BXeXJ9fdyZ7Tc",
    crossorigin: "anonymous",
    type: "script",
  },

  // ── KaTeX ─────────────────────────────────────────────────────────────
  "katex-css": {
    primary: "https://s4.zstatic.net/ajax/libs/KaTeX/0.19.1/katex.min.css",
    fallback:
      "https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.19.1/katex.min.css",
    integrity:
      "sha384-WwGtaC6ywCHxA5cstpj/3+xIZvTez8dq2IcBQaXRkenHZ7FVVq1ZROtURwfbtTlG",
    crossorigin: "anonymous",
    type: "style",
  },
  "katex-js": {
    primary: "https://s4.zstatic.net/ajax/libs/KaTeX/0.19.1/katex.min.js",
    fallback:
      "https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.19.1/katex.min.js",
    integrity:
      "sha384-a1WQdjRj162i159OYq041X6I4K8NenkrI09LlPmiHg0YOb7CR+wJOraXwK9abpnE",
    crossorigin: "anonymous",
    type: "script",
  },
  "katex-auto-render": {
    primary:
      "https://s4.zstatic.net/ajax/libs/KaTeX/0.19.1/contrib/auto-render.min.js",
    fallback:
      "https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.19.1/contrib/auto-render.min.js",
    integrity:
      "sha384-bjyGPfbij8/NDKJhSGZNP/khQVgtHUE5exjm4Ydllo42FwIgYsdLO2lXGmRBf5Mz",
    crossorigin: "anonymous",
    type: "script",
  },

  // ── ViewerJS ──────────────────────────────────────────────────────────
  "viewerjs-css": {
    primary: "https://s4.zstatic.net/ajax/libs/viewerjs/1.15.2/viewer.min.css",
    fallback:
      "https://cdnjs.cloudflare.com/ajax/libs/viewerjs/1.15.2/viewer.min.css",
    integrity:
      "sha384-BSBuKICRQ2XNfYlPRYkFjFP6NUWgmM8f2CtD4N71dVMc2o1OE0vyD3Aqsy7fuB4j",
    crossorigin: "anonymous",
    type: "style",
  },
  "viewerjs-js": {
    primary: "https://s4.zstatic.net/ajax/libs/viewerjs/1.15.2/viewer.min.js",
    fallback:
      "https://cdnjs.cloudflare.com/ajax/libs/viewerjs/1.15.2/viewer.min.js",
    integrity:
      "sha384-59EfRojZgdfp9RBZ6XG8oNLPZrUi/M5VSZOJRMiVzE3Nace4pbWfz8qwpCDRgl3o",
    crossorigin: "anonymous",
    type: "script",
  },

  // ── Animate.css ───────────────────────────────────────────────────────
  "animate-css": {
    primary:
      "https://s4.zstatic.net/ajax/libs/animate.css/4.1.1/animate.min.css",
    fallback:
      "https://cdnjs.cloudflare.com/ajax/libs/animate.css/4.1.1/animate.min.css",
    integrity:
      "sha384-Gu3KVV2H9d+yA4QDpVB7VcOyhJlAVrcXd0thEjr4KznfaFPLe0xQJyonVxONa4ZC",
    crossorigin: "anonymous",
    type: "style",
  },
};

// Enforce the CDN policy across the WHOLE registry, not just the entries rendered
// through ExternalAsset. comments.ts and viewer.ts pull their assets straight
// from CDN[...] and inject them at runtime, bypassing ExternalAsset's per-asset
// assertNoBannedCdn() — so without this a future banned/SRI-less comment or
// viewer URL would ship silently. Guarded to the build/SSR pass: the URLs are
// build-time constants, so the check is dead weight in the client bundle and is
// tree-shaken out there (import.meta.env.SSR → false on the client).
if (import.meta.env.SSR) {
  for (const [key, resource] of Object.entries(CDN)) {
    assertNoBannedCdn(resource.primary);
    assertNoBannedCdn(resource.fallback);
    if (!resource.integrity.startsWith("sha384-")) {
      throw new Error(
        `CDN registry entry "${key}" is missing a sha384 SRI hash`,
      );
    }
  }
}

/**
 * Inline script string for the CDN fallback loader (__cdnfb).
 * Copied verbatim from head.html — swap primary→fallback on network/404/SRI error.
 */
export const CDNFB_SCRIPT = `window.__cdnfb = function (el) {
  el.onerror = null;
  var fb = el.getAttribute('data-fb');
  if (!fb) return;
  var n = document.createElement(el.tagName);
  if (el.tagName === 'LINK') { n.rel = 'stylesheet'; n.href = fb; }
  else { n.src = fb; n.defer = el.defer; n.async = false; }
  if (el.integrity) { n.integrity = el.integrity; n.crossOrigin = 'anonymous'; }
  var p = el.parentNode;
  if (p) { p.insertBefore(n, el.nextSibling); p.removeChild(el); }
};`;
