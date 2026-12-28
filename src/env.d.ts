declare module "virtual:horizon/config" {
  export const horizonConfig: import("./lib/horizon-config.ts").ResolvedHorizonConfig;
  export function withBase(path: string): string;
  export function stripBase(pathname: string): string;
  export default horizonConfig;
}

declare module "virtual:horizon/comments-runtime" {
  export const commentsProvider: string;
  export function mountComments(
    container: HTMLElement,
    context?: import("./lib/comments/types.ts").CommentMountContext,
  ): void;
}
