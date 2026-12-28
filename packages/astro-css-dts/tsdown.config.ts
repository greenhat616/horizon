import { defineConfig } from "tsdown";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    core: "src/core.ts",
  },
  format: ["esm"],
  dts: true,
  clean: true,
  fixedExtension: true,
});
