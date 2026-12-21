import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import http from "node:http";
import https from "node:https";

/*
 * Isolated page reader. Rules: http(s) only, ports 80/443, every resolved address must be public,
 * the socket connects to the address we vetted (no DNS rebinding), manual redirects (max 3, each re-vetted),
 * 2 MB / 10 s limits, text-like content only. In production this runs as its own OS user (see DEPLOY.md).
 */
const MAX_BYTES = 2 * 1024 * 1024;
const TIMEOUT = 10_000;

function privateV4(ip) {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}
function privateV6(ip) {
  const x = ip.toLowerCase();
  if (x === "::" || x === "::1") return true;
  if (x.startsWith("::ffff:")) return privateV4(x.slice(7));
  return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(x) || x.startsWith("64:ff9b") || x.startsWith("2001:db8");
}
export const isPrivate = (ip) => (isIP(ip) === 4 ? privateV4(ip) : isIP(ip) === 6 ? privateV6(ip) : true);

async function vet(u) {
  if (!["http:", "https:"].includes(u.protocol)) throw new Error("scheme_not_allowed");
  if (u.username || u.password) throw new Error("credentials_in_url");
  if (u.port && !["80", "443"].includes(u.port)) throw new Error("port_not_allowed");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const addrs = isIP(host) ? [{ address: host, family: isIP(host) }] : await lookup(host, { all: true, verbatim: true });
  if (!addrs.length || addrs.some((a) => isPrivate(a.address))) throw new Error("address_not_allowed");
  return addrs[0];
}

function get(u, addr) {
  return new Promise((resolve, reject) => {
    const mod = u.protocol === "https:" ? https : http;
    const req = mod.request(
      u,
      {
        method: "GET",
        timeout: TIMEOUT,
        headers: { "user-agent": "DuvenmarReader/1.0", accept: "text/html,text/plain,application/json;q=0.9,*/*;q=0.1" },
        // Pin the connection to the vetted address; TLS still validates the hostname.
        lookup: (_h, opts, cb) => (opts && opts.all ? cb(null, [addr]) : cb(null, addr.address, addr.family)),
      },
      (res) => {
        const chunks = [];
        let size = 0;
        res.on("data", (c) => {
          size += c.length;
          if (size > MAX_BYTES) {
            req.destroy();
            reject(new Error("too_large"));
          } else chunks.push(c);
        });
        res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
        res.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    req.end();
  });
}

export function htmlToText(html) {
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "";
  const text = html
    .replace(/<(script|style|noscript|svg|iframe|template)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(br|p|div|li|h[1-6]|tr|section|article)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
  return { title: title.trim().replace(/\s+/g, " "), text };
}

export async function fetchPage(raw) {
  let u = new URL(raw);
  for (let hop = 0; hop < 4; hop++) {
    const addr = await vet(u);
    const r = await get(u, addr);
    if (r.status >= 300 && r.status < 400 && r.headers.location) {
      u = new URL(r.headers.location, u);
      continue;
    }
    if (r.status >= 400) throw new Error(`http_${r.status}`);
    const type = String(r.headers["content-type"] || "");
    if (!/text\/|json|xml/.test(type)) throw new Error("content_type_not_allowed");
    const body = r.body.toString("utf8");
    const { title, text } = /html/.test(type) ? htmlToText(body) : { title: "", text: body };
    return { url: u.toString(), title, text: text.slice(0, 20_000), truncated: text.length > 20_000 };
  }
  throw new Error("too_many_redirects");
}
