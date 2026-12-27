#!/usr/bin/env node
/**
 * astro-css-dts — CLI entrypoint for CSS Module `.d.ts` generation & drift checking.
 *
 * Usage:
 *   astro-css-dts [--roots src,packages] [--check]
 *   astro-css-dts [--root src --root packages] [--check]
 */

import fs from "node:fs";
import path from "node:path";
import { syncCssModuleDts } from "../src/core.ts";

const args = process.argv.slice(2);
const checkOnly = args.includes("--check");
const roots = [];

for (let i = 0; i < args.length; i += 1) {
  const arg = args[i];
  if (arg === "--roots" && args[i + 1]) {
    roots.push(
      ...args[i + 1]
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    );
    i += 1;
  } else if (arg.startsWith("--roots=")) {
    roots.push(
      ...arg
        .slice("--roots=".length)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    );
  } else if (arg === "--root" && args[i + 1]) {
    roots.push(args[i + 1].trim());
    i += 1;
  } else if (arg.startsWith("--root=")) {
    roots.push(arg.slice("--root=".length).trim());
  }
}

if (roots.length === 0) {
  roots.push("src");
  if (fs.existsSync(path.resolve(process.cwd(), "packages"))) {
    roots.push("packages");
  }
}

const resolvedDirs = roots.map((dir) => path.resolve(process.cwd(), dir));
const { total, changed } = syncCssModuleDts(resolvedDirs, checkOnly);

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
