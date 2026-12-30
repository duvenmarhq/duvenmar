import { config } from "./config.mjs";

export class HttpError extends Error {
  constructor(status, code, msg) {
    super(msg || code);
    this.status = status;
    this.code = code;
  }
}

export function send(res, status, body, headers = {}) {
  const json = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    ...headers,
  });
  res.end(json);
}

export async function readBody(req, limit = 64 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new HttpError(413, "too_large");
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}

export async function readJson(req) {
  if (!(req.headers["content-type"] || "").startsWith("application/json")) throw new HttpError(415, "json_only");
  try {
    return JSON.parse((await readBody(req)).toString("utf8") || "{}");
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, "bad_json");
  }
}

/** Writes must come from our own web origin (cookie is SameSite=Lax; this closes the rest). */
export function checkOrigin(req) {
  const o = req.headers.origin;
  if (o && o.replace(/\/$/, "") !== config.appOrigin) throw new HttpError(403, "bad_origin");
}

/** Client IP; behind nginx only X-Real-IP set by our proxy is trusted. IPv6 is keyed by /64. */
export function ipKey(req) {
  const ip = (req.headers["x-real-ip"] || req.socket.remoteAddress || "").toString().replace(/^::ffff:/, "");
  if (ip.includes(":")) return ip.split(":").slice(0, 4).join(":") + "::/64";
  return ip;
}

export function cookies(req) {
  return Object.fromEntries(
    (req.headers.cookie || "")
      .split(";")
      .map((c) => c.trim().split("="))
      .filter((p) => p.length === 2)
      .map(([k, v]) => {
        try {
          return [k, decodeURIComponent(v)];
        } catch {
          return [k, v]; // malformed cookie from the client
        }
      }),
  );
}

/* Small per-key token bucket for abuse limits. */
const buckets = new Map();
// A bucket untouched for a minute is full again, so dropping it changes nothing and keeps memory flat.
setInterval(() => {
  const old = Date.now() - 60_000;
  for (const [k, b] of buckets) if (b.t < old) buckets.delete(k);
}, 60_000).unref();
export function rateLimit(key, perMin) {
  const now = Date.now();
  const b = buckets.get(key) || { t: now, n: perMin };
  b.n = Math.min(perMin, b.n + ((now - b.t) / 60000) * perMin);
  b.t = now;
  if (b.n < 1) throw new HttpError(429, "rate_limited");
  b.n -= 1;
  buckets.set(key, b);
}
