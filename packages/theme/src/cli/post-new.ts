/**
 * post-new.ts — Interactively scaffold a new post in src/content/posts/.
 */

import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { stdin as input, stdout as output } from "node:process";
import { createInterface } from "node:readline/promises";
import { formatIsoInTimeZone, parseTimeZoneArgs } from "./date-iso.ts";

function yamlScalar(value: string): string {
  return `"${String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function yamlList(key: string, items: readonly string[]): string {
  if (items.length === 0) return `${key}:`;
  return `${key}:\n${items.map((i) => `  - ${i}`).join("\n")}`;
}

function parseList(answer: string): string[] {
  return [
    ...new Set(
      answer
        .split(/[,，、]/)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ];
}

function suggestSlug(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]+/g, "")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");
}

export async function runPostNew(
  argv: readonly string[],
  rootDir = process.cwd(),
): Promise<void> {
  const postsDir = join(rootDir, "src", "content", "posts");
  mkdirSync(postsDir, { recursive: true });

  const { timeZone } = parseTimeZoneArgs(argv, rootDir);

  const isTTY = Boolean(input.isTTY);
  const rl = isTTY ? createInterface({ input, output }) : null;
  let queued: string[] = [];
  if (!isTTY) {
    let buf = "";
    input.setEncoding("utf-8");
    for await (const chunk of input) buf += chunk;
    queued = buf.split(/\r?\n/);
  }

  async function ask(prompt: string): Promise<string> {
    if (rl) return rl.question(prompt);
    output.write(prompt);
    const line = queued.shift() ?? "";
    output.write(line + "\n");
    return line;
  }

  try {
    const title = (await ask("Title (required): ")).trim();
    if (!title) {
      console.error("✗ Title is required. Aborted.");
      rl?.close();
      process.exit(1);
    }

    const slugSuggestion = suggestSlug(title);
    const slugAnswer = (
      await ask(
        `Slug${slugSuggestion ? ` [${slugSuggestion}]` : " (required for CJK titles)"}: `,
      )
    ).trim();
    const slug = (slugAnswer || slugSuggestion).toLowerCase();
    if (!slug) {
      console.error("✗ Could not derive a slug; please provide one. Aborted.");
      rl?.close();
      process.exit(1);
    }

    const description = (await ask("Description (optional): ")).trim();
    const tags = parseList(await ask("Tags (comma-separated): "));
    const categories = parseList(await ask("Categories (comma-separated): "));
    const featuredImage = (await ask("Featured image URL (optional): ")).trim();

    const filenameDefault = `${title}.md`;
    const filenameAnswer = (
      await ask(`Filename [${filenameDefault}]: `)
    ).trim();
    const filename = filenameAnswer || filenameDefault;
    const targetPath = join(postsDir, filename);

    if (existsSync(targetPath)) {
      console.error(`✗ ${filename} already exists. Aborted.`);
      rl?.close();
      process.exit(1);
    }

    const SLUG_RE = /^slug:\s*['"]?(.+?)['"]?\s*$/m;
    const collision = readdirSync(postsDir)
      .filter((f) => /\.(?:md|mdx)$/i.test(f))
      .find((f) => {
        const m = SLUG_RE.exec(readFileSync(join(postsDir, f), "utf-8"));
        return m && m[1].toLowerCase() === slug;
      });
    if (collision) {
      console.error(`✗ slug "${slug}" already used by ${collision}. Aborted.`);
      rl?.close();
      process.exit(1);
    }

    const now = formatIsoInTimeZone(new Date(), timeZone);
    const lines = [
      "---",
      `title: ${yamlScalar(title)}`,
      `slug: ${slug}`,
      `date: ${now}`,
      description ? `description: ${yamlScalar(description)}` : "description:",
      yamlList("tags", tags),
      yamlList("categories", categories),
      featuredImage ? `featured_image: ${featuredImage}` : "featured_image:",
      "draft: true",
      "---",
      "",
      "",
    ];

    writeFileSync(targetPath, lines.join("\n"), "utf-8");
    console.log(`✓ Created src/content/posts/${filename}`);
    console.log(`  slug: ${slug}   url: /posts/${slug}/   draft: true`);
    console.log(
      "  → write your content, then publish with: horizon post publish " + slug,
    );
  } finally {
    rl?.close();
  }
}
