/**
 * Date parsing and formatting utilities with zero-dependency IANA timezone support.
 *
 * Bare frontmatter dates such as "2023-04-15 10:30:00" or "2023-04-15" (without
 * a Z suffix or numeric UTC offset) are resolved in the configured IANA timezone
 * via `Intl.DateTimeFormat` so builds on UTC machines and non-China timezones
 * produce identical timestamps and calendar dates.
 */

export const DEFAULT_TIME_ZONE = "Asia/Shanghai";

/** Regex matching a bare "YYYY-MM-DD HH:mm:ss(.sss)" (no Z, no offset). */
const BARE_DATETIME_RE =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?$/;

/** Regex matching a bare "YYYY-MM-DD" date only. */
const BARE_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const wallClockFormatters = new Map<string, Intl.DateTimeFormat>();

function getWallClockFormatter(timeZone: string): Intl.DateTimeFormat {
  let fmt = wallClockFormatters.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    wallClockFormatters.set(timeZone, fmt);
  }
  return fmt;
}

/**
 * Compute the UTC offset in milliseconds of `timeZone` at the instant `date`
 * (positive east of UTC, e.g. `+28_800_000` for `Asia/Shanghai`, `-18_000_000`
 * for `America/New_York` EST).
 */
export function getTimeZoneOffset(date: Date, timeZone: string): number {
  const parts = getWallClockFormatter(timeZone).formatToParts(date);
  let year = 0;
  let month = 1;
  let day = 1;
  let hour = 0;
  let minute = 0;
  let second = 0;

  for (const part of parts) {
    switch (part.type) {
      case "year":
        year = Number(part.value);
        break;
      case "month":
        month = Number(part.value);
        break;
      case "day":
        day = Number(part.value);
        break;
      case "hour":
        hour = Number(part.value) % 24;
        break;
      case "minute":
        minute = Number(part.value);
        break;
      case "second":
        second = Number(part.value);
        break;
    }
  }

  const wallUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);
  const wholeSecMs = Math.trunc(date.getTime() / 1000) * 1000;
  return wallUtcMs - wholeSecMs;
}

function zonedWallClockToDate(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  ms: number,
  timeZone: string,
): Date | null {
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  if (Number.isNaN(utcGuess)) return null;

  const firstOffset = getTimeZoneOffset(new Date(utcGuess), timeZone);
  const firstCandidate = utcGuess - firstOffset;
  // Second pass settles DST transition boundaries accurately.
  const secondOffset = getTimeZoneOffset(new Date(firstCandidate), timeZone);
  const d = new Date(utcGuess - secondOffset);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Parse a raw date value tolerantly.
 *
 * - If `raw` is already a Date, return it.
 * - Bare "YYYY-MM-DD HH:mm:ss" or "YYYY-MM-DD" strings are interpreted in
 *   `timeZone` (defaults to `DEFAULT_TIME_ZONE`).
 * - Anything else — ISO strings with Z/offset, numbers, etc. — is passed
 *   directly to `new Date()`.
 *
 * Returns `null` when the value cannot be parsed into a valid date.
 */
export function toDate(
  raw: unknown,
  timeZone = DEFAULT_TIME_ZONE,
): Date | null {
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? null : raw;
  }

  if (typeof raw === "number") {
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  if (typeof raw === "string") {
    const s = raw.trim();
    if (!s) return null;

    const dtMatch = BARE_DATETIME_RE.exec(s);
    if (dtMatch) {
      const ms = dtMatch[7] ? Number(dtMatch[7].padEnd(3, "0")) : 0;
      return zonedWallClockToDate(
        Number(dtMatch[1]),
        Number(dtMatch[2]),
        Number(dtMatch[3]),
        Number(dtMatch[4]),
        Number(dtMatch[5]),
        Number(dtMatch[6]),
        ms,
        timeZone,
      );
    }

    const dateMatch = BARE_DATE_RE.exec(s);
    if (dateMatch) {
      return zonedWallClockToDate(
        Number(dateMatch[1]),
        Number(dateMatch[2]),
        Number(dateMatch[3]),
        0,
        0,
        0,
        0,
        timeZone,
      );
    }

    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  return null;
}

/**
 * Format a Date for display in the given locale and IANA timezone.
 *
 * Always pins `timeZone` so builds on UTC CI runners never shift midnight
 * timestamps to the previous day.
 */
export function formatDate(
  d: Date,
  locale = "zh-CN",
  timeZone = DEFAULT_TIME_ZONE,
): string {
  return d.toLocaleDateString(locale, {
    timeZone,
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

/**
 * Format a Date as a dash-separated ISO calendar date, e.g. "2026-06-20",
 * pinned to `timeZone`.
 */
export function formatDateDash(d: Date, timeZone = DEFAULT_TIME_ZONE): string {
  return d.toLocaleDateString("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}
