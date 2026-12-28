import { defineCollection } from "astro:content";
import { z } from "astro/zod";
import { file, glob } from "astro/loaders";
import horizonConfig from "../horizon.config.ts";
import { toDate } from "./lib/dates.ts";
import { resolveHorizonConfig } from "./lib/horizon-config.ts";

const SITE_TIME_ZONE = resolveHorizonConfig(horizonConfig).site.timeZone;

// Preprocessor that handles bare "YYYY-MM-DD HH:mm:ss" strings without a
// timezone by forwarding them through toDate() with the configured site timezone.
// Values that are already Date objects are passed through unchanged, which
// covers YAML timestamps that Astro's loader already converted.
const optionalDateField = z.preprocess(
  (v) => (typeof v === "string" ? toDate(v, SITE_TIME_ZONE) : v),
  z.date().optional(),
);

// Tolerates string, number, or array of mixed string/number for tags/categories.
// Hugo allows numeric tags like "2017" which YAML parses as a number.
const arrayOrString = z.preprocess((val) => {
  if (val === null || val === undefined) return [];
  // Scalar → wrap in array
  const arr = Array.isArray(val) ? val : [val];
  // Coerce each element to string
  return arr.map((v) => String(v));
}, z.array(z.string()).optional());

const postSchema = z.object({
  // title and date are required for published posts but bare-draft files may
  // omit them; default to empty/epoch so the schema doesn't reject them.
  title: z.string().default(""),
  // `date` is the canonical created-at / publish date (author-controlled). For
  // drafts it holds the draft-creation time; `pnpm post:publish` rewrites it to
  // the publish moment when flipping `draft: false`.
  date: z.preprocess(
    (v) => (typeof v === "string" ? toDate(v, SITE_TIME_ZONE) : v),
    z.date().default(new Date(0)),
  ),
  // Explicit last-modified override. When either is set it wins over the
  // git-derived lastModified (see plugins/remark-modified-time.ts and the
  // `data.lastmod ?? data.updated ?? gitLastModified` chain in posts/[...id]).
  lastmod: optionalDateField,
  updated: optionalDateField,
  slug: z.string().nullish(),
  permalink: z.string().nullish(),
  description: z.string().nullish(),
  featured_image: z.string().nullish(),
  tags: arrayOrString,
  categories: arrayOrString,
  draft: z.boolean().default(false),
  hidden: z.boolean().default(false),
  sitemap: z.boolean().optional(),
  enableLaTeX: z.boolean().default(false),
  comment: z.boolean().optional(),
  disableToC: z.boolean().optional(),
  disableMetaInfo: z.boolean().optional(),
  disablePagination: z.boolean().optional(),
  disableImageViewer: z.boolean().optional(),
  disableCC: z.boolean().optional(),
  disableOutdatedNotice: z.boolean().optional(),
});

const pageSchema = postSchema.extend({
  layout: z.enum(["article", "plain"]).default("article"),
});

const friendSchema = z.object({
  name: z.string().min(1),
  href: z
    .url()
    .refine((u) => u.startsWith("https://") || u.startsWith("http://"), {
      error: "Friend href must use http:// or https://",
    }),
  desc: z.string().optional(),
  qq: z.string().optional(),
  hash: z
    .string()
    .regex(/^[a-f0-9]{32}$/i, "Gravatar hash must be a 32-char MD5 hex string")
    .optional(),
  email: z.email().optional(),
  icon: z.url().optional(),
});

const posts = defineCollection({
  loader: glob({ pattern: "**/*.{md,mdx}", base: "./src/content/posts" }),
  schema: postSchema,
});

const pages = defineCollection({
  loader: glob({ pattern: "**/*.{md,mdx}", base: "./src/content/pages" }),
  schema: pageSchema,
});

const friends = defineCollection({
  loader: file("src/content/friends.yaml"),
  schema: friendSchema,
});

export const collections = { posts, pages, friends };
