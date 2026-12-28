import { defineConfig } from "tsdown";

export default defineConfig({
  entry: {
    cli: "src/cli.ts",
  },
  format: ["esm"],
  dts: false,
  clean: true,
  fixedExtension: true,
  banner: {
    js: "#!/usr/bin/env node",
  },
  deps: {
    neverBundle: ["@clack/prompts", "picocolors"],
  },
});
