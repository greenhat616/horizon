declare module "virtual:horizon/config" {
  export const horizonConfig: import("./dist/config.d.mts").ResolvedHorizonConfig;
  export function withBase(path: string): string;
  export function stripBase(pathname: string): string;
  export default horizonConfig;
}

declare module "virtual:horizon/i18n" {
  export const lang: import("./dist/i18n.d.mts").SupportedLocale;
  export const overrides: Readonly<Record<string, string>>;
  export const t: import("./dist/i18n.d.mts").Translator;
  export function formatReadingTime(readSeconds: number): string;
  export default t;
}

declare module "virtual:horizon/comments-runtime" {
  export const commentsProvider: string;
  export function mountComments(
    container: HTMLElement,
    context?: import("./dist/config.d.mts").CommentMountContext,
  ): void;
}

declare module "virtual:horizon/user-css" {}

declare module "virtual:horizon/components/HeadMeta" {
  export { default } from "./src/components/HeadMeta.astro";
}
declare module "virtual:horizon/components/MobileHeader" {
  export { default } from "./src/components/MobileHeader.astro";
}
declare module "virtual:horizon/components/MobileDrawer" {
  export { default } from "./src/components/MobileDrawer.astro";
}
declare module "virtual:horizon/components/SidebarNav" {
  export { default } from "./src/components/SidebarNav.astro";
}
declare module "virtual:horizon/components/ExtraBar" {
  export { default } from "./src/components/ExtraBar.astro";
}
declare module "virtual:horizon/components/Footer" {
  export { default } from "./src/components/Footer.astro";
}
declare module "virtual:horizon/components/SiteAttribution" {
  export { default } from "./src/components/SiteAttribution.astro";
}
declare module "virtual:horizon/components/PostCard" {
  export { default } from "./src/components/PostCard.astro";
}
declare module "virtual:horizon/components/PostMeta" {
  export { default } from "./src/components/PostMeta.astro";
}
declare module "virtual:horizon/components/PostPager" {
  export { default } from "./src/components/PostPager.astro";
}
declare module "virtual:horizon/components/TableOfContents" {
  export { default } from "./src/components/TableOfContents.astro";
}
declare module "virtual:horizon/components/OutdatedNotice" {
  export { default } from "./src/components/OutdatedNotice.astro";
}
declare module "virtual:horizon/components/CCLicense" {
  export { default } from "./src/components/CCLicense.astro";
}
declare module "virtual:horizon/components/Comments" {
  export { default } from "./src/components/Comments.astro";
}
declare module "virtual:horizon/components/FriendsGrid" {
  export { default } from "./src/components/FriendsGrid.astro";
}
declare module "virtual:horizon/components/DraftBadge" {
  export { default } from "./src/components/DraftBadge.astro";
}
declare module "virtual:horizon/components/DarkModeToggle" {
  export { default } from "./src/components/DarkModeToggle.astro";
}
