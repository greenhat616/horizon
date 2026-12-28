/**
 * sync-assets.mjs — Bundle templates/starter and infra/{artalk,deploy} into
 * packages/create-horizon/template/ before publishing or local CLI execution.
 *
 * Rewrites `workspace:*` references to semver ranges derived from workspace
 * package.json versions, and renames `.gitignore`/`.npmrc` to `_gitignore`/
 * `_npmrc` so npm/pnpm pack never strips them from the published tarball.
 */

import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkgRoot = join(__dirname, "..");
const repoRoot = join(pkgRoot, "..", "..");
const destRoot = join(pkgRoot, "template");

const themePkg = JSON.parse(
  readFileSync(join(repoRoot, "packages", "theme", "package.json"), "utf-8"),
);
const artalkPkg = JSON.parse(
  readFileSync(
    join(repoRoot, "packages", "comments-artalk", "package.json"),
    "utf-8",
  ),
);

rmSync(destRoot, { recursive: true, force: true });
mkdirSync(destRoot, { recursive: true });

const SKIP_DIRS = new Set(["node_modules", "dist", ".astro"]);

function copyFiltered(src, dest) {
  cpSync(src, dest, {
    recursive: true,
    filter: (sourcePath) => {
      const base = sourcePath.split(/[/\\]/).pop() ?? "";
      return !SKIP_DIRS.has(base);
    },
  });
}

// 1. Copy templates/starter
const starterDest = join(destRoot, "starter");
copyFiltered(join(repoRoot, "templates", "starter"), starterDest);

// Rewrite workspace:* -> ^<version>
const starterPkgPath = join(starterDest, "package.json");
const starterPkg = JSON.parse(readFileSync(starterPkgPath, "utf-8"));
if (starterPkg.dependencies?.["@horizon/theme"] === "workspace:*") {
  starterPkg.dependencies["@horizon/theme"] = `^${themePkg.version}`;
}
writeFileSync(
  starterPkgPath,
  JSON.stringify(starterPkg, null, 2) + "\n",
  "utf-8",
);

// Preserve dotfiles across npm pack
for (const [from, to] of [
  [".gitignore", "_gitignore"],
  [".npmrc", "_npmrc"],
]) {
  const fromPath = join(starterDest, from);
  if (existsSync(fromPath)) {
    renameSync(fromPath, join(starterDest, to));
  }
}

// 2. Copy infra/artalk and infra/deploy
copyFiltered(join(repoRoot, "infra", "artalk"), join(destRoot, "artalk"));
copyFiltered(join(repoRoot, "infra", "deploy"), join(destRoot, "deploy"));

// 3. Emit versions manifest for optional plugins
writeFileSync(
  join(destRoot, "versions.json"),
  JSON.stringify(
    {
      "@horizon/theme": `^${themePkg.version}`,
      "@horizon/comments-artalk": `^${artalkPkg.version}`,
    },
    null,
    2,
  ) + "\n",
  "utf-8",
);

console.log(
  `[create-horizon] Synced offline templates into packages/create-horizon/template/ (@horizon/theme@^${themePkg.version}).`,
);
