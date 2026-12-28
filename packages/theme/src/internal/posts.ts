/**
 * posts.ts — Centralised listability/routing rules for the posts collection.
 */

export interface HorizonPostEntryLike {
  readonly id: string;
  readonly data: {
    readonly title: string;
    readonly date: Date;
    readonly slug?: string | null;
    readonly description?: string | null;
    readonly featured_image?: string | null;
    readonly categories?: string[];
    readonly tags?: string[];
    readonly draft: boolean;
    readonly hidden: boolean;
  };
}

/** Drafts are visible only under `astro dev`; PROD builds always exclude them. */
export const SHOW_DRAFTS: boolean = Boolean(
  (import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV,
);

/** Stable URL segment for a post: frontmatter slug, falling back to entry id. */
export function postSlug(p: HorizonPostEntryLike): string {
  return p.data.slug ?? p.id;
}

/** Listable/routable: never `hidden`; drafts only under dev. */
export function isListable(p: HorizonPostEntryLike): boolean {
  return !p.data.hidden && (SHOW_DRAFTS || !p.data.draft);
}

/** Assert every routable post resolves to a unique URL segment. */
export function assertUniqueSlugs(
  posts: readonly HorizonPostEntryLike[],
): void {
  const seen = new Map<string, string>();
  for (const p of posts) {
    const slug = postSlug(p);
    const prev = seen.get(slug);
    if (prev) {
      throw new Error(
        `Duplicate post slug "${slug}":\n  - ${prev}\n  - ${p.id}\n` +
          `Each post needs a unique slug (it determines the /posts/<slug>/ URL).`,
      );
    }
    seen.set(slug, p.id);
  }
}
