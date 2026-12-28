import { defineConfig } from "tsdown";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    client: "src/client.ts",
  },
  format: ["esm"],
  dts: true,
  clean: true,
  fixedExtension: true,
  deps: {
    neverBundle: [/^@horizon\//, /^astro(?:\/|$)/, /\.css$/],
  },
});
