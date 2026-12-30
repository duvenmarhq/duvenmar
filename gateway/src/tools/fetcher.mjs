import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import http from "node:http";
import https from "node:https";

/*
 * Isolated page reader. Rules: http(s) only, ports 80/443, every resolved address must be public,
 * the socket connects to the address we vetted (no DNS rebinding), manual redirects (max 3, each re-vetted),
 * 2 MB / 10 s limits, text-like content only. In production this runs as its own OS user (see DEPLOY.md).
 */
const MAX_BYTES = 2 * 1024 * 1024;
const TIMEOUT = 10_000; // one idle socket
const DEADLINE = 20_000; // the whole read, redirects included, so a page that drips bytes cannot hold a task

const blocked = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24],
  ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3],
]) blocked.addSubnet(net, bits, "ipv4");
// IPv6: only global unicast (2000::/3) is allowed, minus ranges that embed or tunnel other addresses.
// Everything else, IPv4-mapped (::ffff:7f00:1), NAT64, link-local and ULA included, falls outside it.
const globalV6 = new BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");
for (const [net, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]]) blocked.addSubnet(net, bits, "ipv6");
export const isPrivate = (ip) =>
  isIP(ip) === 4 ? blocked.check(ip, "ipv4") : isIP(ip) === 6 ? !globalV6.check(ip, "ipv6") || blocked.check(ip, "ipv6") : true;

async function vet(u) {
  if (!["http:", "https:"].includes(u.protocol)) throw new Error("scheme_not_allowed");
  if (u.username || u.password) throw new Error("credentials_in_url");
  if (u.port && !["80", "443"].includes(u.port)) throw new Error("port_not_allowed");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const addrs = isIP(host) ? [{ address: host, family: isIP(host) }] : await lookup(host, { all: true, verbatim: true });
  if (!addrs.length || addrs.some((a) => isPrivate(a.address))) throw new Error("address_not_allowed");
  return addrs[0];
}

function get(u, addr, signal) {
  return new Promise((resolve, reject) => {
    const mod = u.protocol === "https:" ? https : http;
    const req = mod.request(
      u,
      {
        method: "GET",
        signal,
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

const SKIP = new Set(["script", "style", "noscript", "svg", "iframe", "template"]);
const BREAK = new Set(["br", "p", "div", "li", "h1", "h2", "h3", "h4", "h5", "h6", "tr", "section", "article"]);
const entities = (s) =>
  s.replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (_, e) => ({ nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" })[e]);

/** One forward pass, linear in the page size: regexes over hostile HTML can backtrack for minutes and stall every task. */
export function htmlToText(html) {
  const lower = html.replace(/[A-Z]+/g, (s) => s.toLowerCase()); // same length as html
  const out = [];
  let title = "";
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf("<", i);
    if (lt < 0) {
      out.push(html.slice(i));
      break;
    }
    out.push(html.slice(i, lt));
    if (html.startsWith("<!--", lt)) {
      const end = html.indexOf("-->", lt + 4);
      if (end < 0) break;
      i = end + 3;
      continue;
    }
    const gt = html.indexOf(">", lt + 1);
    if (gt < 0) {
      out.push(html.slice(lt));
      break;
    }
    const name = (/^\/?([a-z][a-z0-9]*)/.exec(lower.slice(lt + 1, lt + 14)) || [])[1];
    i = gt + 1;
    if (!name && !/[!?/]/.test(html[lt + 1])) {
      out.push("<"); // a bare "<" in text, not a tag
      i = lt + 1;
      continue;
    }
    const closing = html[lt + 1] === "/";
    if (!closing && (SKIP.has(name) || name === "title")) {
      const end = lower.indexOf(`</${name}`, i);
      if (name === "title" && !title && end >= 0) title = html.slice(i, end);
      if (end < 0) break;
      const close = html.indexOf(">", end);
      i = close < 0 ? html.length : close + 1;
    }
    out.push(!closing && BREAK.has(name) ? "\n" : " ");
  }
  const text = entities(out.join("")).replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n\n").trim();
  return { title: entities(title).trim().replace(/\s+/g, " ").slice(0, 300), text };
}

export async function fetchPage(raw, { signal } = {}) {
  let u = new URL(raw);
  const deadline = AbortSignal.timeout(DEADLINE);
  const sig = signal ? AbortSignal.any([signal, deadline]) : deadline;
  for (let hop = 0; hop < 4; hop++) {
    const addr = await vet(u);
    const r = await get(u, addr, sig).catch((e) => {
      throw deadline.aborted ? new Error("timeout") : e;
    });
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
