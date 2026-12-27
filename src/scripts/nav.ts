/**
 * nav.ts — Scroll-driven nav transparency, mobile drawer, back-to-top.
 * Pure DOM, zero runtime deps. Uses semantic `data-*` state attributes
 * consumed directly by Tailwind `data-[...]:` variants.
 *
 * Expected DOM:
 *   [data-nav]           — mobile sticky <nav> (receives data-nav-opaque="true|false")
 *   [data-page-head]     — page hero whose height drives nav fade
 *   [data-drawer]        — mobile drawer (receives data-open="true|false")
 *   [data-drawer-mask]   — mobile drawer backdrop (receives data-open="true|false")
 *   [data-drawer-toggle] — hamburger button(s)
 *   [data-back-to-top]   — back-to-top button
 */

function sgn(t: number, x: number): number {
  if (x <= t) return 0;
  if (x >= 1 - t) return 1;
  const k = 1 / (1 - 2 * t);
  return k * (x - t);
}

function debounce<T extends (...args: unknown[]) => void>(
  fn: T,
  wait: number,
): T {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return function (this: unknown, ...args: Parameters<T>) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), wait);
  } as T;
}

function getScrollTop(): number {
  return (
    window.pageYOffset ??
    window.scrollY ??
    document.documentElement.scrollTop ??
    document.body.scrollTop ??
    0
  );
}

function initNavScroll(nav: HTMLElement, pageHead: HTMLElement): () => void {
  function update(): void {
    const scrollY = getScrollTop();
    const navH = nav.offsetHeight;
    const headH = pageHead.offsetHeight;
    const ratio = headH - navH * 0.8 > 0 ? scrollY / (headH - navH * 0.8) : 1;
    const clamped = Math.min(1, Math.max(0, ratio));
    const opacity = sgn(0.0, clamped) >= 1 ? 1 : 0;
    nav.setAttribute("data-nav-opaque", String(opacity === 1));
    nav.style.setProperty("--nav-opacity", String(opacity));
  }

  const onScroll = debounce(update, 50);
  const onResize = debounce(update, 100);

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onResize, { passive: true });
  update();

  return () => {
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("resize", onResize);
  };
}

function initDrawer(
  drawer: HTMLElement,
  toggleBtns: NodeListOf<HTMLElement>,
  mask: HTMLElement | null,
): void {
  const isOpen = (): boolean => drawer.dataset["open"] === "true";

  function setOpen(opened: boolean): void {
    drawer.setAttribute("data-open", String(opened));
    drawer.setAttribute("aria-hidden", String(!opened));
    mask?.setAttribute("data-open", String(opened));
    mask?.setAttribute("aria-hidden", String(!opened));
    toggleBtns.forEach((btn) =>
      btn.setAttribute("aria-expanded", String(opened)),
    );
  }

  toggleBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      setOpen(!isOpen());
    });
  });

  mask?.addEventListener("click", () => setOpen(false));

  drawer.querySelectorAll<HTMLAnchorElement>("a[href]").forEach((link) => {
    link.addEventListener("click", () => setOpen(false));
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isOpen()) {
      setOpen(false);
    }
  });
}

function initBackToTop(btn: HTMLElement): void {
  function syncVisibility(): void {
    const visible = getScrollTop() > 300;
    btn.setAttribute("data-visible", String(visible));
    btn.setAttribute("aria-hidden", String(!visible));
  }

  window.addEventListener("scroll", debounce(syncVisibility, 50), {
    passive: true,
  });
  btn.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  syncVisibility();
}

/** Wire up all navigation behaviours. Call once after DOMContentLoaded. */
export function initNav(): void {
  const nav = document.querySelector<HTMLElement>("[data-nav]");
  const pageHead = document.querySelector<HTMLElement>("[data-page-head]");
  const drawer = document.querySelector<HTMLElement>("[data-drawer]");
  const drawerMask = document.querySelector<HTMLElement>("[data-drawer-mask]");
  const toggleBtns = document.querySelectorAll<HTMLElement>(
    "[data-drawer-toggle]",
  );
  const backToTop = document.querySelector<HTMLElement>("[data-back-to-top]");

  if (nav && pageHead) initNavScroll(nav, pageHead);
  if (drawer && toggleBtns.length) initDrawer(drawer, toggleBtns, drawerMask);
  if (backToTop) initBackToTop(backToTop);
}
