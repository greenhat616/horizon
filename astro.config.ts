import { defineConfig, envField } from "astro/config";
import sitemap from "@astrojs/sitemap";
import mdx from "@astrojs/mdx";
import tailwindcss from "@tailwindcss/vite";
import cssModuleDts from "@horizon/astro-css-dts";
import horizonMarkdown from "@horizon/astro-markdown";
import siteGuard from "@horizon/astro-site-guard";
import horizonConfig from "./horizon.config.ts";
import horizonComments, {
  resolveHorizonComments,
} from "./src/integrations/horizon-comments.ts";
import remarkHugoShortcodes from "./src/plugins/remark-hugo-shortcodes.ts";
import { BANNED_CDN, CDN } from "./src/lib/cdn.ts";
import { loadLocalEnv } from "./src/lib/load-env.ts";

// Ensure local .env is loaded before reading process.env (idempotent with horizon.config.ts).
loadLocalEnv();

const SITE_URL = process.env.PUBLIC_SITE_URL?.trim() || horizonConfig.site.url;
const resolvedComments = resolveHorizonComments(horizonConfig);
const urlManifestConfig = horizonConfig.guard?.urlManifest;

export default defineConfig({
  output: "static",
  site: SITE_URL,
  trailingSlash: "always",
  // Astro v7 changed the default to 'jsx', which strips whitespace between inline
  // elements following JSX/React rules. Pin to the v6 HTML-aware behavior so the
  // rendered output stays byte-equivalent with the parity baseline.
  compressHTML: true,
  env: {
    schema: {
      PUBLIC_SITE_URL: envField.string({
        context: "client",
        access: "public",
        url: true,
        optional: true,
        default: horizonConfig.site.url,
      }),
    },
  },
  integrations: [
    horizonComments(horizonConfig),
    cssModuleDts({
      roots: ["src", "packages"],
      failOnDrift: Boolean(process.env.CI),
    }),
    // Register horizonMarkdown before mdx() so MDX inherits the assembled
    // remark/rehype/Shiki pipeline cleanly via `astro:config:setup`.
    horizonMarkdown({
      codeCard: {
        lineNumbers: true,
        terminal: true,
        codeGroup: true,
        injectCopyScript: true,
      },
      tableWrap: {
        className: "hz-table-scroll",
      },
      shiki: {
        // Dual theme: light site mode → github-light; dark site mode (.night) → monokai.
        themes: {
          light: "github-light",
          dark: "monokai",
        },
        defaultColor: "light",
        // Map non-lowercase fence languages used in legacy content to Shiki ids.
        langAlias: {
          HTML: "html",
          PHP: "php",
          JavaScript: "js",
          conf: "ini",
        },
      },
      readingTime: {
        wordsPerMinute: 220,
        cjkMode: "hugo",
      },
      modifiedTime: {
        skipWhenFrontmatterHas: ["lastmod", "updated"],
      },
      footnoteRefs: {
        className: "footnote-ref",
      },
      directives: {
        enabled: true,
        ruby: true,
      },
      // Site-specific Hugo shortcode pre-processor stays in the host app.
      extraRemarkPlugins: [remarkHugoShortcodes],
    }),
    siteGuard({
      urlManifest:
        urlManifestConfig === false
          ? false
          : {
              file: urlManifestConfig?.file ?? "./url-manifest.json",
              exclude: urlManifestConfig?.exclude ?? [/^\/404/, /^\/workers\//],
              onMissing: urlManifestConfig?.onMissing ?? "skip",
              allowNewRoutes: urlManifestConfig?.allowNewRoutes,
              mode: process.env.UPDATE_URL_MANIFEST ? "update" : "verify",
            },
      cdn: {
        assets: { ...CDN, ...resolvedComments.cdnAssets },
        bannedHosts: BANNED_CDN,
        scanBuiltHtml: true,
        requireSri: true,
        sriAllowlist: [/^https:\/\/fonts\.yecdn\.com\//],
        injectFallbackScript: true,
      },
    }),
    sitemap({
      // Exclude draft-related paths and hidden special pages from the sitemap.
      // /friends/ and /workers/ are hidden:true pages not meant for crawlers.
      filter: (page) =>
        !page.includes("/friends/") &&
        !page.includes("/workers/") &&
        !page.includes("/404"),
    }),
    mdx(),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
});
