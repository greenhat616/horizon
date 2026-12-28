/**
 * load-env.ts — Idempotent native `.env` loader for config bootstrap.
 *
 * ESM static imports are hoisted and evaluated before module bodies run, so
 * both `horizon.config.ts` and `astro.config.ts` call `loadLocalEnv()` before
 * reading `process.env`. A missing `.env` (e.g. CI or zero-config local build)
 * is expected and ignored; any other filesystem/parse error is rethrown.
 */

let envLoaded = false;

export function loadLocalEnv(): void {
  if (envLoaded) return;
  envLoaded = true;

  try {
    process.loadEnvFile();
  } catch (error) {
    // `error` is typed `unknown` in catch clauses; narrow before reading `.code`.
    if (
      error instanceof Error &&
      (error as NodeJS.ErrnoException).code !== "ENOENT"
    ) {
      throw error;
    }
  }
}
