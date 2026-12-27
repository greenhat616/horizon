/**
 * shell-lines.ts — Shared Expressive-Code-style frame routing & 6-rule Shell
 * line classifier.
 *
 * Pure, zero-dependency TypeScript module consumed by BOTH:
 *   - Build-time `src/plugins/shiki-code-card.ts` (Shiki HAST transformer)
 *   - Runtime `src/scripts/comments.ts` (Artalk comment `pre > code` enhancer)
 *
 * Frame routing rules (modeled after Astro Starlight / Expressive Code):
 *   1. Explicit `frame="terminal" | "code" | "none"` fence meta always wins.
 *   2. Terminal languages (`sh`, `bash`, `zsh`, `shell`, `powershell`, `ps1`,
 *      `pwsh`, `cmd`, `bat`, `console`, `terminal`, …) render as Traffic Light
 *      terminal windows unless:
 *        - the first non-empty line is a `#!` Shebang script,
 *        - `title` names a script file (`*.sh`, `*.ps1`, `*.zsh`, `*.bat`, …), or
 *        - the snippet looks like pure timestamped/structured log output.
 *   3. Non-terminal languages default to `frame="code"`. Untitled code blocks
 *      (or `frame="none"`) render as sleek frameless `.code-card--bare` cards.
 */

export type CodeFrameKind = "terminal" | "code" | "none";
export type ShellMode = "command" | "session";
export type ShellLineKind = "cmd" | "cont" | "comment" | "out";

export interface ParsedCodeMeta {
  title?: string;
  frame?: CodeFrameKind;
  noLineNumbers: boolean;
}

export interface ResolvedCodeFrame {
  frame: CodeFrameKind;
  title?: string;
  noLineNumbers: boolean;
  /** True when the block should omit its header bar and use a floating top-right slot. */
  isBare: boolean;
}

export interface ShellLineInfo {
  kind: ShellLineKind;
  /** Non-copyable CSS `::before` prompt label for `kind === "cmd"`. */
  prompt?: string;
  /** Number of leading characters to strip from a session line's handwritten prompt. */
  stripLength: number;
}

export interface ShellClassification {
  mode: ShellMode;
  lines: ShellLineInfo[];
}

// ---------------------------------------------------------------------------
// Language sets & compact labels
// ---------------------------------------------------------------------------

export const TERMINAL_LANGS = new Set([
  "sh",
  "bash",
  "zsh",
  "shell",
  "shellscript",
  "powershell",
  "ps1",
  "pwsh",
  "cmd",
  "dos",
  "bat",
  "batch",
  "console",
  "terminal",
]);

const POWERSHELL_LANGS = new Set(["powershell", "ps1", "pwsh"]);
const CMD_LANGS = new Set(["cmd", "dos", "bat", "batch"]);
const SCRIPT_FILENAME_RE = /\.(?:sh|bash|zsh|ps1|psm1|psd1|bat|cmd)$/i;

/** Compact lowercase language badges for the quiet right-hand `.code-card__slot`. */
const SHORT_LANG_LABELS: Record<string, string> = {
  javascript: "js",
  js: "js",
  typescript: "ts",
  ts: "ts",
  jsx: "jsx",
  tsx: "tsx",
  html: "html",
  css: "css",
  scss: "scss",
  sass: "sass",
  less: "less",
  json: "json",
  json5: "json5",
  jsonc: "jsonc",
  yaml: "yaml",
  yml: "yaml",
  toml: "toml",
  ini: "ini",
  conf: "ini",
  markdown: "md",
  md: "md",
  mdx: "mdx",
  bash: "bash",
  sh: "sh",
  shell: "sh",
  shellscript: "sh",
  zsh: "zsh",
  powershell: "pwsh",
  ps1: "pwsh",
  pwsh: "pwsh",
  cmd: "cmd",
  dos: "cmd",
  bat: "bat",
  batch: "bat",
  console: "sh",
  terminal: "sh",
  php: "php",
  python: "py",
  py: "py",
  go: "go",
  rust: "rs",
  rs: "rs",
  java: "java",
  kotlin: "kt",
  c: "c",
  cpp: "cpp",
  "c++": "cpp",
  cs: "cs",
  csharp: "cs",
  sql: "sql",
  diff: "diff",
  docker: "docker",
  dockerfile: "docker",
  nginx: "nginx",
  vue: "vue",
  svelte: "svelte",
  astro: "astro",
  xml: "xml",
  http: "http",
  log: "log",
  text: "txt",
  plaintext: "txt",
  txt: "txt",
};

