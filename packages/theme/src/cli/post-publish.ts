/**
 * post-publish.ts — Flip a draft in src/content/posts/ to a published post.
 */

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { stdin as input, stdout as output } from "node:process";
import { createInterface } from "node:readline/promises";
import { formatIsoInTimeZone, parseTimeZoneArgs } from "./date-iso.ts";

const FRONTMATTER_RE = /^(---\r?\n)([\s\S]*?)(\r?\n---)/;
const SLUG_RE = /^slug:\s*['"]?(.+?)['"]?\s*$/m;
const TITLE_RE = /^title:\s*['"]?(.*?)['"]?\s*$/m;
const DRAFT_TRUE_RE = /^draft:\s*true\s*$/m;

interface DraftEntry {
  readonly file: string;
  readonly slug: string | null;
  readonly title: string;
}

function readFrontmatter(content: string): string | null {
  const m = FRONTMATTER_RE.exec(content);
  return m ? m[2] : null;
}

function setField(
  fmBody: string,
  key: string,
  value: string,
  eol: string,
): string {
  const re = new RegExp(`^${key}:.*$`, "m");
  if (re.test(fmBody)) return fmBody.replace(re, `${key}: ${value}`);
  return `${fmBody}${eol}${key}: ${value}`;
}

export async function runPostPublish(
  argv: readonly string[],
  rootDir = process.cwd(),
): Promise<void> {
  const postsDir = join(rootDir, "src", "content", "posts");
  if (!existsSync(postsDir)) {
    console.error(`✗ Posts directory not found: ${postsDir}`);
    process.exit(1);
  }

  const { timeZone, positional } = parseTimeZoneArgs(argv, rootDir);
  const allMd = readdirSync(postsDir).filter((f) => /\.(?:md|mdx)$/i.test(f));

  const drafts: DraftEntry[] = [];
  for (const file of allMd) {
    const fm = readFrontmatter(readFileSync(join(postsDir, file), "utf-8"));
    if (!fm || !DRAFT_TRUE_RE.test(fm)) continue;
    const slug = SLUG_RE.exec(fm)?.[1]?.toLowerCase() ?? null;
    const title = TITLE_RE.exec(fm)?.[1] ?? file.replace(/\.mdx?$/i, "");
    drafts.push({ file, slug, title });
  }

  async function resolveTarget(): Promise<DraftEntry> {
    const arg = positional[0]?.trim();

    if (arg) {
      const key = arg.toLowerCase().replace(/\.mdx?$/i, "");
      const match = drafts.find(
        (d) =>
          d.slug === key ||
          d.file.replace(/\.mdx?$/i, "").toLowerCase() === key,
      );
      if (!match) {
        console.error(`✗ No draft found matching "${arg}".`);
        if (drafts.length) {
          console.error(
            "  Available drafts: " +
              drafts.map((d) => d.slug ?? d.file).join(", "),
          );
        }
        process.exit(1);
      }
      return match;
    }

    if (drafts.length === 0) {
      console.log("No drafts found. Nothing to publish.");
      process.exit(0);
    }

    const rl = createInterface({ input, output });
    try {
      console.log("Drafts:");
      drafts.forEach((d, i) => {
        console.log(`  [${i + 1}] ${d.title}  (${d.slug ?? d.file})`);
      });
      const answer = (
        await rl.question("Pick a draft to publish [1]: ")
      ).trim();
      const idx = answer ? Number(answer) - 1 : 0;
      if (!Number.isInteger(idx) || idx < 0 || idx >= drafts.length) {
        console.error("✗ Invalid selection. Aborted.");
        process.exit(1);
      }
      return drafts[idx];
    } finally {
      rl.close();
    }
  }

  const target = await resolveTarget();
  const targetPath = join(postsDir, target.file);
  const content = readFileSync(targetPath, "utf-8");
  const m = FRONTMATTER_RE.exec(content);
  if (!m) {
    console.error(`✗ ${target.file} has no frontmatter block. Aborted.`);
    process.exit(1);
  }

  const eol = m[1].includes("\r\n") ? "\r\n" : "\n";
  const now = formatIsoInTimeZone(new Date(), timeZone);

  let fmBody = m[2];
  fmBody = setField(fmBody, "draft", "false", eol);
  fmBody = setField(fmBody, "date", now, eol);

  const updated = content.replace(FRONTMATTER_RE, `${m[1]}${fmBody}${m[3]}`);
  writeFileSync(targetPath, updated, "utf-8");

  console.log(`✓ Published ${target.file}`);
  console.log(`  draft: false   date: ${now}`);
  if (target.slug) console.log(`  url: /posts/${target.slug}/`);
  console.log(
    "  → refresh URL parity baseline (if enabled): astro-site-guard update-manifest",
  );
}
