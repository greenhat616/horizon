import type { CdnAssetEntry } from "@horizon/astro-site-guard/cdn";

export interface ArtalkCdnAsset extends CdnAssetEntry {
  readonly primary: string;
  readonly fallback: string;
  readonly integrity: string;
  readonly crossorigin: "anonymous";
  readonly type: "script" | "style";
}

/** Artalk 2.11.0 双源 CDN + SRI 资产注册表（主 zstatic、备 cdnjs） */
export const ARTALK_CDN_ASSETS = {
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
} as const satisfies Record<string, ArtalkCdnAsset>;
