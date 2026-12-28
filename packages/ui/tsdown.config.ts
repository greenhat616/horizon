import { defineConfig } from "tsdown";

export default defineConfig({
  entry: {
    "lib/cn": "src/lib/cn.ts",
    "lib/variants": "src/lib/variants.ts",
  },
  format: ["esm"],
  dts: true,
  clean: true,
  minify: false,
  fixedExtension: true,
});
