import { defineConfig, envField } from "astro/config";
import sitemap from "@astrojs/sitemap";
import mdx from "@astrojs/mdx";
import tailwindcss from "@tailwindcss/vite";
import cssModuleDts from "@horizon/astro-css-dts";
import horizonMarkdown from "@horizon/astro-markdown";
import siteGuard from "@horizon/astro-site-guard";
import remarkHugoShortcodes from "./src/plugins/remark-hugo-shortcodes.ts";
import { BANNED_CDN, CDN } from "./src/lib/cdn.ts";

// The canonical origin must be known here (it feeds `site:` → sitemap / RSS /
// canonical URLs), but astro:env/client isn't available during config bootstrap.
// Load the gitignored .env natively (zero deps); CI injects the var instead, in
// which case there is no file and the value comes straight from the environment.
try {
  process.loadEnvFile();
} catch (error) {
  // A missing .env (e.g. CI, where the var is injected) is expected; any other
  // failure (malformed/unreadable file) is real and must not be swallowed.
  // `error` is typed `unknown` in catch clauses; narrow before reading `.code`.
  if (
    error instanceof Error &&
    (error as NodeJS.ErrnoException).code !== "ENOENT"
  )
    throw error;
}
const SITE_URL = process.env.PUBLIC_SITE_URL;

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
      }),
      PUBLIC_ARTALK_SERVER: envField.string({
        context: "client",
        access: "public",
        url: true,
      }),
    },
  },
  integrations: [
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
      urlManifest: {
        file: "./url-manifest.json",
        exclude: [/^\/404/, /^\/workers\//],
        mode: process.env.UPDATE_URL_MANIFEST ? "update" : "verify",
      },
      cdn: {
        assets: CDN,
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
