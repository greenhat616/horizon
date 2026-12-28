/**
 * @horizon/ui · variants.ts — Centralized CVA variant definitions for all UI primitives.
 *
 * Kept in a pure TypeScript module (exported as `@horizon/ui/variants`) so both
 * Astro components and client-side TypeScript modules can compose consistent
 * Shadcn-style class variants without violating `astro/no-exports-from-components`.
 */

import { cva } from "class-variance-authority";

export const surfaceVariants = cva("w-full min-h-screen", {
  variants: {
    variant: {
      /** Home / taxonomy feed: elevated card on desktop, transparent stack on mobile. */
      feed: [
        "bg-surface py-5 shadow-[0_0_16px_rgba(0,0,0,0.12)]",
        "max-desktop:min-h-0 max-desktop:bg-transparent max-desktop:py-0 max-desktop:shadow-none",
      ],
      /** Single post / archive / friends / tags: elevated surface on desktop & mobile. */
      article: [
        "bg-surface py-5 shadow-[0_0_16px_rgba(0,0,0,0.12)]",
        "max-desktop:min-h-0 max-desktop:py-0 max-desktop:shadow-[0_0_8px_rgba(0,0,0,0.1)]",
        "dark:max-desktop:bg-background",
      ],
      /** Minimal utility pages (404 / workers). */
      plain: [
        "bg-surface px-[35px] py-8 shadow-[0_0_16px_rgba(0,0,0,0.12)]",
        "max-desktop:min-h-0 max-desktop:bg-transparent max-desktop:px-5 max-desktop:py-6 max-desktop:shadow-none",
      ],
    },
  },
  defaultVariants: {
    variant: "article",
  },
});

export const pageHeaderVariants = cva("", {
  variants: {
    variant: {
      text: "px-[35px] pt-[30px] text-foreground max-desktop:px-5",
      hero: [
        "relative -mt-5 bg-cover bg-center bg-no-repeat pt-[140px] text-white",
        "max-desktop:pt-[120px] dark:brightness-80",
      ],
    },
  },
  defaultVariants: {
    variant: "text",
  },
});

export const buttonVariants = cva(
  "inline-flex cursor-pointer items-center justify-center border-0 bg-transparent no-underline transition-colors hover:no-underline",
  {
    variants: {
      variant: {
        ghost: "text-foreground hover:text-accent-hover",
        mobileNav:
          "px-3 py-0 text-foreground hover:text-accent dark:hover:text-accent-bright",
        action: [
          "w-16 flex-col py-[15px] text-foreground duration-300",
          "hover:text-accent-hover dark:hover:text-brand-bright",
        ],
        outline: [
          "rounded-[var(--hz-radius)] border border-brand/35 px-3.5 py-1.5 text-[13px] leading-[1.4] text-accent",
          "hover:bg-brand/8 dark:border-brand/40 dark:text-brand dark:hover:bg-brand/12",
        ],
      },
    },
    defaultVariants: {
      variant: "ghost",
    },
  },
);

export const badgeVariants = cva("inline-flex items-center font-semibold", {
  variants: {
    variant: {
      default:
        "rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-foreground",
      draftCorner: [
        "pointer-events-none absolute top-2.5 right-2.5 z-[2] select-none rounded-full",
        "bg-amber-600/92 px-2.5 py-0.5 text-xs leading-[1.6] text-white",
        "shadow-[0_1px_3px_rgba(0,0,0,0.35)] backdrop-saturate-120",
        "dark:bg-amber-500/92 dark:text-[#1a1a1a]",
      ],
      draftInline: [
        "inline-block rounded-full bg-amber-600/92 px-2 text-xs leading-[1.7]",
        "text-white align-middle dark:bg-amber-500/92 dark:text-[#1a1a1a]",
      ],
      tag: [
        "group gap-2 rounded-full border border-brand/15 bg-brand/[0.05] px-3.5 py-1.5",
        "text-[0.95rem] leading-none font-normal text-brand no-underline transition-colors",
        "hover:border-brand/45 hover:bg-brand/12 hover:text-brand hover:no-underline",
        "dark:border-white/15 dark:bg-white/8 dark:text-brand-sky",
        "dark:hover:border-brand-sky/40 dark:hover:bg-white/12 dark:hover:text-brand-sky",
      ],
      count: [
        "h-5 min-w-5 justify-center rounded-full bg-brand/12 px-1.5 text-xs text-brand tabular-nums transition-colors",
        "group-hover:bg-brand/20 dark:bg-white/12 dark:text-brand-sky dark:group-hover:bg-white/18",
      ],
    },
  },
  defaultVariants: {
    variant: "default",
  },
});

export const navItemVariants = cva(
  "mb-[10px] block cursor-pointer border-r-2 border-transparent text-foreground no-underline hover:no-underline",
  {
    variants: {
      variant: {
        sidebarHead: [
          "py-[30px] pr-[28px] pl-5 font-nav",
          "hover:border-r-brand/60 hover:bg-brand/5 hover:text-accent-deep",
          "dark:hover:bg-brand/2 dark:hover:text-brand-bright",
        ],
        sidebar: [
          "py-2 pr-[28px] pl-[30px] text-[20px]",
          "hover:border-r-brand/60 hover:bg-brand/5 hover:text-accent-deep",
          "dark:hover:bg-transparent dark:hover:text-brand-bright",
        ],
        drawer: [
          "px-[30px] py-2 text-[18px] transition-all duration-200 ease-linear",
          "hover:text-foreground",
        ],
      },
      active: {
        true: "",
        false: "",
      },
    },
    compoundVariants: [
      {
        variant: "sidebarHead",
        active: true,
        class:
          "border-r-brand bg-brand/10 text-accent-active dark:bg-brand/3 dark:text-foreground",
      },
      {
        variant: "sidebar",
        active: true,
        class:
          "border-r-brand bg-brand/10 text-accent-active dark:bg-brand/10 dark:text-brand-mid",
      },
      {
        variant: "drawer",
        active: true,
        class:
          "border-r-brand bg-brand/10 text-accent-deep dark:text-brand-light",
      },
    ],
    defaultVariants: {
      variant: "sidebar",
      active: false,
    },
  },
);

export const noticeVariants = cva(
  "mb-6 p-4.5 leading-6 text-[#444] [&>p:last-child]:mb-0",
  {
    variants: {
      type: {
        info: "bg-[#fff2db] dark:bg-[#373737] dark:text-foreground",
        warning: "bg-[#fae2e2] dark:bg-[#3c2424] dark:text-foreground",
        note: "bg-[#e7f2fa] dark:bg-[#24323c] dark:text-foreground",
        tip: "bg-[#e6f9e6] dark:bg-[#223528] dark:text-foreground",
      },
    },
    defaultVariants: {
      type: "info",
    },
  },
);

export const noticeTitleVariants = cva(
  "-mx-4.5 -mt-4.5 mb-3 flex items-center px-4.5 py-1 font-sans font-bold text-white",
  {
    variants: {
      type: {
        info: "bg-[#f0b37e] dark:bg-[#e17d25]",
        warning: "bg-[rgba(217,83,79,0.9)]",
        note: "bg-[#6ab0de]",
        tip: "bg-[rgba(92,184,92,0.8)]",
      },
    },
    defaultVariants: {
      type: "info",
    },
  },
);

export const iconVariants = cva(
  "inline-block shrink-0 select-none align-middle",
  {
    variants: {
      variant: {
        default: "h-6 w-6",
        meta: "relative -top-[0.08em] mr-[5px] ml-[3px] h-[0.95em] w-[0.95em]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);
