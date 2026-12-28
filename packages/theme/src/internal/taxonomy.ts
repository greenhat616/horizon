/**
 * taxonomy.ts — URL normalisation helpers for tags and categories (Hugo parity).
 */
export function urlizeTerm(term: string): string {
  let result = "";

  for (const ch of term) {
    const code = ch.codePointAt(0) ?? 0;

    if (code > 127) {
      result += ch;
    } else if (ch >= "A" && ch <= "Z") {
      result += ch.toLowerCase();
    } else if (ch >= "a" && ch <= "z") {
      result += ch;
    } else if (ch >= "0" && ch <= "9") {
      result += ch;
    } else if (ch === " " || ch === "_") {
      result += "-";
    } else if (ch === "-") {
      result += "-";
    }
  }

  return result.replace(/-{2,}/g, "-").replace(/^-+|-+$/g, "");
}
