/**
 * index.xml.ts — Full-content RSS 2.0 feed at /index.xml.
 *
 * Mirrors themes/diary/layouts/index.rss.xml:
 *   - Channel title:       藤之青
 *   - Channel description: 亲眼所见，亦非真实
 *   - Items: published posts (draft=false, hidden=false), newest first
 *   - Per item: title, pubDate=data.date, content=full HTML,
 *               description=plain excerpt, link=absolute,
 *               guid=absolute link (matches Hugo .Permalink)
 *
 * Full-content rendering reuses the shared `createMarkdownProcessor()` from
 * `@horizon/astro-markdown/processor` so the feed shares the exact same GFM +
 * directive + ruby stack as the site while stripping legacy Hugo shortcodes.
 */

import rss from "@astrojs/rss";
import { getCollection } from "astro:content";
import type { APIContext } from "astro";
import { createMarkdownProcessor } from "@horizon/astro-markdown/processor";
import site from "../../site.config";
import { stripShortcodes } from "../plugins/remark-hugo-shortcodes.ts";

const { title: SITE_TITLE, description: SITE_DESCRIPTION } = site;

const markdownProcessor = createMarkdownProcessor({
  gfm: true,
  directives: true,
  ruby: true,
  allowDangerousHtml: true,
  preprocess: stripShortcodes,
});

export async function GET(context: APIContext) {
  const allPosts = await getCollection("posts");
  const published = allPosts
    .filter((p) => !p.data.draft && !p.data.hidden)
    .sort((a, b) => b.data.date.getTime() - a.data.date.getTime());

  const siteOrigin =
    context.site?.toString().replace(/\/$/, "") ?? "https://i.a632079.me";

  const items = await Promise.all(
    published.map(async (post) => {
      const rawSlug = post.data.slug ?? post.id.replace(/\.mdx?$/, "");
      // Encode CJK and other non-ASCII characters in the slug so the link and
      // guid match the percent-encoded URLs that Astro's sitemap emits.
      const encodedSlug = rawSlug
        .split("/")
        .map((seg) => encodeURIComponent(seg))
        .join("/");
      const link = `${siteOrigin}/posts/${encodedSlug}/`;

      // Render markdown body to HTML for full-content feed.
      let content: string | undefined;
      try {
        content = await markdownProcessor.render(post.body ?? "");
      } catch {
        // Render failure falls back to description-only.
        content = undefined;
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
    site: context.site!,
    // We already include trailing slashes in each link/guid; disable auto-append.
    trailingSlash: false,
    items,
    customData: `<language>zh-cn</language>`,
    xmlns: {
      content: "http://purl.org/rss/1.0/modules/content/",
    },
  });
}
