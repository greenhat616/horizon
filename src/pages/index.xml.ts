/**
 * index.xml.ts — Full-content RSS 2.0 feed at /index.xml.
 *
 * Driven by `horizonConfig` (`virtual:horizon/config`):
 *   - Channel title / description / site URL / language from `horizonConfig.site`
 *   - Items: published posts (draft=false, hidden=false), newest first
 *   - Full-content rendering reuses `createMarkdownProcessor()` from
 *     `@horizon/astro-markdown/processor`.
 */

import rss from "@astrojs/rss";
import { getCollection } from "astro:content";
import type { APIContext } from "astro";
import { createMarkdownProcessor } from "@horizon/astro-markdown/processor";
import { stripShortcodes } from "@horizon/astro-markdown/hugo-compat";
import { horizonConfig, withBase } from "virtual:horizon/config";

const {
  site: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    lang: SITE_LANG,
  },
  features: { rss: rssConfig, hugoCompat },
} = horizonConfig;

const markdownProcessor = createMarkdownProcessor({
  gfm: true,
  directives: true,
  ruby: true,
  allowDangerousHtml: true,
  preprocess: hugoCompat ? stripShortcodes : undefined,
});

export async function GET(context: APIContext) {
  const allPosts = await getCollection("posts");
  const published = allPosts
    .filter((p) => !p.data.draft && !p.data.hidden)
    .sort((a, b) => b.data.date.getTime() - a.data.date.getTime());

  const siteOrigin = (context.site?.toString() ?? SITE_URL).replace(/\/+$/, "");

  const items = await Promise.all(
    published.map(async (post) => {
      const rawSlug = post.data.slug ?? post.id.replace(/\.mdx?$/, "");
      // Encode CJK and other non-ASCII characters in the slug so the link and
      // guid match the percent-encoded URLs that Astro's sitemap emits.
      const encodedSlug = rawSlug
        .split("/")
        .map((seg) => encodeURIComponent(seg))
        .join("/");
      const link = `${siteOrigin}${withBase(`/posts/${encodedSlug}/`)}`;

      // Render markdown body to HTML for full-content feed when enabled.
      let content: string | undefined;
      if (rssConfig.fullContent) {
        try {
          content = await markdownProcessor.render(post.body ?? "");
        } catch {
          // Render failure falls back to description-only.
          content = undefined;
        }
      }

      // description: plain-text excerpt for feed readers that ignore content:encoded
      const description = post.data.description ?? `${SITE_TITLE} ${link}`;

      return {
        title: post.data.title,
        pubDate: post.data.date,
        description,
        // @astrojs/rss emits this as <content:encoded> CDATA (requires xmlns below)
        content,
        link,
        // guid matches Hugo's .Permalink — absolute URL, same as link
        customData: `<guid>${link}</guid>`,
      };
    }),
  );

  return rss({
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    site: context.site ?? SITE_URL,
    // We already include trailing slashes in each link/guid; disable auto-append.
    trailingSlash: false,
    items,
    customData: `<language>${SITE_LANG.toLowerCase()}</language>`,
    xmlns: {
      content: "http://purl.org/rss/1.0/modules/content/",
    },
  });
}
