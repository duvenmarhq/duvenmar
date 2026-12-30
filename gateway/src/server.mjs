import http from "node:http";
import { randomUUID } from "node:crypto";
import { db } from "./db.mjs";
import { config, PROD } from "./config.mjs";
import { HttpError, send, readJson, readBody, checkOrigin, ipKey, rateLimit } from "./http.mjs";
import { isAddress, getAddress } from "viem";
import { createSiweMessage } from "viem/siwe";
import { newNonce, signIn, signOut, sessionOf, requireSession } from "./auth.mjs";
import { balanceOf } from "./ledger.mjs";
import { TIERS } from "./models.mjs";
import { bus, createTask, stopTask, continueTask, recover } from "./agent.mjs";
import { closeSlots, proofFor, slotPublic, slotOf } from "./records.mjs";
import { shareOf, shareTask, unshareTask, reportPublic } from "./reports.mjs";

const day = () => new Date().toISOString().slice(0, 10);
const usdToMicro = (v) => Math.round(Number(v) * 1e6);
const MAX_CAP = 5_000_000; // $5 per task at most

function freeLeft(ip) {
  if (!config.freeTry) return 0;
  return db.prepare("SELECT 1 FROM free_use WHERE day = ? AND ip_key = ?").get(day(), ip) ? 0 : 1;
}
function freeSpentToday() {
  const start = new Date(day() + "T00:00:00Z").getTime();
  return db.prepare("SELECT COALESCE(SUM(paid_micro),0) s FROM records WHERE account = '' AND ts >= ?").get(start).s;
}

function taskView(t, withAnswer = true) {
  return {
    id: t.id,
    text: t.text,
    tier: TIERS[t.tier].name,
    status: t.status,
    cap: t.cap_micro,
    spent: t.spent_micro,
    free: !!t.free,
    created: t.created,
    ...(withAnswer ? { answer: t.answer, sources: JSON.parse(t.sources || "[]"), share: shareOf(t.id) } : {}),
  };
}
function ownTask(req, id) {
  const t = db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
  if (!t) throw new HttpError(404, "not_found");
  const me = sessionOf(req);
  if (t.account ? t.account !== me : t.ip_key !== ipKey(req)) throw new HttpError(404, "not_found");
  return t;
}

