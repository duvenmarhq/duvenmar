import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// Search on, with a dummy key; every provider request is answered by a stub below, nothing leaves the machine.
const dir = mkdtempSync(path.join(tmpdir(), "duven-search-"));
Object.assign(process.env, {
  GATEWAY_NO_ENV: "1", DB_PATH: path.join(dir, "t.db"), DATA_DIR: dir, MODEL_MODE: "mock",
  DEV_BALANCE_USD: "1", APP_ORIGIN: "http://localhost:3000", NODE_ENV: "test", PORT: "0",
  SEARCH_PROVIDER: "brave", SEARCH_API_KEY: "dummy-test-key",
});
const { config } = await import("../src/config.mjs");
const { webSearch, searchUsd } = await import("../src/tools/search.mjs");
const { forgetSearchResults, sweepSearch } = await import("../src/agent.mjs");
const { db } = await import("../src/db.mjs");

const BODIES = {
  "api.search.brave.com": { web: { results: [{ title: "USDG on Robinhood Chain", url: "https://docs.example/usdg", description: "A  stablecoin\nissued by Paxos.", page_age: "2026-12-01" }, { title: "bad", url: "javascript:alert(1)" }] } },
  "api.exa.ai": { results: [{ title: "Exa hit", url: "https://exa.example/a", highlights: ["one", "two"] }], costDollars: { total: 0.006 } },
  "api.tavily.com": { results: [{ title: "Tavily hit", url: "https://tavily.example/a", content: "text" }] },
};
const seen = [];
function stub(url, init = {}) {
  const u = new URL(url);
  seen.push({ host: u.hostname, init });
  return Promise.resolve(new Response(JSON.stringify(BODIES[u.hostname] || {}), { status: 200 }));
}

test("brave: parses results, drops non-http urls, sends the key in a header only", async () => {
  config.searchProvider = "brave";
  const { results, usd } = await webSearch("usdg robinhood chain", { fetchImpl: stub });
  assert.equal(results.length, 1);
  assert.deepEqual(results[0], { title: "USDG on Robinhood Chain", url: "https://docs.example/usdg", snippet: "A stablecoin issued by Paxos.", date: "2026-12-01" });
  assert.equal(usd, 0.005);
  const last = seen.at(-1);
  assert.equal(last.init.headers["x-subscription-token"], "dummy-test-key");
  assert.equal(last.init.redirect, "error");
});

test("exa: uses the provider's own cost when it reports one", async () => {
  config.searchProvider = "exa";
  const { results, usd } = await webSearch("pons launchpad", { fetchImpl: stub });
  assert.equal(results[0].snippet, "one … two");
  assert.equal(usd, 0.006);
  assert.equal(JSON.parse(seen.at(-1).init.body).numResults, 8);
});

test("tavily: list price, bearer auth", async () => {
  config.searchProvider = "tavily";
  const { results, usd } = await webSearch("vault withdraw delay", { fetchImpl: stub });
  assert.equal(results[0].url, "https://tavily.example/a");
  assert.equal(usd, searchUsd());
  assert.equal(seen.at(-1).init.headers.authorization, "Bearer dummy-test-key");
});

test("errors: empty query, http failure, rate limit", async () => {
  config.searchProvider = "brave";
  await assert.rejects(webSearch(" ", { fetchImpl: stub }), /empty_query/);
  await assert.rejects(webSearch("x y", { fetchImpl: async () => new Response("no", { status: 500 }) }), /search_failed_500/);
  await assert.rejects(webSearch("x y", { fetchImpl: async () => new Response("no", { status: 429 }) }), /search_rate_limited/);
});

test("ended tasks keep only search result URLs", () => {
  const msgs = [
    { role: "tool", content: '<tool_output untrusted="true" kind="search">\n{"query":"q","results":[{"title":"T","url":"https://a.example/","snippet":"S"}]}\n</tool_output>' },
    { role: "tool", content: '<tool_output untrusted="true">\n{"title":"page"}\n</tool_output>' },
  ];
  forgetSearchResults(msgs);
  assert.equal(msgs[0].content, '<tool_output untrusted="true" kind="search-ended">\n{"urls":["https://a.example/"]}\n</tool_output>');
  assert.match(msgs[1].content, /page/);
});

