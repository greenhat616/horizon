/**
 * sri-cli.ts — Zero-dependency Subresource Integrity (SRI) digest generator
 * and primary/fallback byte-parity verifier for `astro-site-guard sri`.
 */

import {
  assertNoBannedCdnUrl,
  computeSriHash,
  DEFAULT_BANNED_CDN,
} from "./cdn.ts";

export interface SriResult {
  readonly primary: string;
  readonly fallback?: string;
  readonly integrity: string;
  readonly crossorigin: "anonymous";
  readonly bytes: number;
  readonly type: "script" | "style";
}

function inferAssetType(url: string): "script" | "style" {
  const clean = url.split(/[?#]/)[0]?.toLowerCase() ?? "";
  return clean.endsWith(".css") ? "style" : "script";
}

async function fetchBytes(url: string): Promise<Uint8Array> {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(`Unsupported URL protocol "${parsed.protocol}": ${url}`);
  }
  assertNoBannedCdnUrl(url, DEFAULT_BANNED_CDN);

  const response = await fetch(url, { redirect: "follow" });
  if (!response.ok) {
    throw new Error(
      `Failed to fetch ${url}: HTTP ${response.status} ${response.statusText}`,
    );
  }
  return new Uint8Array(await response.arrayBuffer());
}

/**
 * Fetch primary (and optional fallback) CDN asset URLs, compute their SHA-384
 * SRI hash, and assert byte-identical parity when a fallback is provided.
 */
export async function generateSriForUrls(
  primaryUrl: string,
  fallbackUrl?: string,
  algorithm: "sha256" | "sha384" | "sha512" = "sha384",
): Promise<SriResult> {
  const primaryBytes = await fetchBytes(primaryUrl);
  const primaryHash = computeSriHash(primaryBytes, algorithm);

  if (fallbackUrl) {
    const fallbackBytes = await fetchBytes(fallbackUrl);
    const fallbackHash = computeSriHash(fallbackBytes, algorithm);
    if (fallbackHash !== primaryHash) {
      throw new Error(
        `SRI mismatch between primary and fallback!\n` +
          `  primary  (${primaryBytes.byteLength} B): ${primaryHash}  ${primaryUrl}\n` +
          `  fallback (${fallbackBytes.byteLength} B): ${fallbackHash}  ${fallbackUrl}`,
      );
    }
  }

  return {
    primary: primaryUrl,
    ...(fallbackUrl ? { fallback: fallbackUrl } : {}),
    integrity: primaryHash,
    crossorigin: "anonymous",
    bytes: primaryBytes.byteLength,
    type: inferAssetType(primaryUrl),
  };
}

/** CLI handler for `astro-site-guard sri <primaryUrl> [fallbackUrl] [--json] [--alg sha256|sha384|sha512]`. */
export async function runSriCommand(args: readonly string[]): Promise<number> {
  let asJson = false;
  let algorithm: "sha256" | "sha384" | "sha512" = "sha384";
  const urls: string[] = [];

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "--json") {
      asJson = true;
    } else if (arg === "--alg" && args[i + 1]) {
      const alg = args[i + 1];
      if (alg !== "sha256" && alg !== "sha384" && alg !== "sha512") {
        console.error(
          `Unsupported algorithm "${alg}". Use sha256, sha384, or sha512.`,
        );
        return 1;
      }
      algorithm = alg;
      i += 1;
    } else if (!arg.startsWith("-")) {
      urls.push(arg);
    }
  }

  if (urls.length === 0 || urls.length > 2) {
    console.error(
      "Usage: astro-site-guard sri <primary-url> [fallback-url] [--alg sha384] [--json]",
    );
    return 1;
  }

  try {
    const result = await generateSriForUrls(urls[0], urls[1], algorithm);
    if (asJson) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(`integrity: ${result.integrity}`);
      console.log(`bytes:     ${result.bytes}`);
      console.log(`type:      ${result.type}`);
      if (result.fallback) {
        console.log("parity:    primary and fallback match byte-for-byte");
      }
    }
    return 0;
  } catch (error) {
    // `error` is typed `unknown` in catch clauses; narrow before printing.
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[@horizon/astro-site-guard] ${message}`);
    return 1;
  }
}
