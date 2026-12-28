/**
 * theme.ts — Dark mode toggle (vanilla TS, zero runtime deps).
 */

const DEFAULT_STORAGE_KEY = "horizon-theme";

function getStorageKey(): string {
  return document.documentElement.dataset.themeKey || DEFAULT_STORAGE_KEY;
}

function getCookie(name: string): string | undefined {
  const match = document.cookie.match(
    new RegExp(
      "(?:^|; )" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "=([^;]*)",
    ),
  );
  return match ? decodeURIComponent(match[1]) : undefined;
}

function setCookie(name: string, value: string, days = 365): void {
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax`;
}

function getNightRaw(): "1" | "0" {
  const cookie = getCookie(getStorageKey());
  if (cookie !== undefined) return cookie === "1" ? "1" : "0";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "1" : "0";
}

function applyDark(dark: boolean): void {
  const root = document.documentElement;
  root.classList.toggle("night", dark);
  root.classList.toggle("dark", dark);

  const meta = document.head.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]',
  );
  if (meta) {
    meta.content = getComputedStyle(root)
      .getPropertyValue("--nav-bar-background-color")
      .trim();
  }
}

/** Sync dark-mode state from cookie / media-query on page load. */
export function initTheme(): void {
  const isDark = getNightRaw() === "1";
  setCookie(getStorageKey(), isDark ? "1" : "0");
  applyDark(isDark);
}

/** Toggle dark mode. Safe to call from onclick attributes via window.toggleDarkMode(). */
export function toggleDarkMode(): void {
  const willBeDark = !document.documentElement.classList.contains("night");
  setCookie(getStorageKey(), willBeDark ? "1" : "0");
  applyDark(willBeDark);
}

declare global {
  interface Window {
    toggleDarkMode: () => void;
  }
}
if (typeof window !== "undefined") {
  window.toggleDarkMode = toggleDarkMode;
}
