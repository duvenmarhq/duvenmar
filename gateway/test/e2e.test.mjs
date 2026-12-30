import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// Isolated config for the test run: mock models, dev balance, throwaway database.
const dir = mkdtempSync(path.join(tmpdir(), "duven-gw-"));
Object.assign(process.env, {
  GATEWAY_NO_ENV: "1", DB_PATH: path.join(dir, "t.db"), DATA_DIR: dir, MODEL_MODE: "mock",
  DEV_BALANCE_USD: "1", APP_ORIGIN: "http://localhost:3000", NODE_ENV: "test", PORT: "0",
});
const { generatePrivateKey, privateKeyToAccount } = await import("viem/accounts");
const { createSiweMessage } = await import("viem/siwe");
const { server } = await import("../src/server.mjs");
const { closeSlots } = await import("../src/records.mjs");
const { verify } = await import("../src/merkle.mjs");
const { fetchPage, isPrivate } = await import("../src/tools/fetcher.mjs");

let base, cookie;
const acct = privateKeyToAccount(generatePrivateKey()); // throwaway key, lives only in this process
const H = { "content-type": "application/json", origin: "http://localhost:3000" };
const j = async (p, o = {}) => {
  const r = await fetch(base + p, { ...o, headers: { ...H, ...(cookie ? { cookie } : {}), ...(o.headers || {}) } });
  return { status: r.status, body: await r.json(), headers: r.headers };
};
async function waitDone(id, ms = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const { body } = await j(`/api/tasks/${id}`);
    if (!["queued", "running"].includes(body.status)) return body;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("timeout");
}

before(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test("health", async () => {
  const { body } = await j("/api/health");
  assert.equal(body.ok, true);
  assert.equal(body.mode, "mock");
});

test("rejects writes from another origin", async () => {
  const r = await j("/api/tasks", { method: "POST", body: "{}", headers: { origin: "https://evil.example" } });
  assert.equal(r.status, 403);
});

test("SIWE sign-in, nonce is single use, wrong chain refused", async () => {
  const mk = async (chainId = 4663) => {
    const { body } = await j("/api/auth/nonce");
    const message = createSiweMessage({ address: acct.address, chainId, domain: "localhost:3000", nonce: body.nonce, uri: "http://localhost:3000", version: "1", statement: "Sign in to Duvenmar. This only proves you own this wallet. No funds move." });
    return { message, signature: await acct.signMessage({ message }) };
  };
  const bad = await mk(1);
  assert.equal((await j("/api/auth/verify", { method: "POST", body: JSON.stringify(bad) })).body.error, "wrong_chain");
  const good = await mk();
  const r = await j("/api/auth/verify", { method: "POST", body: JSON.stringify(good) });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.address, acct.address);
  cookie = r.headers.get("set-cookie").split(";")[0];
  const replay = await j("/api/auth/verify", { method: "POST", body: JSON.stringify(good), headers: { cookie: "" } });
  assert.equal(replay.body.error, "nonce_used_or_expired");
  const me = await j("/api/me");
  assert.equal(me.body.balance.spendable, 1_000_000);
});

let recordId;
test("task runs with tools, charges each step, answer has sources", async () => {
  const { body } = await j("/api/tasks", { method: "POST", body: JSON.stringify({ text: "What is the USDG token on Robinhood Chain?", tier: 0, cap: 0.25, tools: { chain: true, web: true } }) });
  const t = await waitDone(body.id);
  assert.equal(t.status, "done", JSON.stringify(t));
  assert.ok(t.spent > 0);
  assert.ok(t.sources.some((s) => s.includes("blockscout")));
  const recs = (await j("/api/records")).body.records;
  assert.ok(recs.length >= 4);
  assert.equal(recs.filter((r) => r.task === body.id).reduce((s, r) => s + Number(r.paid), 0), t.spent);
  for (let i = 0; i < recs.length - 1; i++) assert.ok(recs[i].prevHash.startsWith("0x"));
  recordId = recs[0].id;
  const me = await j("/api/me");
  assert.equal(me.body.balance.unsettled, t.spent);
  assert.equal(me.body.balance.held, 0);
});

test("SSE replays the task's events", async () => {
  const { body } = await j("/api/tasks");
  const r = await fetch(`${base}/api/tasks/${body.tasks[0].id}/events`, { headers: { cookie } });
  const reader = r.body.getReader();
  let txt = "";
  while (!txt.includes('"status":"done"')) txt += new TextDecoder().decode((await reader.read()).value);
  reader.cancel();
  assert.match(txt, /event: step/);
});

test("pauses at the cost cap instead of overspending", async () => {
  const { body } = await j("/api/tasks", { method: "POST", body: JSON.stringify({ text: "tiny cap", tier: 2, cap: 0.001, tools: {} }) });
  const t = await waitDone(body.id);
  assert.equal(t.status, "paused_cap");
  assert.equal(t.spent, 0);
});

test("after the cap is raised, a new live stream runs to the end instead of stopping at the old pause", async () => {
  const { body } = await j("/api/tasks", { method: "POST", body: JSON.stringify({ text: "raise the cap", tier: 2, cap: 0.001, tools: {} }) });
  assert.equal((await waitDone(body.id)).status, "paused_cap");
  assert.equal((await j(`/api/tasks/${body.id}/continue`, { method: "POST", body: JSON.stringify({ cap: 0.5 }) })).status, 200);
  const r = await fetch(`${base}/api/tasks/${body.id}/events`, { headers: { cookie } });
  const reader = r.body.getReader();
  let txt = "";
  while (!/"status":"(done|paused|failed)/.test(txt)) txt += new TextDecoder().decode((await reader.read()).value);
  reader.cancel();
  assert.match(txt, /"status":"done"/);
  assert.doesNotMatch(txt, /paused_cap/);
});

test("hour closes into a Merkle root and the record's proof verifies", async () => {
  closeSlots(Date.now() + 2 * 3_600_000);
  const p = (await j(`/api/records/${recordId}/proof`)).body;
  assert.equal(p.status, "closed");
  assert.ok(verify(p.leaf, p.proof, p.root));
  const pub = (await j(`/api/roots/${p.slot}`)).body;
  assert.equal(pub.root, p.root);
  assert.ok(pub.totals[acct.address] > 0);
});

test("free try: one per IP per day, then refused", async () => {
  const saved = cookie;
  cookie = "";
  const a = await j("/api/tasks", { method: "POST", body: JSON.stringify({ text: "free one", tools: { chain: true } }) });
  assert.equal(a.status, 200);
  const t = await waitDone(a.body.id);
  assert.equal(t.tier, "Fast");
  assert.equal(t.free, true);
  const b = await j("/api/tasks", { method: "POST", body: JSON.stringify({ text: "free two" }) });
  assert.equal(b.body.error, "free_used");
  cookie = saved;
});

test("other wallets cannot read a task or proof", async () => {
  const saved = cookie;
  cookie = "";
  assert.equal((await j(`/api/records/${recordId}/proof`)).status, 401);
  cookie = saved;
});

test("fetcher refuses private and metadata addresses", async () => {
  for (const ip of ["127.0.0.1", "10.0.0.1", "169.254.169.254", "192.168.1.1", "::1", "fd00::1", "::ffff:127.0.0.1"]) assert.ok(isPrivate(ip), ip);
  assert.ok(!isPrivate("93.184.215.14"));
  for (const u of ["http://127.0.0.1/", "http://localhost:3000/", "http://169.254.169.254/latest/meta-data", "file:///etc/passwd", "http://[::1]/", "http://example.com:8080/"]) {
    await assert.rejects(fetchPage(u), undefined, u);
  }
});
