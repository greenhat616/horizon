/**
 * index.ts — Dispatcher for the `horizon` CLI binary.
 *
 * Commands:
 *   horizon post new [--tz <IANA>]
 *   horizon post publish [--tz <IANA>] [slug|filename]
 *   horizon friends check [--json] [--no-whois] [--no-probe] [--timeout <ms>] [--concurrency <n>] [--file <path>]
 */

import { runFriendsCheck } from "./friends-check.ts";
import { runPostNew } from "./post-new.ts";
import { runPostPublish } from "./post-publish.ts";

function printHelp(): void {
  console.log(
    [
      "Usage: horizon <command> [subcommand] [options]",
      "",
      "Commands:",
      "  post new [--tz <IANA>]                 Scaffold a new draft post in src/content/posts/",
      "  post publish [--tz <IANA>] [target]    Publish a draft post and update its date",
      "  friends check [options]                Health-check friend links in src/content/friends.yaml",
      "",
      "Friends check options:",
      "  --file <path>          Path to friends.yaml (default: src/content/friends.yaml)",
      "  --json                 Output machine-readable JSON",
      "  --no-whois             Skip WHOIS lookup for unreachable domains",
      "  --no-probe             Skip HTTP/apex fallback probe",
      "  --timeout <ms>         Per-request HTTP timeout (default: 15000)",
      "  --concurrency <n>      Concurrent checks (default: 8)",
      "  --whois-timeout <ms>   WHOIS socket timeout (default: 10000)",
      "",
      "Options:",
      "  -h, --help             Show this help message",
    ].join("\n"),
  );
}

export async function runHorizonCli(
  argv: readonly string[],
  rootDir = process.cwd(),
): Promise<void> {
  const [group, subcommand, ...rest] = argv;

  if (!group || group === "-h" || group === "--help" || group === "help") {
    printHelp();
    return;
  }

  if (group === "post") {
    if (!subcommand || subcommand === "-h" || subcommand === "--help") {
      printHelp();
      return;
    }
    if (subcommand === "new") {
      await runPostNew(rest, rootDir);
      return;
    }
    if (subcommand === "publish") {
      await runPostPublish(rest, rootDir);
      return;
    }
    console.error(`✗ Unknown "horizon post" subcommand: ${subcommand}`);
    printHelp();
    process.exit(1);
  }

  if (group === "friends") {
    if (!subcommand || subcommand === "-h" || subcommand === "--help") {
      printHelp();
      return;
    }
    if (subcommand === "check") {
      await runFriendsCheck(rest, rootDir);
      return;
    }
    console.error(`✗ Unknown "horizon friends" subcommand: ${subcommand}`);
    printHelp();
    process.exit(1);
  }

  // Convenience alias from blueprint (`horizon check-friends`)
  if (group === "check-friends") {
    await runFriendsCheck(argv.slice(1), rootDir);
    return;
  }

  console.error(`✗ Unknown command: ${group}`);
  printHelp();
  process.exit(1);
}
