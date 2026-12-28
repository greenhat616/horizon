declare module "virtual:horizon/comments-runtime" {
  import type { CommentMountContext } from "./lib/comments/types.ts";

  export const commentsProvider: string;
  export function mountComments(
    container: HTMLElement,
    context?: CommentMountContext,
  ): void;
}
