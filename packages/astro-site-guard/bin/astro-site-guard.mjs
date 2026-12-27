#!/usr/bin/env node
/**
 * astro-site-guard — Cross-platform helper CLI for @horizon/astro-site-guard.
 *
 * Usage:
 *   astro-site-guard update-manifest [-- ...astroArgs]
 */

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";

const [command, ...rest] = process.argv.slice(2);

if (command !== "update-manifest") {
  console.error("Usage: astro-site-guard update-manifest [-- ...astroArgs]");
  process.exit(1);
}

const requireFromCwd = createRequire(path.join(process.cwd(), "package.json"));
const astroPkgPath = requireFromCwd.resolve("astro/package.json");
const astroPkg = JSON.parse(fs.readFileSync(astroPkgPath, "utf-8"));
const astroBinRel =
  typeof astroPkg.bin === "string" ? astroPkg.bin : astroPkg.bin?.astro;

if (!astroBinRel) {
  console.error("Could not locate the `astro` CLI binary.");
  process.exit(1);
}

const astroBin = path.resolve(path.dirname(astroPkgPath), astroBinRel);
const result = spawnSync(process.execPath, [astroBin, "build", ...rest], {
  stdio: "inherit",
  env: {
    ...process.env,
    UPDATE_URL_MANIFEST: "1",
  },
});

if (result.error) {
  console.error(result.error);
  process.exit(1);
}

process.exit(result.status ?? 0);
