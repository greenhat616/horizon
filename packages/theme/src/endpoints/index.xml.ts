/**
 * index.xml.ts — Full-content RSS 2.0 feed at /index.xml.
 */

import rss from "@astrojs/rss";
import { getCollection } from "astro:content";
import type { APIContext } from "astro";
import { createMarkdownProcessor } from "@horizon/astro-markdown/processor";
import { stripShortcodes } from "@horizon/astro-markdown/hugo-compat";
import { horizonConfig, withBase } from "virtual:horizon/config";
import type { HorizonPostEntryLike } from "../internal/posts.ts";

interface HorizonPostWithBody extends HorizonPostEntryLike {
  readonly body?: string;
}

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
  const allPosts = (await getCollection(
    "posts",
  )) as readonly HorizonPostWithBody[];
  const published = allPosts
    .filter((p) => !p.data.draft && !p.data.hidden)
    .sort((a, b) => b.data.date.getTime() - a.data.date.getTime());

  const siteOrigin = (context.site?.toString() ?? SITE_URL).replace(/\/+$/, "");

  const items = await Promise.all(
    published.map(async (post) => {
      const rawSlug = post.data.slug ?? post.id.replace(/\.mdx?$/, "");
      const encodedSlug = rawSlug
        .split("/")
        .map((seg) => encodeURIComponent(seg))
        .join("/");
      const link = `${siteOrigin}${withBase(`/posts/${encodedSlug}/`)}`;

      let content: string | undefined;
      if (rssConfig.fullContent) {
        try {
          content = await markdownProcessor.render(post.body ?? "");
        } catch {
          content = undefined;
        }
      }

      const description = post.data.description ?? `${SITE_TITLE} ${link}`;

      return {
        title: post.data.title,
        pubDate: post.data.date,
        description,
        content,
        link,
        customData: `<guid>${link}</guid>`,
      };
    }),
  );

  return rss({
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    site: context.site ?? SITE_URL,
    trailingSlash: false,
    items,
    customData: `<language>${SITE_LANG.toLowerCase()}</language>`,
    xmlns: {
      content: "http://purl.org/rss/1.0/modules/content/",
    },
  });
}