test("sweep: ended and stale paused tasks lose snippets, fresh paused tasks keep them", () => {
  const content = '<tool_output untrusted="true" kind="search">\n{"results":[{"url":"https://a.example/","snippet":"secret snippet"}]}\n</tool_output>';
  const state = JSON.stringify({ fileIds: [], messages: [{ role: "tool", content }] });
  const ins = db.prepare("INSERT INTO tasks (id, account, ip_key, text, tier, tools, cap_micro, status, created, updated, free, state) VALUES (?, '', '', 't', 'fast', '{}', 1, ?, ?, ?, 0, ?)");
  const now = Date.now();
  ins.run("done1", "done", now, now, state);
  ins.run("pausedOld", "paused_cap", now, now - 2 * 86400_000, state);
  ins.run("pausedNew", "paused_cap", now, now, state);
  assert.equal(sweepSearch(now), 2);
  const get = (id) => db.prepare("SELECT state FROM tasks WHERE id = ?").get(id).state;
  assert.doesNotMatch(get("done1"), /secret snippet/);
  assert.doesNotMatch(get("pausedOld"), /secret snippet/);
  assert.match(get("pausedNew"), /secret snippet/);
});

// Full run through the HTTP API: the mock model searches first; the search is its own priced Tool step.
let server, base, cookie;
before(async () => {
  config.searchProvider = "brave";
  const real = globalThis.fetch;
  globalThis.fetch = (url, init) => (String(url).includes("api.search.brave.com") ? stub(url, init) : real(url, init));
  ({ server } = await import("../src/server.mjs"));
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server?.close());

test("a paid task searches as its own step and ends with URLs only", async () => {
  const { generatePrivateKey, privateKeyToAccount } = await import("viem/accounts");
  const { createSiweMessage } = await import("viem/siwe");
  const H = { "content-type": "application/json", origin: "http://localhost:3000" };
  const j = async (p, o = {}) => {
    const r = await fetch(base + p, { ...o, headers: { ...H, ...(cookie ? { cookie } : {}), ...(o.headers || {}) } });
    return { status: r.status, body: await r.json(), headers: r.headers };
  };
  const acct = privateKeyToAccount(generatePrivateKey());
  const { body: nb } = await j("/api/auth/nonce");
  const message = createSiweMessage({ address: acct.address, chainId: 4663, domain: "localhost:3000", nonce: nb.nonce, uri: "http://localhost:3000", version: "1", statement: "Sign in to Duvenmar. This only proves you own this wallet. No funds move." });
  const signature = await acct.signMessage({ message });
  const v = await j("/api/auth/verify", { method: "POST", body: JSON.stringify({ message, signature }) });
  assert.equal(v.status, 200, JSON.stringify(v.body));
  cookie = v.headers.get("set-cookie").split(";")[0];

  const t = await j("/api/tasks", { method: "POST", body: JSON.stringify({ text: "What is USDG?", tier: 1, tools: { chain: false, web: true }, cap: 0.25 }) });
  assert.equal(t.status, 200, JSON.stringify(t.body));
  let task;
  for (let i = 0; i < 100; i++) {
    task = (await j(`/api/tasks/${t.body.id}`)).body;
    if (!["queued", "running"].includes(task.status)) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.equal(task.status, "done", JSON.stringify(task));
  const recs = db.prepare("SELECT json, paid_micro FROM records WHERE task_id = ?").all(t.body.id).map((r) => ({ ...JSON.parse(r.json), micro: r.paid_micro }));
  const rec = recs.find((r) => JSON.stringify(r).includes("web_search"));
  assert.ok(rec, "web_search record: " + JSON.stringify(recs));
  assert.ok(rec.micro >= 5000, "search is charged: " + rec.micro);
  const state = db.prepare("SELECT state FROM tasks WHERE id = ?").get(t.body.id).state;
  assert.match(state, /search-ended/);
  assert.doesNotMatch(state, /issued by Paxos/);
});
