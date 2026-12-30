import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const dir = mkdtempSync(path.join(tmpdir(), "duven-reports-"));
Object.assign(process.env, {
  GATEWAY_NO_ENV: "1", DB_PATH: path.join(dir, "t.db"), DATA_DIR: dir, MODEL_MODE: "mock",
  DEV_BALANCE_USD: "1", APP_ORIGIN: "http://localhost:3000", NODE_ENV: "test", PORT: "0", SEARCH_PROVIDER: "none",
});
const { db } = await import("../src/db.mjs");
const { addRecord, closeSlots, slotOf } = await import("../src/records.mjs");
const { removeReport } = await import("../src/reports.mjs");
const { proofOf, rootOf } = await import("../src/merkle.mjs");
const { server } = await import("../src/server.mjs");
const { generatePrivateKey, privateKeyToAccount } = await import("viem/accounts");
const { createSiweMessage } = await import("viem/siwe");

let base;
before(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const call = async (p, { cookie, post } = {}) => {
  const r = await fetch(base + p, {
    method: post ? "POST" : "GET",
    headers: { "content-type": "application/json", origin: "http://localhost:3000", ...(cookie ? { cookie } : {}) },
    body: post ? "{}" : undefined,
  });
  return { status: r.status, body: await r.json(), headers: r.headers };
};
async function signIn() {
  const acct = privateKeyToAccount(generatePrivateKey());
  const { body } = await call("/api/auth/nonce");
  const message = createSiweMessage({ address: acct.address, chainId: 4663, domain: "localhost:3000", nonce: body.nonce, uri: "http://localhost:3000", version: "1" });
  const signature = await acct.signMessage({ message });
  const r = await fetch(base + "/api/auth/verify", { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost:3000" }, body: JSON.stringify({ message, signature }) });
  return { address: (await r.json()).address, cookie: r.headers.get("set-cookie").split(";")[0] };
}
function seed(id, account, status = "done") {
  const now = Date.now();
  db.prepare("INSERT INTO tasks (id, account, ip_key, text, tier, tools, cap_micro, status, spent_micro, answer, sources, created, updated, free, state) VALUES (?, ?, '127.0.0.1', 'What is USDG?', 0, '{}', 1000, ?, 300, 'A stablecoin.', ?, ?, ?, 0, ?)").run(
    id, account, status, JSON.stringify(["https://docs.example/usdg", "file:salary-2026.csv"]), now, now, JSON.stringify({ fileIds: ["f1"], messages: [{ role: "tool", content: "private tool text" }] }),
  );
  return [
    addRecord({ taskId: id, account, kind: "Fast", name: "mock/model", tokensIn: 10, tokensOut: 5, providerUsd: 0.0002, paid: 216 }),
    addRecord({ taskId: id, account, kind: "Tool", name: "read_file" }),
  ];
}

test("only the owner shares, only when done; the link is stable and revocable", async () => {
  const me = await signIn();
  const other = await signIn();
  seed("task-a", me.address);
  seed("task-paused", me.address, "paused_cap");
  assert.equal((await call("/api/tasks/task-a/share", { post: true })).status, 404);
  assert.equal((await call("/api/tasks/task-a/share", { post: true, cookie: other.cookie })).status, 404);
  assert.equal((await call("/api/tasks/task-paused/share", { post: true, cookie: me.cookie })).status, 409);
  assert.equal((await call("/api/tasks/task-a", { cookie: me.cookie })).body.share, null);

  const { share } = (await call("/api/tasks/task-a/share", { post: true, cookie: me.cookie })).body;
  assert.match(share, /^[0-9a-f]{32}$/);
  assert.equal((await call("/api/tasks/task-a/share", { post: true, cookie: me.cookie })).body.share, share);
  assert.equal((await call("/api/tasks/task-a", { cookie: me.cookie })).body.share, share);
  assert.equal((await call(`/api/reports/${share}`)).status, 200);

  assert.equal((await call("/api/tasks/task-a/unshare", { post: true, cookie: other.cookie })).status, 404);
  assert.equal((await call(`/api/reports/${share}`)).status, 200);
  await call("/api/tasks/task-a/unshare", { post: true, cookie: me.cookie });
  assert.equal((await call(`/api/reports/${share}`)).status, 404);
  const again = (await call("/api/tasks/task-a/share", { post: true, cookie: me.cookie })).body.share;
  assert.notEqual(again, share);
});

test("a report never carries the wallet, ids, exact times, files or tool text", async () => {
  const me = await signIn();
  const recs = seed("task-b", me.address);
  const { share } = (await call("/api/tasks/task-b/share", { post: true, cookie: me.cookie })).body;
  const { body } = await call(`/api/reports/${share}`);
  const raw = JSON.stringify(body).toLowerCase();
  for (const s of [me.address, "task-b", ...recs.flatMap((r) => [r.id, String(r.ts)]), "salary", "private tool text", "127.0.0.1", "account"]) {
    assert.ok(!raw.includes(String(s).toLowerCase()), "leaks " + s);
  }
  assert.deepEqual(body.sources, ["https://docs.example/usdg"]);
  assert.equal(body.answer, "A stablecoin.");
  assert.deepEqual(body.steps.map((s) => [s.n, s.kind, s.tokens, s.paid]), [[1, "Fast", 15, 216], [2, "Tool", 0, 0]]);
  assert.equal(body.hours[0].status, "open");
  assert.equal(body.steps[0].proof, null);
});

test("once the hour closes, every step carries a path to the public root", async () => {
  const me = await signIn();
  seed("task-c", me.address);
  const { share } = (await call("/api/tasks/task-c/share", { post: true, cookie: me.cookie })).body;
  closeSlots(Date.now() + 3_600_000);
  const { body } = await call(`/api/reports/${share}`);
  const slot = body.hours[0].slot;
  assert.ok(slot <= slotOf(Date.now()));
  const pub = (await call(`/api/roots/${slot}`)).body;
  assert.equal(body.hours[0].root, pub.root);
  assert.equal(rootOf(pub.leaves), pub.root);
  for (const s of body.steps) assert.deepEqual(s.proof, proofOf(pub.leaves, pub.leaves.indexOf(s.leaf)));
});

test("a removed report stays down and cannot be shared again", async () => {
  const me = await signIn();
  seed("task-d", me.address);
  const { share } = (await call("/api/tasks/task-d/share", { post: true, cookie: me.cookie })).body;
  assert.equal(removeReport(share), 1);
  assert.equal((await call(`/api/reports/${share}`)).status, 404);
  await call("/api/tasks/task-d/unshare", { post: true, cookie: me.cookie });
  assert.equal((await call("/api/tasks/task-d/share", { post: true, cookie: me.cookie })).status, 403);
  assert.equal((await call("/api/reports/not-an-id")).status, 404);
});

test("a report says which page failed and which cited links were search results, without other tool input", async () => {
  const me = await signIn();
  seed("task-src", me.address);
  const found = "https://news.example/a";
  const answer = `Yes.\n\nSources:\nhttps://docs.example/usdg\n${found} (snippet)\nhttps://made-up.example/x`;
  const state = { fileIds: [], messages: [{ role: "tool", content: `<tool_output untrusted="true" kind="search-ended">\n${JSON.stringify({ urls: [found, "https://unused.example/b"] })}\n</tool_output>` }] };
  db.prepare("UPDATE tasks SET answer = ?, state = ? WHERE id = 'task-src'").run(answer, JSON.stringify(state));
  addRecord({ taskId: "task-src", account: me.address, kind: "Tool", name: "web_read" });
  const ev = db.prepare("INSERT INTO events (task_id, seq, type, data, ts) VALUES ('task-src', ?, 'step', ?, 0)");
  ev.run(1, JSON.stringify({ n: 2, name: "read_file", state: "running", args: { id: "secret-file" } }));
  ev.run(2, JSON.stringify({ n: 3, name: "web_read", state: "running", args: { url: "https://blocked.example/path?token=secret" } }));
  ev.run(3, JSON.stringify({ n: 3, name: "web_read", state: "done", error: "http_403" }));
  const { share } = (await call("/api/tasks/task-src/share", { post: true, cookie: me.cookie })).body;
  const { body } = await call(`/api/reports/${share}`);
  assert.deepEqual(body.found, [found]);
  assert.deepEqual(body.steps.map((s) => [s.host, s.failed]), [[null, false], [null, false], ["blocked.example", true]]);
  assert.doesNotMatch(JSON.stringify(body), /secret|unused\.example/);
});
