import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PREFS_SCRIPT } from "@/lib/prefs-script";

/** Every host the browser may call directly: our own origin (pages, API, live runs) and the public chain RPC. */
const CONNECT = "'self' https://robinhood-rpc.publicnode.com";

const sha = (text: string) => `'sha256-${createHash("sha256").update(text, "utf8").digest("base64")}'`;

const policy = (script: string) =>
  [
    "default-src 'none'",
    `script-src 'self' ${script}`,
    // React and GSAP write style attributes; no user content ever reaches a style.
    "style-src 'self' 'unsafe-inline'",
    // data: covers the inline noise texture and wallet icons (EIP-6963 announces them as data URIs).
    "img-src 'self' data:",
    "font-src 'self'",
    "media-src 'self'",
    "manifest-src 'self'",
    `connect-src ${CONNECT}`,
    "form-action 'self'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join("; ");

export function inlineHashes(html: string): string[] {
  const out = new Set<string>();
  for (const [, attrs, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (!/\ssrc=/.test(attrs) && body) out.add(sha(body));
  }
  return [...out];
}

const cache = new Map<string, Promise<string[] | null>>();

/** Hashes of the inline scripts in a page prerendered by `next build`. Null when there is no such file. */
function prerendered(page: string) {
  let hit = cache.get(page);
  if (!hit) {
    hit = readFile(path.join(process.cwd(), ".next/server/app", `${page}.html`), "utf8").then(inlineHashes, () => null);
    cache.set(page, hit);
  }
  return hit;
}

/** Policy for a static page. `page` must come from the route whitelist, never straight from the URL. */
export async function staticPolicy(page: string) {
  const hashes = await prerendered(page);
  // Without the build output the site must still work, so fall back to a weaker policy instead of a broken page.
  return policy(hashes ? hashes.join(" ") : "'unsafe-inline'");
}

/** Policy for a page rendered per request: Next puts the nonce on its own scripts, the shell's scripts go by hash. */
export async function noncePolicy(shell: string) {
  const nonce = crypto.randomUUID().replaceAll("-", "");
  const hashes = new Set([sha(PREFS_SCRIPT), ...((await prerendered(shell)) ?? [])]);
  return policy(`'nonce-${nonce}' ${[...hashes].join(" ")}`);
}
