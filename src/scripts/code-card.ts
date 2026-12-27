/**
 * code-card — copy-to-clipboard for `.code-card` blocks (posts, standalone
 * pages, Code Groups, and Artalk comments).
 *
 * One delegated listener on `document` covers every code card on the page
 * including dynamically injected Artalk comment blocks. Zero dependencies.
 *
 * Supports two copy modes:
 *   - default: copies `code.innerText` (CSS `::before` line numbers and shell
 *     prompts are generated content and are never copied);
 *   - `data-copy-mode="commands"`: on interactive terminal session blocks,
 *     collects only `.line--cmd` and `.line--cont` lines (skipping terminal
 *     output) so commands paste cleanly into a shell.
 */

const COPIED_CLASS = "is-copied";
const RESET_MS = 1800;

/** Copy `text` to the clipboard, with a legacy execCommand fallback. */
async function copyText(text: string): Promise<void> {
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

export function initCodeCard(): void {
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
      btn.classList.add(COPIED_CLASS);
      const nextTimer = window.setTimeout(() => {
        btn.classList.remove(COPIED_CLASS);
        timers.delete(btn);
      }, RESET_MS);
      timers.set(btn, nextTimer);
    });
  });
}
