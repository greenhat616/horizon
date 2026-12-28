/**
 * create-horizon — Interactive and non-interactive scaffolding CLI for Horizon blogs.
 *
 * Supports:
 *   pnpm create horizon [dir]
 *   create-horizon [dir] --yes --lang zh-CN|en --comments none|artalk
 *                        --deploy pages|cloudflare|vercel|docker
 *                        [--with-artalk-infra] [--title "..."] [--tz <IANA>]
 */

import * as p from "@clack/prompts";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import pc from "picocolors";

type Lang = "zh-CN" | "en";
type CommentChoice = "none" | "artalk";
type DeployTarget = "pages" | "cloudflare" | "vercel" | "docker";

interface AccentPreset {
  readonly id: string;
  readonly label: string;
  readonly light: string;
  readonly dark: string;
}

const ACCENT_PRESETS: readonly AccentPreset[] = [
  {
    id: "teal",
    label: "Horizon Teal (#01506f / #38bdf8)",
    light: "#01506f",
    dark: "#38bdf8",
  },
  {
    id: "violet",
    label: "Indigo Violet (#6d28d9 / #a78bfa)",
    light: "#6d28d9",
    dark: "#a78bfa",
  },
  {
    id: "emerald",
    label: "Forest Emerald (#047857 / #34d399)",
    light: "#047857",
    dark: "#34d399",
  },
  {
    id: "rose",
    label: "Crimson Rose (#be123c / #fb7185)",
    light: "#be123c",
    dark: "#fb7185",
  },
];

interface CliFlags {
  targetDir?: string;
  yes: boolean;
  help: boolean;
  title?: string;
  lang?: Lang;
  timeZone?: string;
  accent?: string;
  comments?: CommentChoice;
  withArtalkInfra?: boolean;
  deploy?: DeployTarget;
}

interface ScaffoldOptions {
  targetDir: string;
  title: string;
  lang: Lang;
  timeZone: string;
  accentLight: string;
  accentDark: string;
  comments: CommentChoice;
  withArtalkInfra: boolean;
  deploy: DeployTarget;
}

function printHelp(): void {
  console.log(
    [
      `${pc.bold("create-horizon")} — Scaffold a new Astro 7 + @horizon/theme blog`,
      "",
      "Usage:",
      "  create-horizon [project-dir] [options]",
      "",
      "Options:",
      "  -y, --yes                   Skip prompts and use defaults / flags",
      "  --title <title>             Site title",
      "  --lang <zh-CN|en>           Site language (default: zh-CN)",
      "  --tz <IANA>                 IANA time zone (default: Asia/Shanghai or UTC)",
      "  --accent <teal|violet|emerald|rose>  Brand accent preset (default: teal)",
      "  --comments <none|artalk>    Comment backend (default: none)",
      "  --with-artalk-infra         Also scaffold infra/artalk/ Docker Compose kit",
      "  --deploy <pages|cloudflare|vercel|docker>  Deployment target (default: pages)",
      "  -h, --help                  Show this help message",
    ].join("\n"),
  );
}