/** Compact quiet badge label for `.code-card__lang` (VitePress / Geist style). */
export function shortLangLabel(lang: string): string {
  const key = lang.trim().toLowerCase();
  if (!key) return "txt";
  return SHORT_LANG_LABELS[key] ?? key;
}

/** Friendly window caption for Traffic Light terminal bars without an explicit title. */
export function terminalCaption(lang: string): string {
  const key = lang.trim().toLowerCase();
  if (POWERSHELL_LANGS.has(key)) return "PowerShell";
  if (CMD_LANGS.has(key)) return "Command Prompt";
  if (key === "bash") return "Bash";
  if (key === "zsh") return "Zsh";
  return "Terminal";
}

// ---------------------------------------------------------------------------
// Meta parsing & Expressive Code frame resolution
// ---------------------------------------------------------------------------

/** Parse fence meta string (`title="x" frame="terminal|code|none" no-line-numbers`). */
export function parseCodeMeta(meta: string): ParsedCodeMeta {
  const titleMatch = meta.match(/title=(?:"([^"]*)"|'([^']*)')/);
  const title = titleMatch ? (titleMatch[1] ?? titleMatch[2]) : undefined;

  const frameMatch = meta.match(/frame=(?:"([^"]*)"|'([^']*)'|(\S+))/i);
  const rawFrame = (
    frameMatch?.[1] ??
    frameMatch?.[2] ??
    frameMatch?.[3] ??
    ""
  ).toLowerCase();
  const frame: CodeFrameKind | undefined =
    rawFrame === "terminal" || rawFrame === "code" || rawFrame === "none"
      ? rawFrame
      : undefined;

  const noLineNumbers = /(?:^|\s)no-line-numbers(?:\s|$)/i.test(meta);
  return { title, frame, noLineNumbers };
}

