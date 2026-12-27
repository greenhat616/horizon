/**
 * code-card-client.ts — Delegated copy-to-clipboard behavior for `.code-card`
 * blocks (posts, standalone pages, Code Groups, and dynamically injected
 * Artalk comments).
 *
 * Automatically injected into every page by `@horizon/astro-markdown` via
 * `injectScript("page", ...)` when `codeCard.injectCopyScript` is enabled.
 *
 * Supports two copy modes:
 *   - default: copies `code.innerText` (CSS `::before` line numbers and shell
 *     prompts are generated content and are never copied);
 *   - `data-copy-mode="commands"`: on interactive terminal session blocks,
 *     collects only `.line--cmd` and `.line--cont` lines (skipping terminal
 *     output) so commands paste cleanly into a shell.
 */

export interface CodeCardClientOptions {
  /** CSS class toggled on the copy button after copying (default: "is-copied"). */
  copiedClass?: string;
  /** Duration in milliseconds before removing `copiedClass` (default: 1800). */
  resetMs?: number;
}

let initialized = false;

/** Copy `text` to the clipboard, with a legacy `execCommand` fallback. */
export async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      /* fall through to legacy path (e.g. insecure context) */
    }
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.top = "-9999px";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand("copy");
  } catch {
    /* best effort */
  }
  ta.remove();
}

function extractCopyText(btn: HTMLButtonElement, code: HTMLElement): string {
  if (btn.dataset.copyMode === "commands") {
    const cmdLines = code.querySelectorAll<HTMLElement>(
      ".line--cmd, .line--cont",
    );
    if (cmdLines.length > 0) {
      return Array.from(cmdLines, (el) =>
        el.innerText.replace(/\r?\n$/, ""),
      ).join("\n");
    }
  }
  return code.innerText.replace(/\n$/, "");
}

/** Attach a single idempotent delegated click listener for `.code-card__copy`. */
export function initCodeCard(options: CodeCardClientOptions = {}): void {
  if (initialized || typeof document === "undefined") return;
  initialized = true;

  const copiedClass = options.copiedClass ?? "is-copied";
  const resetMs = options.resetMs ?? 1800;
  const timers = new WeakMap<HTMLButtonElement, number>();

  document.addEventListener("click", (event) => {
    const target = event.target as Element | null;
    const btn = target?.closest<HTMLButtonElement>(".code-card__copy");
    if (!btn) return;

    const code = btn
      .closest(".code-card")
      ?.querySelector<HTMLElement>("pre code");
    if (!code) return;

    const text = extractCopyText(btn, code);

    void copyText(text).then(() => {
      const prevTimer = timers.get(btn);
      if (prevTimer !== undefined) {
        window.clearTimeout(prevTimer);
      }
      btn.classList.add(copiedClass);
      const nextTimer = window.setTimeout(() => {
        btn.classList.remove(copiedClass);
        timers.delete(btn);
      }, resetMs);
      timers.set(btn, nextTimer);
    });
  });
}
