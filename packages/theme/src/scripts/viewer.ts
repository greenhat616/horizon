/**
 * viewer.ts — Lazy-load ViewerJS for post image lightbox.
 */

import { CDN, type CdnResource } from "../internal/cdn.ts";

const VIEWER_CSS = CDN["viewerjs-css"];
const VIEWER_JS = CDN["viewerjs-js"];

interface ViewerConstructor {
  new (
    element: HTMLElement,
    options?: Record<string, unknown>,
  ): { destroy(): void };
}

declare global {
  interface Window {
    Viewer?: ViewerConstructor;
  }
}

function injectCSS(res: CdnResource): void {
  if (document.querySelector(`link[href="${res.primary}"]`)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = res.primary;
  link.integrity = res.integrity;
  link.crossOrigin = res.crossorigin;
  link.onerror = () => {
    const fb = document.createElement("link");
    fb.rel = "stylesheet";
    fb.href = res.fallback;
    fb.integrity = res.integrity;
    fb.crossOrigin = res.crossorigin;
    document.head.appendChild(fb);
  };
  document.head.appendChild(link);
}

function injectJS(res: CdnResource): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.Viewer) {
      resolve();
      return;
    }
    const script = document.createElement("script");
    script.src = res.primary;
    script.integrity = res.integrity;
    script.crossOrigin = res.crossorigin;
    script.async = false;
    script.onerror = () => {
      const fb = document.createElement("script");
      fb.src = res.fallback;
      fb.integrity = res.integrity;
      fb.crossOrigin = res.crossorigin;
      fb.onload = () => resolve();
      fb.onerror = () =>
        reject(new Error("ViewerJS failed to load from both CDNs"));
      document.head.appendChild(fb);
    };
    script.onload = () => resolve();
    document.head.appendChild(script);
  });
}

async function loadViewer(scope: HTMLElement): Promise<void> {
  injectCSS(VIEWER_CSS);
  await injectJS(VIEWER_JS);

  const ViewerCtor = window.Viewer;
  if (!ViewerCtor) return;
  new ViewerCtor(scope);
}

/**
 * Attach a one-time click listener to each image inside `[data-viewer-scope]`.
 */
export function initViewer(): void {
  const scope = document.querySelector<HTMLElement>("[data-viewer-scope]");
  if (!scope) return;

  const imgs = scope.querySelectorAll<HTMLImageElement>("img");
  if (!imgs.length) return;

  let loaded = false;

  const load = () => {
    if (loaded) return;
    loaded = true;
    loadViewer(scope).catch(console.error);
  };

  imgs.forEach((img) => {
    img.style.cursor = "zoom-in";
    img.addEventListener("click", load, { once: true });
  });
}
