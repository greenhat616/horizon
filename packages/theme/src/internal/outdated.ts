/** Number of calendar months after which an article is considered stale. */
export const STALE_MONTHS = 6;

/** Return the absolute Date at which the article becomes stale (`lastmod + months`). */
export function staleAfter(lastmod: Date, months = STALE_MONTHS): Date {
  const d = new Date(lastmod.getTime());
  d.setMonth(d.getMonth() + months);
  return d;
}

/** Return true when the article is stale relative to `now`. */
export function isStaleAt(staleAfterDate: Date, now: Date): boolean {
  return now >= staleAfterDate;
}