function parseFlags(argv: readonly string[]): CliFlags {
  const flags: CliFlags = { yes: false, help: false };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      flags.help = true;
    } else if (arg === "-y" || arg === "--yes") {
      flags.yes = true;
    } else if (arg === "--with-artalk-infra") {
      flags.withArtalkInfra = true;
    } else if (arg === "--title" && i + 1 < argv.length) {
      flags.title = argv[++i];
    } else if (arg.startsWith("--title=")) {
      flags.title = arg.slice("--title=".length);
    } else if (arg === "--lang" && i + 1 < argv.length) {
      const v = argv[++i];
      if (v !== "zh-CN" && v !== "en") {
        throw new Error(`Invalid --lang "${v}". Expected "zh-CN" or "en".`);
      }
      flags.lang = v;
    } else if (arg.startsWith("--lang=")) {
      const v = arg.slice("--lang=".length);
      if (v !== "zh-CN" && v !== "en") {
        throw new Error(`Invalid --lang "${v}". Expected "zh-CN" or "en".`);
      }
      flags.lang = v;
    } else if (arg === "--tz" && i + 1 < argv.length) {
      flags.timeZone = argv[++i];
    } else if (arg.startsWith("--tz=")) {
      flags.timeZone = arg.slice("--tz=".length);
    } else if (arg === "--accent" && i + 1 < argv.length) {
      flags.accent = argv[++i];
    } else if (arg.startsWith("--accent=")) {
      flags.accent = arg.slice("--accent=".length);
    } else if (arg === "--comments" && i + 1 < argv.length) {
      const v = argv[++i];
      if (v !== "none" && v !== "artalk") {
        throw new Error(
          `Invalid --comments "${v}". Expected "none" or "artalk".`,
        );
      }
      flags.comments = v;
    } else if (arg.startsWith("--comments=")) {
      const v = arg.slice("--comments=".length);
      if (v !== "none" && v !== "artalk") {
        throw new Error(
          `Invalid --comments "${v}". Expected "none" or "artalk".`,
        );
      }
      flags.comments = v;
    } else if (arg === "--deploy" && i + 1 < argv.length) {
      const v = argv[++i];
      if (
        v !== "pages" &&
        v !== "cloudflare" &&
        v !== "vercel" &&
        v !== "docker"
      ) {
        throw new Error(
          `Invalid --deploy "${v}". Expected pages, cloudflare, vercel, or docker.`,
        );
      }
      flags.deploy = v;
    } else if (arg.startsWith("--deploy=")) {
      const v = arg.slice("--deploy=".length);
      if (
        v !== "pages" &&
        v !== "cloudflare" &&
        v !== "vercel" &&
        v !== "docker"
      ) {
        throw new Error(
          `Invalid --deploy "${v}". Expected pages, cloudflare, vercel, or docker.`,
        );
      }
      flags.deploy = v;
    } else if (!arg.startsWith("-") && !flags.targetDir) {
      flags.targetDir = arg;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return flags;
}

function assertSafeTargetDir(targetPath: string): { existedBefore: boolean } {
  if (!existsSync(targetPath)) {
    return { existedBefore: false };
  }
  const entries = readdirSync(targetPath);
  if (entries.length > 0) {
    throw new Error(
      `Target directory "${targetPath}" already exists and is not empty (${entries.length} item(s)). Refusing to overwrite.`,
    );
  }
  return { existedBefore: true };
}

function resolveAccent(accentId?: string): AccentPreset {
  if (!accentId) return ACCENT_PRESETS[0];
  const found = ACCENT_PRESETS.find((a) => a.id === accentId);
  if (found) return found;
  throw new Error(
    `Unknown accent preset "${accentId}". Valid presets: ${ACCENT_PRESETS.map((a) => a.id).join(", ")}.`,
  );
}

function sanitizePackageName(dirName: string): string {
  const cleaned = dirName
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[._-]+|-+$/g, "");
  return cleaned || "horizon-blog";
}