const routes = [
  ["GET", /^\/api\/health$/, () => ({ ok: true, mode: config.modelMode, vault: !!config.vault, search: config.searchProvider !== "none", slot: slotOf(Date.now()) })],

  ["GET", /^\/api\/auth\/nonce$/, (req) => (rateLimit("nonce:" + ipKey(req), 20), { nonce: newNonce() })],
  // The exact EIP-4361 text to sign, built here so the web bundle needs no crypto library.
  ["GET", /^\/api\/auth\/message$/, (req, res, m, url) => {
    rateLimit("nonce:" + ipKey(req), 20);
    const a = url.searchParams.get("address") || "";
    if (!isAddress(a)) throw new HttpError(400, "bad_address");
    const now = new Date();
    const message = createSiweMessage({
      address: getAddress(a), chainId: config.chainId, domain: new URL(config.appOrigin).host, uri: config.appOrigin, version: "1",
      nonce: newNonce(), issuedAt: now, expirationTime: new Date(now.getTime() + 10 * 60 * 1000),
      statement: "Sign in to Duvenmar. This only proves you own this wallet. No funds move, and we never ask for your seed phrase.",
    });
    return { message };
  }],
  ["POST", /^\/api\/auth\/verify$/, async (req, res) => {
    rateLimit("verify:" + ipKey(req), 10);
    const { message, signature } = await readJson(req);
    const { address, cookie } = await signIn(message, signature);
    return [{ address }, { "set-cookie": cookie }];
  }],
  ["POST", /^\/api\/auth\/logout$/, (req) => [{ ok: true }, { "set-cookie": signOut(req) }]],

  ["GET", /^\/api\/me$/, async (req) => {
    const address = sessionOf(req);
    const base = { address, freeLeft: address ? 0 : freeLeft(ipKey(req)), vault: !!config.vault, dev: !config.vault && config.devBalanceMicro > 0 };
    if (!address) return base;
    return { ...base, balance: await balanceOf(address) };
  }],

  ["POST", /^\/api\/tasks$/, async (req) => {
    const ip = ipKey(req);
    rateLimit("task:" + ip, 6);
    const b = await readJson(req);
    const text = String(b.text || "").replace(/\u0000/g, "").trim().slice(0, 4000);
    if (text.length < 3) throw new HttpError(400, "empty_task");
    const account = sessionOf(req);
    let tier = Math.max(0, Math.min(2, Number(b.tier) | 0));
    const tools = { chain: !!b.tools?.chain, web: !!b.tools?.web, file: !!b.tools?.file };
    let capMicro = Math.min(MAX_CAP, Math.max(1000, usdToMicro(b.cap ?? 0.25)));
    const fileIds = Array.isArray(b.files) ? b.files.map(String).slice(0, 5) : [];
    let free = false;
    if (!account) {
      // Free try: one Fast task per IP (/64) per day, no search, small cap, global daily ceiling.
      if (!freeLeft(ip)) throw new HttpError(402, "free_used");
      if (freeSpentToday() >= config.freeDailyMicro) throw new HttpError(503, "free_pool_empty");
      db.prepare("INSERT INTO free_use (day, ip_key) VALUES (?, ?)").run(day(), ip);
      tier = 0;
      capMicro = config.freeTaskCapMicro;
      tools.file = false;
      free = true;
    } else {
      const own = db.prepare(`SELECT id FROM files WHERE account = ? AND expires > ? AND id IN (${fileIds.map(() => "?").join(",") || "''"})`).all(account, Date.now(), ...fileIds);
      if (own.length !== fileIds.length) throw new HttpError(400, "bad_file");
      if (fileIds.length) tools.file = true;
    }
    const id = createTask({ account, ipKey: account ? "" : ip, text, tier, tools, capMicro, free, fileIds });
    return { id };
  }],
  ["GET", /^\/api\/tasks$/, (req) => {
    const a = requireSession(req);
    return { tasks: db.prepare("SELECT * FROM tasks WHERE account = ? ORDER BY created DESC LIMIT 50").all(a).map((t) => taskView(t, false)) };
  }],
  ["GET", /^\/api\/tasks\/([\w-]+)$/, (req, res, [id]) => taskView(ownTask(req, id))],
  ["POST", /^\/api\/tasks\/([\w-]+)\/stop$/, (req, res, [id]) => (ownTask(req, id), stopTask(id), { ok: true })],
  ["POST", /^\/api\/tasks\/([\w-]+)\/continue$/, async (req, res, [id]) => {
    const t = ownTask(req, id);
    if (!t.account) throw new HttpError(402, "sign_in");
    if (!["paused_cap", "paused_balance", "paused_hour"].includes(t.status)) throw new HttpError(409, "not_paused");
    const b = await readJson(req);
    const cap = Math.min(MAX_CAP, usdToMicro(b.cap ?? t.cap_micro / 1e6));
    if (cap < t.cap_micro) throw new HttpError(400, "cap_lower");
    continueTask(id, cap);
    return { ok: true };
  }],
  ["POST", /^\/api\/tasks\/([\w-]+)\/share$/, (req, res, [id]) => {
    rateLimit("share:" + ipKey(req), 20);
    return { share: shareTask(ownTask(req, id)) };
  }],
  ["POST", /^\/api\/tasks\/([\w-]+)\/unshare$/, (req, res, [id]) => (unshareTask(ownTask(req, id).id), { share: null })],

  ["GET", /^\/api\/records$/, (req, res, m, url) => {
    const a = requireSession(req);
    const limit = Math.min(500, Number(url.searchParams.get("limit")) || 100);
    const rows = db.prepare("SELECT r.json, s.status FROM records r LEFT JOIN slots s ON s.slot = r.slot WHERE r.account = ? ORDER BY r.seq DESC LIMIT ?").all(a, limit);
    return { records: rows.map((r) => ({ ...JSON.parse(r.json), slotStatus: r.status || "open" })) };
  }],
  ["GET", /^\/api\/records\/([\w-]+)\/proof$/, (req, res, [id]) => {
    const a = requireSession(req);
    const p = proofFor(id);
    if (!p || p.account !== a) throw new HttpError(404, "not_found");
    return p;
  }],

  ["POST", /^\/api\/files$/, async (req, res, m, url) => {
    const a = requireSession(req);
    rateLimit("file:" + a, 10);
    rateLimit("fileip:" + ipKey(req), 10);
    const name = String(url.searchParams.get("name") || "file").slice(0, 120);
    const mime = String(req.headers["content-type"] || "");
    if (!/^(text\/(plain|markdown|csv)|application\/json)/.test(mime)) throw new HttpError(415, "file_type");
    const buf = await readBody(req, config.maxFileBytes);
    const used = db.prepare("SELECT COALESCE(SUM(bytes),0) total, COALESCE(SUM(CASE WHEN account = ? THEN bytes END),0) mine FROM files WHERE expires > ?").get(a, Date.now());
    if (used.mine + buf.length > config.maxAccountFileBytes) throw new HttpError(413, "file_quota");
    if (used.total + buf.length > config.maxAllFileBytes) throw new HttpError(503, "storage_full");
    const text = buf.toString("utf8").replace(/\u0000/g, "");
    const id = randomUUID();
    db.prepare("INSERT INTO files (id, account, name, mime, bytes, text, created, expires) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(
      id, a, name, mime, buf.length, text, Date.now(), Date.now() + config.fileTtlDays * 864e5,
    );
    return { id, name, bytes: buf.length };
  }],

  // Public, no auth
  ["GET", /^\/api\/reports\/([0-9a-f]{32})$/, (req, res, [id]) => {
    rateLimit("report:" + ipKey(req), 120);
    const r = reportPublic(id);
    if (!r) throw new HttpError(404, "not_found");
    return r;
  }],
  ["GET", /^\/api\/roots\/(\d+)$/, (req, res, [slot]) => slotPublic(Number(slot)) || { slot: Number(slot), status: "empty" }],
  ["GET", /^\/api\/analytics$/, () => {
    const r = db.prepare("SELECT COUNT(*) steps, COALESCE(SUM(paid_micro),0) paid, COUNT(DISTINCT NULLIF(account,'')) wallets FROM records").get();
    const tasks = db.prepare("SELECT COUNT(*) n FROM tasks WHERE status = 'done'").get().n;
    const roots = db.prepare("SELECT COUNT(*) n FROM slots").get().n;
    const last = db.prepare("SELECT slot, root, status FROM slots ORDER BY slot DESC LIMIT 6").all();
    return {
      tasks, steps: r.steps, paidMicro: r.paid, wallets: r.wallets, roots, last,
      method: "Counts come from this gateway's records. After launch, every paid figure is cross-checked with SlotTotal and Charged events in the Vault.",
    };
  }],
];

