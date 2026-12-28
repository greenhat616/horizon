/**
 * @horizon/theme/content — Zod-validated Astro Content Layer collections for
 * Horizon (`posts`, `pages`, `friends`).
 */

import { defineCollection } from "astro/content/config";
import { file, glob } from "astro/loaders";
import { z } from "astro/zod";
import { DEFAULT_TIME_ZONE, toDate } from "./internal/dates.ts";

export interface HorizonCollectionsOptions {
  /** IANA timezone for bare frontmatter dates (default: `"Asia/Shanghai"`). */
  readonly timeZone?: string;
  /** Convenience: pass a `horizon.config.ts` object directly (`site.timeZone`). */
  readonly site?: { readonly timeZone?: string };
  /** Base directory for the `posts` collection (default: `"./src/content/posts"`). */
  readonly postsBase?: string;
  /** Base directory for the `pages` collection (default: `"./src/content/pages"`). */
  readonly pagesBase?: string;
  /** File path for the `friends` collection (default: `"src/content/friends.yaml"`). */
  readonly friendsFile?: string;
}

// Tolerates string, number, or array of mixed string/number for tags/categories.
const arrayOrString = z.preprocess((val) => {
  if (val === null || val === undefined) return [];
  const arr = Array.isArray(val) ? val : [val];
  return arr.map((v) => String(v));
}, z.array(z.string()).optional());

/** Create the Zod schema for Horizon `posts` entries bound to `timeZone`. */
export function createPostSchema(timeZone = DEFAULT_TIME_ZONE) {
  const optionalDateField = z.preprocess(
    (v) => (typeof v === "string" ? toDate(v, timeZone) : v),
    z.date().optional(),
  );

  return z.object({
    title: z.string().default(""),
    date: z.preprocess(
      (v) => (typeof v === "string" ? toDate(v, timeZone) : v),
      z.date().default(new Date(0)),
    ),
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
}

/** Create the Zod schema for Horizon `pages` entries bound to `timeZone`. */
export function createPageSchema(timeZone = DEFAULT_TIME_ZONE) {
  return createPostSchema(timeZone).extend({
    layout: z.enum(["article", "plain"]).default("article"),
  });
}

/** Zod schema for a single entry in `src/content/friends.yaml`. */
export const friendSchema = z.object({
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

export type HorizonPostData = z.output<ReturnType<typeof createPostSchema>>;
export type HorizonPageData = z.output<ReturnType<typeof createPageSchema>>;
export type HorizonFriendData = z.output<typeof friendSchema>;

/**
 * Create Horizon's standard `posts`, `pages`, and `friends` Astro collections.
 *
 * ```ts
 * // src/content.config.ts
 * import { createHorizonCollections } from "@horizon/theme/content";
 * import horizonConfig from "../horizon.config";
 *
 * export const collections = createHorizonCollections(horizonConfig);
 * ```
 */
export function createHorizonCollections(
  options: HorizonCollectionsOptions = {},
) {
  const timeZone =
    options.timeZone ?? options.site?.timeZone ?? DEFAULT_TIME_ZONE;
  const postsBase = options.postsBase ?? "./src/content/posts";
  const pagesBase = options.pagesBase ?? "./src/content/pages";
  const friendsFile = options.friendsFile ?? "src/content/friends.yaml";

  const posts = defineCollection({
    loader: glob({ pattern: "**/*.{md,mdx}", base: postsBase }),
    schema: createPostSchema(timeZone),
  });

  const pages = defineCollection({
    loader: glob({ pattern: "**/*.{md,mdx}", base: pagesBase }),
    schema: createPageSchema(timeZone),
  });

  const friends = defineCollection({
    loader: file(friendsFile),
    schema: friendSchema,
  });

  return { posts, pages, friends };
}