function generateHorizonConfig(opts: ScaffoldOptions): string {
  const isZh = opts.lang === "zh-CN";
  const subtitle = isZh
    ? "记录工程、技术与日常思考"
    : "Notes on engineering and craft";
  const description = isZh
    ? "基于 Astro 7 与 Horizon 驱动的纯静态博客。"
    : "A fast, zero-framework static blog powered by Astro & Horizon.";

  const navLines = isZh
    ? [
        `    { name: "文章", url: "/posts/", weight: 1 },`,
        `    { name: "分类", url: "/categories/", weight: 2 },`,
        `    { name: "标签", url: "/tags/", weight: 3 },`,
        `    { name: "友链", url: "/friends/", weight: 4 },`,
        `    { name: "关于", url: "/about/", weight: 5 },`,
        `    { name: "RSS", url: "/index.xml", weight: 6 },`,
      ]
    : [
        `    { name: "Posts", url: "/posts/", weight: 1 },`,
        `    { name: "Categories", url: "/categories/", weight: 2 },`,
        `    { name: "Tags", url: "/tags/", weight: 3 },`,
        `    { name: "Friends", url: "/friends/", weight: 4 },`,
        `    { name: "About", url: "/about/", weight: 5 },`,
        `    { name: "RSS", url: "/index.xml", weight: 6 },`,
      ];

  const artalkImport =
    opts.comments === "artalk"
      ? `import { artalkPlugin } from "@horizon/comments-artalk";\n`
      : "";
  const artalkEnv =
    opts.comments === "artalk"
      ? `const artalkServer = process.env.PUBLIC_ARTALK_SERVER?.trim();\n`
      : "";
  const commentsBlock =
    opts.comments === "artalk"
      ? [
          `  commentPlugins: [artalkPlugin()],`,
          `  comments: artalkServer`,
          `    ? {`,
          `        provider: "artalk",`,
          `        server: artalkServer,`,
          `        site: ${JSON.stringify(opts.title)},`,
          `        imgUpload: false,`,
          `      }`,
          `    : { provider: "none" },`,
        ].join("\n")
      : `  comments: { provider: "none" },`;

  return `${artalkImport}import { defineHorizonConfig, loadLocalEnv } from "@horizon/theme/config";

loadLocalEnv();

const siteUrl = process.env.PUBLIC_SITE_URL?.trim() || "https://example.org";
${artalkEnv}
export default defineHorizonConfig({
  site: {
    title: ${JSON.stringify(opts.title)},
    subtitle: ${JSON.stringify(subtitle)},
    description: ${JSON.stringify(description)},
    url: siteUrl,
    base: "/",
    lang: ${JSON.stringify(opts.lang)},
    timeZone: ${JSON.stringify(opts.timeZone)},
    author: "Your Name",
    favicon: "/favicon.svg",
  },
  nav: [
${navLines.join("\n")}
  ],
  theme: {
    accent: { light: ${JSON.stringify(opts.accentLight)}, dark: ${JSON.stringify(opts.accentDark)} },
    fonts: { preset: "system" },
    pageSize: 10,
    toc: { minDepth: 1, maxDepth: 4 },
    outdatedNotice: { enabled: true, months: 6 },
    imageViewer: true,
    storageKey: "horizon-theme",
  },
  footer: {
    copyright: "2026 Your Name",
    showThemeCredit: true,
  },
  license: {
    enabled: true,
    preset: "cc-by-nc-sa-4.0",
    showCopywritingGuide: false,
  },
  friends: {
    enabled: true,
    defaultAvatar: "/images/default-avatar.svg",
    gravatarHost: "www.gravatar.com",
    shuffle: false,
    sitemap: false,
  },
  features: {
    rss: { enabled: true, fullContent: true },
    latex: true,
    hugoCompat: false,
  },
${commentsBlock}
  guard: {
    urlManifest: false,
  },
});
`;
}