const streams = new Map(); // ip key -> open live streams
async function sse(req, res, id) {
  const t = ownTask(req, id);
  const ip = ipKey(req);
  if ((streams.get(ip) || 0) >= 20) throw new HttpError(429, "too_many_streams");
  streams.set(ip, (streams.get(ip) || 0) + 1);
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store, no-transform", connection: "keep-alive", "x-accel-buffering": "no" });
  const after = Number(req.headers["last-event-id"]) || 0;
  const write = (e) => res.write(`id: ${e.seq}\nevent: ${e.type}\ndata: ${JSON.stringify(e.data)}\n\n`);
  const past = db.prepare("SELECT seq, type, data FROM events WHERE task_id = ? AND seq > ? ORDER BY seq").all(t.id, after).map((e) => ({ ...e, data: JSON.parse(e.data) }));
  past.forEach((e, i) => {
    // A pause the owner already lifted is history: replaying it would make the page stop listening while the task runs on.
    const lifted = e.type === "status" && e.data.status.startsWith("paused") && (i < past.length - 1 || t.status !== e.data.status);
    if (!lifted) write(e);
  });
  const on = (e) => write(e);
  bus.on(t.id, on);
  const ping = setInterval(() => res.write(": ping\n\n"), 15000);
  req.on("close", () => {
    bus.off(t.id, on);
    clearInterval(ping);
    if (streams.get(ip) > 1) streams.set(ip, streams.get(ip) - 1);
    else streams.delete(ip);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://gateway");
  try {
    if (req.method !== "GET") checkOrigin(req);
    const m = url.pathname.match(/^\/api\/tasks\/([\w-]+)\/events$/);
    if (m && req.method === "GET") return await sse(req, res, m[1]);
    for (const [method, re, fn] of routes) {
      const mm = url.pathname.match(re);
      if (!mm || method !== req.method) continue;
      const out = await fn(req, res, mm.slice(1), url);
      const [body, headers] = Array.isArray(out) ? out : [out, {}];
      return send(res, 200, body, headers);
    }
    throw new HttpError(404, "not_found");
  } catch (e) {
    if (e instanceof HttpError) return send(res, e.status, { error: e.code });
    console.error("[gateway]", req.method, url.pathname, e.message);
    return send(res, 500, { error: "server_error" });
  }
});

recover();
setInterval(() => {
  closeSlots();
  db.prepare("DELETE FROM files WHERE expires < ?").run(Date.now());
  // IP addresses serve the one-per-day free try only.
  const week = Date.now() - 7 * 864e5;
  db.prepare("UPDATE tasks SET ip_key = '' WHERE ip_key != '' AND (account IS NOT NULL OR updated < ?)").run(week);
  db.prepare("DELETE FROM free_use WHERE day < ?").run(new Date(week).toISOString().slice(0, 10));
  db.prepare("DELETE FROM sessions WHERE expires < ?").run(Date.now());
}, 60_000).unref();
closeSlots();

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  server.listen(config.port, "127.0.0.1", () => console.log(`[gateway] :${config.port} mode=${config.modelMode} vault=${config.vault || "none"}${PROD ? "" : " (dev)"}`));
}
export { server };