/** Detect timestamped or purely decorative log lines masquerading as `shell`. */
function isLikelyPureLog(rawCode: string): boolean {
  const nonEmpty = rawCode
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (nonEmpty.length === 0) return false;

  // If any line carries an explicit shell prompt, it is a session rather than pure log.
  if (nonEmpty.some((l) => matchHandwrittenPrompt(l) !== null)) return false;

  const logLineRe =
    /^(?:\[\d{4}-\d{2}-\d{2}[\sT]\d{2}:\d{2}:\d{2}|\d{4}-\d{2}-\d{2}[\sT]\d{2}:\d{2}:\d{2}|\[(?:INFO|WARN|ERROR|DEBUG|TRACE|OK|FAIL|\*)\]|\*{5,}|[├└│─]{2,})/i;
  const logCount = nonEmpty.filter((l) => logLineRe.test(l)).length;
  return logCount / nonEmpty.length >= 0.6;
}

/** Resolve frame kind, header visibility, and line-number defaults for a code block. */
export function resolveCodeFrame(
  rawCode: string,
  lang: string,
  meta = "",
): ResolvedCodeFrame {
  const normalizedLang = lang.trim().toLowerCase() || "text";
  const parsed = parseCodeMeta(meta);

  let frame: CodeFrameKind;
  if (parsed.frame) {
    frame = parsed.frame;
  } else if (!TERMINAL_LANGS.has(normalizedLang)) {
    frame = "code";
  } else {
    const firstNonEmpty =
      rawCode
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find(Boolean) ?? "";
    const hasShebang = firstNonEmpty.startsWith("#!");
    const isScriptFile = Boolean(
      parsed.title && SCRIPT_FILENAME_RE.test(parsed.title.trim()),
    );
    if (hasShebang || isScriptFile || isLikelyPureLog(rawCode)) {
      frame = "code";
    } else {
      frame = "terminal";
    }
  }

  const isBare = frame === "none" || (frame === "code" && !parsed.title);
  const noLineNumbers =
    parsed.noLineNumbers || frame === "terminal" || frame === "none";

  return {
    frame,
    title: parsed.title,
    noLineNumbers,
    isBare,
  };
}

// ---------------------------------------------------------------------------
// 6-rule Shell line lexer (command mode & session mode)
// ---------------------------------------------------------------------------

interface PromptMatch {
  prompt: string;
  stripLength: number;
}

/** Match handwritten interactive prompts at line start (`❯ `, `$ `, `PS> `, `gpg> `, `C:\dir>`). */
function matchHandwrittenPrompt(line: string): PromptMatch | null {
  // Starship / Oh-My-Zsh arrow prompt: `❯ cmd` or `➜ cmd`
  const arrow = line.match(/^(\s*(?:❯|➜)\s+)/);
  if (arrow?.[1]) {
    const sym = arrow[1].includes("➜") ? "➜" : "❯";
    return { prompt: sym, stripLength: arrow[1].length };
  }

  // POSIX shell prompt: `$ cmd` (requires whitespace after `$` so `$VAR=1` is never matched)
  const dollar = line.match(/^(\s*\$\s+)/);
  if (dollar?.[1]) {
    return { prompt: "$", stripLength: dollar[1].length };
  }

  // PowerShell prompt: `PS> cmd` or `PS C:\Users> cmd`
  const ps = line.match(/^(\s*PS(?:\s+[^>\r\n]+)?>\s+)/i);
  if (ps?.[1]) {
    return { prompt: "PS>", stripLength: ps[1].length };
  }

  // Windows CMD drive path prompt: `E:\GitHub>git clone ...`
  const winCmd = line.match(/^(\s*[A-Za-z]:\\[^>\r\n]*>\s*)/);
  if (winCmd?.[1]) {
    return { prompt: ">", stripLength: winCmd[1].length };
  }

  // Interactive CLI REPL prompts: `gpg> cmd`, `mysql> cmd`, `>>> cmd`
  const repl = line.match(
    /^(\s*(?:(gpg|mysql|sqlite3?|redis-cli|ftp)\s*>|>>>)\s+)/i,
  );
  if (repl?.[1]) {
    const tool = repl[2] ? `${repl[2].toLowerCase()}>` : ">>>";
    return { prompt: tool, stripLength: repl[1].length };
  }

  return null;
}

function defaultPromptForLang(lang: string): string {
  const key = lang.trim().toLowerCase();
  if (POWERSHELL_LANGS.has(key)) return "PS>";
  if (CMD_LANGS.has(key)) return ">";
  return "$";
}

interface LexState {
  inSingleQuote: boolean;
  inDoubleQuote: boolean;
  bracketDepth: number;
  heredocEnd: string | null;
  pendingCont: boolean;
}

function createLexState(): LexState {
  return {
    inSingleQuote: false,
    inDoubleQuote: false,
    bracketDepth: 0,
    heredocEnd: null,
    pendingCont: false,
  };
}

/**
 * Advance the 6-rule lexical state after consuming a command/continuation line.
 * Handles:
 *   1. Explicit continuation (`\` in POSIX, `` ` `` in PowerShell)
 *   2. Dangling pipe / logical operator (`|`, `||`, `&&`)
 *   3. Unclosed single / double quotes
 *   4. Unclosed `()` / `{}` / PowerShell `@()` / `@{}` blocks
 *   5. Heredoc `<<EOF` / `<<'EOF'` / `<<-EOF`
 *   6. Comments & blank lines (checked by caller before advancing)
 */
function advanceLexState(
  line: string,
  state: LexState,
  isPowerShell: boolean,
): void {
  const escapeChar = isPowerShell ? "`" : "\\";
  let effectiveCode = "";

  // Scan character-by-character to track quotes, brackets, and strip trailing `# comment`.
  for (let i = 0; i < line.length; i++) {
    const ch = line[i] ?? "";

    if (state.inSingleQuote) {
      effectiveCode += ch;
      if (ch === "'") {
        // PowerShell escapes single quotes inside single quotes via `''`.
        if (isPowerShell && line[i + 1] === "'") {
          effectiveCode += "'";
          i++;
        } else {
          state.inSingleQuote = false;
        }
      }
      continue;
    }

    if (state.inDoubleQuote) {
      effectiveCode += ch;
      if (ch === escapeChar && i + 1 < line.length) {
        effectiveCode += line[i + 1] ?? "";
        i++;
      } else if (ch === '"') {
        state.inDoubleQuote = false;
      }
      continue;
    }

    // Outside quotes: `#` starts a comment when at start or preceded by whitespace.
    if (ch === "#" && (i === 0 || /\s/.test(line[i - 1] ?? ""))) {
      break;
    }

    if (ch === escapeChar && i + 1 < line.length) {
      effectiveCode += ch + (line[i + 1] ?? "");
      i++;
      continue;
    }

    effectiveCode += ch;

    if (ch === "'") {
      state.inSingleQuote = true;
    } else if (ch === '"') {
      state.inDoubleQuote = true;
    } else if (ch === "(" || ch === "{") {
      state.bracketDepth++;
    } else if (ch === ")" || ch === "}") {
      state.bracketDepth = Math.max(0, state.bracketDepth - 1);
    }
  }

  const trimmed = effectiveCode.trimEnd();

  // Rule 5: Heredoc delimiter detection (`<<EOF`, `<<'EOF'`, `<<-"EOF"`).
  if (!isPowerShell && !state.inSingleQuote && !state.inDoubleQuote) {
    const hd = trimmed.match(
      /<<-?\s*['"]?([A-Za-z_][A-Za-z0-9_]*)['"]?(?:\s|$)/,
    );
    if (hd?.[1]) {
      state.heredocEnd = hd[1];
    }
  }

  // Rule 1: Explicit line continuation (`\` in POSIX, `` ` `` in PowerShell).
  let hasExplicitCont = false;
  if (isPowerShell) {
    // Count trailing backticks; an odd count means line continuation.
    const bt = trimmed.match(/`+$/);
    if (bt && bt[0].length % 2 === 1) {
      hasExplicitCont = true;
    }
  } else {
    // Count trailing backslashes; an odd count means line continuation.
    const bs = trimmed.match(/\\+$/);
    if (bs && bs[0].length % 2 === 1) {
      hasExplicitCont = true;
    }
  }

  // Rule 2: Dangling pipe or boolean connector (`|`, `||`, `&&`), excluding `;`.
  const hasDanglingOp =
    !state.inSingleQuote &&
    !state.inDoubleQuote &&
    /(?:\|\||&&|\|)$/.test(trimmed);

  state.pendingCont = hasExplicitCont || hasDanglingOp;
}

/** Classify every line of a terminal code block into command/continuation/comment/output. */
export function classifyShellLines(
  rawCode: string,
  lang: string,
): ShellClassification {
  // Trim at most one trailing newline (Shiki does not emit a trailing empty line for it).
  const normalized = rawCode.replace(/\r\n/g, "\n").replace(/\n$/, "");
  const rawLines = normalized.length === 0 ? [""] : normalized.split("\n");
  const isPowerShell = POWERSHELL_LANGS.has(lang.trim().toLowerCase());
  const defaultPrompt = defaultPromptForLang(lang);

  const promptMatches = rawLines.map((line) => matchHandwrittenPrompt(line));
  const isSession = promptMatches.some((m) => m !== null);
  const state = createLexState();
  const result: ShellLineInfo[] = [];

  if (isSession) {
    for (let i = 0; i < rawLines.length; i++) {
      const line = rawLines[i] ?? "";
      const match = promptMatches[i] ?? null;

      // Active heredoc continuation from a previous command.
      if (state.heredocEnd !== null) {
        result.push({ kind: "cont", stripLength: 0 });
        if (line.trim() === state.heredocEnd) {
          state.heredocEnd = null;
        }
        continue;
      }

      // Active multi-line continuation of the preceding command.
      if (
        state.pendingCont ||
        state.inSingleQuote ||
        state.inDoubleQuote ||
        state.bracketDepth > 0
      ) {
        result.push({ kind: "cont", stripLength: 0 });
        advanceLexState(line, state, isPowerShell);
        continue;
      }

      if (match) {
        result.push({
          kind: "cmd",
          prompt: match.prompt,
          stripLength: match.stripLength,
        });
        const cmdBody = line.slice(match.stripLength);
        advanceLexState(cmdBody, state, isPowerShell);
        continue;
      }

      if (line.trim() === "") {
        result.push({ kind: "comment", stripLength: 0 });
      } else {
        result.push({ kind: "out", stripLength: 0 });
      }
    }

    return { mode: "session", lines: result };
  }

  // Pure command mode: 6-rule lexical state machine.
  for (const line of rawLines) {
    if (state.heredocEnd !== null) {
      result.push({ kind: "cont", stripLength: 0 });
      if (line.trim() === state.heredocEnd) {
        state.heredocEnd = null;
      }
      continue;
    }

    if (
      state.pendingCont ||
      state.inSingleQuote ||
      state.inDoubleQuote ||
      state.bracketDepth > 0
    ) {
      result.push({ kind: "cont", stripLength: 0 });
      advanceLexState(line, state, isPowerShell);
      continue;
    }

    if (/^\s*$/.test(line) || /^\s*#/.test(line)) {
      result.push({ kind: "comment", stripLength: 0 });
      continue;
    }

    result.push({ kind: "cmd", prompt: defaultPrompt, stripLength: 0 });
    advanceLexState(line, state, isPowerShell);
  }

  return { mode: "command", lines: result };
}
