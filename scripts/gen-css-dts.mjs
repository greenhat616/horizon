/**
 * gen-css-dts.mjs — CLI entrypoint for workspace CSS Module `.d.ts` generation & checking.
 *
 * Usage:
 *   node scripts/gen-css-dts.mjs          # generate/update all *.module.css.d.ts
 *   node scripts/gen-css-dts.mjs --check  # exit 1 if any .d.ts is missing or stale
 */

import path from "node:path";
import { syncCssModuleDts } from "../src/plugins/vite-css-module-dts.ts";

const checkOnly = process.argv.includes("--check");
const roots = [
  path.resolve(process.cwd(), "src"),
  path.resolve(process.cwd(), "packages"),
];
const { total, changed } = syncCssModuleDts(roots, checkOnly);

if (checkOnly) {
  if (changed.length > 0) {
    console.error("Stale or missing CSS Module type declarations:");
    for (const file of changed) {
      console.error(`  - ${path.relative(process.cwd(), file)}`);
    }
    console.error("Run `pnpm css:types` to regenerate.");
    process.exit(1);
  }
  console.log(`CSS Module types up to date (${total} module(s) checked).`);
} else {
  console.log(
    `Generated CSS Module types for ${total} module(s) (${changed.length} updated).`,
  );
}
