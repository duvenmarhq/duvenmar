// Regression tests for the gateway security review of 2026-12-30.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const dir = mkdtempSync(path.join(tmpdir(), "duven-hard-"));
Object.assign(process.env, { GATEWAY_NO_ENV: "1", DB_PATH: path.join(dir, "h.db"), DATA_DIR: dir, MODEL_MODE: "mock", NODE_ENV: "test", DEV_BALANCE_USD: "0.01" });
const { htmlToText, isPrivate, fetchPage } = await import("../src/tools/fetcher.mjs");
const { hold, heldMicro } = await import("../src/ledger.mjs");
const { estimateTokens } = await import("../src/agent.mjs");

test("page reader: hostile HTML is parsed in linear time", () => {
  for (const unit of ["<script ", "<script>", "<title ", "<title>", "<!--", "<", "<a ", "</", "\n ", "&"]) {
    const s = unit.repeat(Math.floor((2 * 1024 * 1024) / unit.length));
    const t = performance.now();
    htmlToText(s);
    const ms = performance.now() - t;
    assert.ok(ms < 1500, `${JSON.stringify(unit)} took ${Math.round(ms)} ms`);
  }
});

test("page reader: keeps text, title and breaks, drops scripts and comments", () => {
  const r = htmlToText('<html><head><TITLE>A &amp; B</TITLE><style>x{}</style><script>evil("<p>")</script></head><body><!-- no --><h1>Hi</h1><p>1 < 2 &lt;b&gt;</p><svg><text>no</text></svg><div>end</div></body>');
  assert.equal(r.title, "A & B");
  assert.match(r.text, /Hi/);
  assert.match(r.text, /1 < 2 <b>/);
  assert.match(r.text, /end/);
  assert.doesNotMatch(r.text, /evil|no|x\{/);
});

test("address check: every spelling of a private address is refused, public ones pass", async () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "192.168.1.1", "100.64.0.1", "0.0.0.0", "255.255.255.255", "::1", "::", "::ffff:7f00:1", "::ffff:127.0.0.1", "::7f00:1", "64:ff9b::7f00:1", "2002:7f00:1::", "fe80::1", "fd00::1", "ff02::1", "2001:db8::1", "nope"])
    assert.equal(isPrivate(ip), true, ip);
  for (const ip of ["1.1.1.1", "8.8.8.8", "172.32.0.1", "2606:4700:4700::1111", "2a00:1450:4001::1"]) assert.equal(isPrivate(ip), false, ip);
  await assert.rejects(fetchPage("http://[::ffff:127.0.0.1]/"), /address_not_allowed/);
});

test("holds: parallel steps of one wallet cannot reserve the same money", async () => {
  const a = "0x00000000000000000000000000000000000000aa";
  const r = await Promise.all(Array.from({ length: 10 }, (_, i) => hold(a, "t" + i, 4000)));
  assert.equal(r.filter((x) => x.id).length, 2); // 0.01 USDG covers two holds of 0.004
  assert.ok(r.filter((x) => !x.id).every((x) => x.blocked === "balance"));
  assert.equal(heldMicro(a), 8000);
});

test("token estimate counts Chinese, Japanese and Korean text high enough", () => {
  assert.ok(estimateTokens("用一段中文来估算".repeat(10)) >= 80);
  assert.ok(estimateTokens("plain english words".repeat(10)) >= 60);
});
