import { defineConfig } from "tsdown";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    "code-card": "src/code-card.ts",
    "code-card-client": "src/code-card-client.ts",
    "shell-lines": "src/shell-lines.ts",
    "table-wrap": "src/table-wrap.ts",
    "reading-time": "src/reading-time.ts",
    "modified-time": "src/modified-time.ts",
    "footnote-refs": "src/footnote-refs.ts",
    "hugo-compat": "src/hugo-compat.ts",
    processor: "src/processor.ts",
  },
  format: ["esm"],
  dts: true,
  clean: true,
  fixedExtension: true,
});