function scaffoldProject(opts: ScaffoldOptions): void {
  const targetPath = resolve(process.cwd(), opts.targetDir);
  const { existedBefore } = assertSafeTargetDir(targetPath);

  const cliDir = dirname(fileURLToPath(import.meta.url));
  const templateRoot = join(cliDir, "..", "template");
  const starterDir = join(templateRoot, "starter");
  const versionsPath = join(templateRoot, "versions.json");

  if (!existsSync(starterDir)) {
    throw new Error(
      `Bundled starter template not found at "${starterDir}". Reinstall or rebuild create-horizon.`,
    );
  }

  const versions = JSON.parse(readFileSync(versionsPath, "utf-8")) as Record<
    string,
    string
  >;

  const cleanup = () => {
    if (!existedBefore) {
      rmSync(targetPath, { recursive: true, force: true });
    } else if (existsSync(targetPath)) {
      for (const entry of readdirSync(targetPath)) {
        rmSync(join(targetPath, entry), { recursive: true, force: true });
      }
    }
  };

  const onSigInt = () => {
    cleanup();
    process.exit(130);
  };
  process.once("SIGINT", onSigInt);

  try {
    mkdirSync(targetPath, { recursive: true });
    cpSync(starterDir, targetPath, { recursive: true });

    // Restore dotfiles preserved across npm pack
    for (const [from, to] of [
      ["_gitignore", ".gitignore"],
      ["_npmrc", ".npmrc"],
    ]) {
      const fromPath = join(targetPath, from);
      if (existsSync(fromPath)) {
        renameSync(fromPath, join(targetPath, to));
      }
    }

    // Update package.json name & optional Artalk comment plugin
    const pkgPath = join(targetPath, "package.json");
    const pkg = JSON.parse(readFileSync(pkgPath, "utf-8")) as {
      name: string;
      dependencies: Record<string, string>;
    };
    pkg.name = sanitizePackageName(basename(targetPath));
    if (opts.comments === "artalk") {
      pkg.dependencies["@horizon/comments-artalk"] =
        versions["@horizon/comments-artalk"] ?? "^0.1.0";
      pkg.dependencies = Object.fromEntries(
        Object.entries(pkg.dependencies).sort(([a], [b]) => a.localeCompare(b)),
      );
    }
    writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n", "utf-8");

    // Write customized horizon.config.ts
    writeFileSync(
      join(targetPath, "horizon.config.ts"),
      generateHorizonConfig(opts),
      "utf-8",
    );

    // Update .env.example if Artalk enabled
    if (opts.comments === "artalk") {
      const envExamplePath = join(targetPath, ".env.example");
      const baseEnv = readFileSync(envExamplePath, "utf-8").trimEnd();
      writeFileSync(
        envExamplePath,
        `${baseEnv}\n\n# Optional Artalk server URL (omit to disable comments locally)\n# PUBLIC_ARTALK_SERVER=https://comments.example.org\n`,
        "utf-8",
      );
    }

    // Optional Artalk self-hosting infra kit
    if (opts.withArtalkInfra) {
      cpSync(
        join(templateRoot, "artalk"),
        join(targetPath, "infra", "artalk"),
        { recursive: true },
      );
    }

    // Platform-specific deployment config
    if (opts.deploy !== "pages") {
      rmSync(join(targetPath, ".github", "workflows", "deploy-pages.yml"), {
        force: true,
      });
    }
    if (opts.deploy === "cloudflare") {
      cpSync(
        join(templateRoot, "deploy", "cloudflare-pages", "wrangler.jsonc"),
        join(targetPath, "wrangler.jsonc"),
      );
    } else if (opts.deploy === "vercel") {
      cpSync(
        join(templateRoot, "deploy", "vercel", "vercel.json"),
        join(targetPath, "vercel.json"),
      );
    } else if (opts.deploy === "docker") {
      cpSync(
        join(templateRoot, "deploy", "docker", "Dockerfile"),
        join(targetPath, "Dockerfile"),
      );
      cpSync(
        join(templateRoot, "deploy", "docker", "Caddyfile"),
        join(targetPath, "Caddyfile"),
      );
    }
  } catch (error) {
    cleanup();
    throw error;
  } finally {
    process.removeListener("SIGINT", onSigInt);
  }
}

