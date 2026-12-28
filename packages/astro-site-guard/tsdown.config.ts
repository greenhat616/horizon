import { defineConfig } from "tsdown";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    cdn: "src/cdn.ts",
    "url-manifest": "src/url-manifest.ts",
    "sri-cli": "src/sri-cli.ts",
  },
  format: ["esm"],
  dts: true,
  clean: true,
  fixedExtension: true,
});
