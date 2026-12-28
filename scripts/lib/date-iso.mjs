/**
 * date-iso.mjs — Zero-dependency ISO-8601 timestamp formatter with accurate
 * IANA timezone offset calculation for CLI authoring scripts.
 *
 * Timezone precedence:
 *   1. `--tz <IANA>` or `--tz=<IANA>` CLI argument
 *   2. `TZ` environment variable (when non-empty)
 *   3. `site.timeZone` read from `horizon.config.ts`
 *   4. Fallback `"Asia/Shanghai"`
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const DEFAULT_TIME_ZONE = "Asia/Shanghai";

/** Extract `timeZone: "..."` from `horizon.config.ts` without executing TS. */
export function readConfiguredTimeZone(rootDir) {
  const configPath = join(rootDir, "horizon.config.ts");
  if (!existsSync(configPath)) return null;

  const source = readFileSync(configPath, "utf-8");
  const match = /\btimeZone\s*:\s*["']([^"']+)["']/.exec(source);
  return match?.[1]?.trim() || null;
}

/**
 * Parse optional `--tz <IANA>` / `--tz=<IANA>` from argv, returning both the
 * resolved timezone and the remaining positional arguments.
 */
export function parseTimeZoneArgs(argv, rootDir) {
  let cliTz = null;
  const positional = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--tz" && i + 1 < argv.length) {
      cliTz = argv[i + 1].trim();
      i += 1;
    } else if (arg.startsWith("--tz=")) {
      cliTz = arg.slice("--tz=".length).trim();
    } else {
      positional.push(arg);
    }
  }

  const envTz = process.env.TZ?.trim() || null;
  const timeZone =
    cliTz || envTz || readConfiguredTimeZone(rootDir) || DEFAULT_TIME_ZONE;

  // Validate IANA timezone eagerly so typos fail fast with a clear message.
  new Intl.DateTimeFormat("en-US", { timeZone });

  return { timeZone, positional };
}

/**
 * Format `date` as an ISO-8601 wall-clock timestamp in `timeZone` with exact
 * `±HH:MM` offset (including DST transitions), e.g. `2026-12-28T01:45:00-05:00`.
 */
export function formatIsoInTimeZone(date, timeZone = DEFAULT_TIME_ZONE) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);

  const map = Object.create(null);
  for (const part of parts) {
    if (part.type !== "literal") map[part.type] = part.value;
  }

  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const hour = Number(map.hour) % 24;
  const minute = Number(map.minute);
  const second = Number(map.second);

  const wallUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);
  const wholeSecMs = Math.trunc(date.getTime() / 1000) * 1000;
  const offsetMinutes = Math.round((wallUtcMs - wholeSecMs) / 60000);

  const sign = offsetMinutes >= 0 ? "+" : "-";
  const absMinutes = Math.abs(offsetMinutes);
  const offHours = String(Math.floor(absMinutes / 60)).padStart(2, "0");
  const offMins = String(absMinutes % 60).padStart(2, "0");

  const pad2 = (n) => String(n).padStart(2, "0");
  return `${year}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}:${pad2(second)}${sign}${offHours}:${offMins}`;
}
