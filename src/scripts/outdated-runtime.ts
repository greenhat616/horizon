/**
 * outdated-runtime.ts — Client-side outdated-notice reveal.
 * Zero deps. No dayjs. Uses native Intl.RelativeTimeFormat bound to each
 * notice's `data-lang` attribute (falling back to `<html lang>`).
 */

const formatters = new Map<string, Intl.RelativeTimeFormat>();

function getRelativeFormatter(lang: string): Intl.RelativeTimeFormat {
  let fmt = formatters.get(lang);
  if (!fmt) {
    fmt = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
    formatters.set(lang, fmt);
  }
  return fmt;
}

/** Returns a human-readable relative string for a past date. */
function relativeTime(pastMs: number, lang: string): string {
  const rtf = getRelativeFormatter(lang);
  const diffMs = pastMs - Date.now(); // negative for past dates
  const diffMonths = diffMs / (1000 * 60 * 60 * 24 * 30.4375);

  if (Math.abs(diffMonths) >= 12) {
    const diffYears = diffMs / (1000 * 60 * 60 * 24 * 365.25);
    return rtf.format(Math.round(diffYears), "year");
  }
  return rtf.format(Math.round(diffMonths), "month");
}

/** Scan all [data-outdated-notice] elements and reveal those past their stale date. */
export function initOutdatedNotices(): void {
  const now = Date.now();
  const docLang = document.documentElement.lang || "en";

  document
    .querySelectorAll<HTMLElement>("[data-outdated-notice]")
    .forEach((el) => {
      const staleAfterRaw = el.dataset["staleAfter"];
      const lastmodRaw = el.dataset["lastmod"];
      if (!staleAfterRaw || !lastmodRaw) return;

      const staleAfter = Date.parse(staleAfterRaw);
      const lastmod = Date.parse(lastmodRaw);
      if (Number.isNaN(staleAfter) || Number.isNaN(lastmod)) return;

      if (now >= staleAfter) {
        el.removeAttribute("hidden");

        const relSpan = el.querySelector<HTMLElement>("[data-relative-time]");
        if (relSpan) {
          const lang = el.dataset["lang"] || docLang;
          relSpan.textContent = relativeTime(lastmod, lang);
        }
      }
    });
}
