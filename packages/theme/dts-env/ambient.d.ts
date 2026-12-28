/**
 * Build-time ambient module declarations used solely while compiling
 * `@horizon/theme` via `tsdown` (when a host `.astro/content.d.ts` does not
 * exist yet). Excluded from consumer packages and from the root tsconfig.
 */

declare module "astro:content" {
  export interface RenderResult {
    Content: unknown;
    headings: Array<{ depth: number; slug: string; text: string }>;
    remarkPluginFrontmatter: Record<string, unknown>;
  }

  export function render(entry: unknown): Promise<RenderResult>;
  export function getCollection(name: string): Promise<Array<unknown>>;
}

declare module "virtual:horizon/config" {
  export const horizonConfig: import("../src/config.ts").ResolvedHorizonConfig;
  export function withBase(path: string): string;
  export function stripBase(pathname: string): string;
  export default horizonConfig;
}
