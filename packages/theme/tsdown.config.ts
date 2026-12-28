import { defineConfig } from "tsdown";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    config: "src/config.ts",
    content: "src/content.ts",
    i18n: "src/i18n/index.ts",
    "routes/index.xml": "src/endpoints/index.xml.ts",
    "internal/cdn": "src/internal/cdn.ts",
    "internal/dates": "src/internal/dates.ts",
    "internal/outdated": "src/internal/outdated.ts",
    "internal/posts": "src/internal/posts.ts",
    "internal/post-card": "src/internal/post-card.ts",
    "internal/sitemap-exclude": "src/internal/sitemap-exclude.ts",
    "internal/taxonomy": "src/internal/taxonomy.ts",
    "scripts/theme": "src/scripts/theme.ts",
    "scripts/nav": "src/scripts/nav.ts",
    "scripts/viewer": "src/scripts/viewer.ts",
    "scripts/outdated-runtime": "src/scripts/outdated-runtime.ts",
    "cli/index": "src/cli/index.ts",
  },
  tsconfig: "tsconfig.tsdown.json",
  format: ["esm"],
  dts: true,
  clean: true,
  fixedExtension: true,
  deps: {
    neverBundle: [
      /^@horizon\//,
      /^@astrojs\//,
      /^@tailwindcss\//,
      /^astro(?:\/|:|$)/,
      /^virtual:/,
      /\.css$/,
      /\.astro$/,
    ],
  },
});