async function promptInteractive(flags: CliFlags): Promise<ScaffoldOptions> {
  p.intro(pc.bgCyan(pc.black(" create-horizon ")));

  const targetDir =
    flags.targetDir ??
    ((await p.text({
      message: "Project directory:",
      placeholder: "my-horizon-blog",
      defaultValue: "my-horizon-blog",
      validate(value) {
        if (!value?.trim()) return "Directory name is required.";
        const resolved = resolve(process.cwd(), value.trim());
        if (existsSync(resolved) && readdirSync(resolved).length > 0) {
          return `Directory "${value}" already exists and is not empty.`;
        }
        return undefined;
      },
    })) as string);
  if (p.isCancel(targetDir)) {
    p.cancel("Scaffolding cancelled.");
    process.exit(0);
  }

  const title =
    flags.title ??
    ((await p.text({
      message: "Site title:",
      placeholder: "Horizon Blog",
      defaultValue: "Horizon Blog",
    })) as string);
  if (p.isCancel(title)) {
    p.cancel("Scaffolding cancelled.");
    process.exit(0);
  }

  const lang =
    flags.lang ??
    ((await p.select({
      message: "Primary language:",
      options: [
        { value: "zh-CN", label: "简体中文 (zh-CN)" },
        { value: "en", label: "English (en)" },
      ],
    })) as Lang);
  if (p.isCancel(lang)) {
    p.cancel("Scaffolding cancelled.");
    process.exit(0);
  }

  const accentChoice =
    flags.accent ??
    ((await p.select({
      message: "Brand accent color:",
      options: ACCENT_PRESETS.map((preset) => ({
        value: preset.id,
        label: preset.label,
      })),
    })) as string);
  if (p.isCancel(accentChoice)) {
    p.cancel("Scaffolding cancelled.");
    process.exit(0);
  }
  const accent = resolveAccent(accentChoice);

  const comments =
    flags.comments ??
    ((await p.select({
      message: "Comment system:",
      options: [
        {
          value: "none",
          label: "None (pure static, zero backend — recommended)",
        },
        {
          value: "artalk",
          label: "Artalk (@horizon/comments-artalk self-hosted)",
        },
      ],
    })) as CommentChoice);
  if (p.isCancel(comments)) {
    p.cancel("Scaffolding cancelled.");
    process.exit(0);
  }

  let withArtalkInfra = flags.withArtalkInfra ?? false;
  if (comments === "artalk" && flags.withArtalkInfra === undefined) {
    const answer = await p.confirm({
      message: "Include infra/artalk/ Docker Compose backend kit?",
      initialValue: true,
    });
    if (p.isCancel(answer)) {
      p.cancel("Scaffolding cancelled.");
      process.exit(0);
    }
    withArtalkInfra = Boolean(answer);
  }

  const deploy =
    flags.deploy ??
    ((await p.select({
      message: "Deployment platform:",
      options: [
        { value: "pages", label: "GitHub Pages (zero-secret OIDC)" },
        { value: "cloudflare", label: "Cloudflare Pages (wrangler.jsonc)" },
        { value: "vercel", label: "Vercel (vercel.json)" },
        { value: "docker", label: "Docker (Dockerfile + Caddyfile)" },
      ],
    })) as DeployTarget);
  if (p.isCancel(deploy)) {
    p.cancel("Scaffolding cancelled.");
    process.exit(0);
  }

  const timeZone =
    flags.timeZone ?? (lang === "zh-CN" ? "Asia/Shanghai" : "UTC");

  return {
    targetDir: targetDir.trim(),
    title: title.trim() || "Horizon Blog",
    lang,
    timeZone,
    accentLight: accent.light,
    accentDark: accent.dark,
    comments,
    withArtalkInfra,
    deploy,
  };
}

async function main(): Promise<void> {
  const flags = parseFlags(process.argv.slice(2));
  if (flags.help) {
    printHelp();
    return;
  }

  let opts: ScaffoldOptions;
  if (flags.yes) {
    const lang: Lang = flags.lang ?? "zh-CN";
    const accent = resolveAccent(flags.accent);
    opts = {
      targetDir: flags.targetDir ?? "horizon-blog",
      title: flags.title ?? "Horizon Blog",
      lang,
      timeZone: flags.timeZone ?? (lang === "zh-CN" ? "Asia/Shanghai" : "UTC"),
      accentLight: accent.light,
      accentDark: accent.dark,
      comments: flags.comments ?? "none",
      withArtalkInfra: Boolean(flags.withArtalkInfra),
      deploy: flags.deploy ?? "pages",
    };
  } else {
    opts = await promptInteractive(flags);
  }

  // Validate timezone eagerly before touching the filesystem
  new Intl.DateTimeFormat("en-US", { timeZone: opts.timeZone });

  scaffoldProject(opts);

  const summary = [
    `${pc.green("✓")} Created Horizon blog in ${pc.cyan(opts.targetDir)}`,
    `  lang=${opts.lang}  tz=${opts.timeZone}  comments=${opts.comments}  deploy=${opts.deploy}${opts.withArtalkInfra ? "  +infra/artalk" : ""}`,
    "",
    "Next steps:",
    `  cd ${opts.targetDir}`,
    "  pnpm install",
    "  pnpm dev",
  ].join("\n");

  if (flags.yes) {
    console.log(summary);
  } else {
    p.outro(summary);
  }
}

main().catch((err) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`${pc.red("✗")} ${message}`);
  process.exit(1);
});
