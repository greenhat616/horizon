/**
 * Compile-time UI localization dictionary for Horizon (`zh-CN` / `en`).
 *
 * Supports per-key overrides via `horizonConfig.theme.i18nOverrides` so sites
 * can customize individual strings (e.g. reading-time units or page headings)
 * without forking components.
 */

import { formatReadingTime } from "@horizon/astro-markdown/reading-time";
import type { CommentMountContext } from "../comments-types.ts";
import { en } from "./en.ts";
import { zhCN, type I18nDictionary, type I18nKey } from "./zh-CN.ts";

export { en } from "./en.ts";
export { zhCN, type I18nDictionary, type I18nKey } from "./zh-CN.ts";

export type SupportedLocale = "zh-CN" | "en";

const DICTIONARIES: Record<SupportedLocale, I18nDictionary> = {
  "zh-CN": zhCN,
  en,
};

export type Translator = (
  key: I18nKey,
  vars?: Readonly<Record<string, string | number>>,
) => string;

/** Create a compile-time translator bound to `lang` and optional `overrides`. */
export function createTranslator(
  lang: SupportedLocale,
  overrides?: Readonly<Record<string, string>>,
): Translator {
  const dict = DICTIONARIES[lang] ?? DICTIONARIES["zh-CN"];

  return (key, vars) => {
    const template = overrides?.[key] ?? dict[key];
    if (!vars) return template;
    return template.replace(/\{(\w+)\}/g, (match, name: string) =>
      name in vars ? String(vars[name]) : match,
    );
  };
}

/**
 * Format reading time using the active locale's unit dictionary (with support
 * for `theme.i18nOverrides` on `readingTime.*` keys).
 */
export function formatReadingTimeForLocale(
  readSeconds: number,
  lang: SupportedLocale,
  overrides?: Readonly<Record<string, string>>,
): string {
  const t = createTranslator(lang, overrides);
  return formatReadingTime(readSeconds, {
    minuteSingular: t("readingTime.minuteSingular"),
    minutePlural: t("readingTime.minutePlural"),
    secondSingular: t("readingTime.secondSingular"),
    secondPlural: t("readingTime.secondPlural"),
  });
}

/** Build the localized `CommentMountContext` passed into comment plugins. */
export function buildCommentMountContext(
  lang: SupportedLocale,
  overrides?: Readonly<Record<string, string>>,
): CommentMountContext {
  const t = createTranslator(lang, overrides);
  return {
    locale: lang,
    i18n: {
      loading: t("comments.loading"),
      loadFailed: t("comments.loadFailed"),
      reloading: t("comments.reloading"),
      retry: t("comments.retry"),
      placeholder: t("comments.placeholder"),
      noComment: t("comments.noComment"),
      copyCode: t("codeCard.copy"),
      copyCommandsOnly: t("codeCard.copyCommandsOnly"),
      copyCommandsTitle: t("codeCard.copyCommandsTitle"),
      copied: t("codeCard.copied"),
    },
  };
}
