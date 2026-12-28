/**
 * post-card.ts — Shared mapping from a posts collection entry to card data.
 */

import { render } from "astro:content";
import { withBase } from "virtual:horizon/config";
import { postSlug, type HorizonPostEntryLike } from "./posts.ts";

export interface PostCardMetaOptions {
  showCategories?: boolean;
  showTags?: boolean;
  showReadingTime?: boolean;
  dateStyle?: "cn" | "dash";
}

export interface PostCardData {
  href: string;
  title: string;
  summary?: string;
  featuredImage?: string | null;
  date: Date;
  categories: string[];
  tags: string[];
  readingSeconds?: number;
  draft?: boolean;
}

/** Project a posts collection entry into list-card data. */
export async function toCardData(
  p: HorizonPostEntryLike,
): Promise<PostCardData> {
  const { remarkPluginFrontmatter } = await render(
    p as Parameters<typeof render>[0],
  );
  const rs = remarkPluginFrontmatter?.readingSeconds;

  return {
    href: withBase(`/posts/${postSlug(p)}/`),
    title: p.data.title,
    summary: p.data.description ?? undefined,
    featuredImage: p.data.featured_image ?? undefined,
    date: p.data.date,
    categories: p.data.categories ?? [],
    tags: p.data.tags ?? [],
    readingSeconds: typeof rs === "number" ? rs : undefined,
    draft: p.data.draft,
  };
}
