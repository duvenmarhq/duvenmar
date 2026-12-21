// Keeper against the real DuvenVault bytecode on a local anvil chain (chain id 4663).
// Uses anvil's public dev accounts only. Skips when anvil or the Foundry build output is missing.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const OUT = path.resolve(import.meta.dirname, "../../contracts/out");
const hasAnvil = spawnSync("anvil", ["--version"]).status === 0 && existsSync(path.join(OUT, "DuvenVault.sol/DuvenVault.json"));
const dir = mkdtempSync(path.join(tmpdir(), "duven-keeper-"));
const PORT = 18545 + Math.floor(Math.random() * 1000);
Object.assign(process.env, {
  GATEWAY_NO_ENV: "1", DB_PATH: path.join(dir, "k.db"), DATA_DIR: dir, MODEL_MODE: "mock", NODE_ENV: "test",
  RPC_URL: `http://127.0.0.1:${PORT}`, KEEPER_SWEEP_MIN_USD: "0.000001",
});
// anvil's public dev accounts, derived from its well-known test mnemonic (never used anywhere real)
const MNEMONIC = "test test test test test test test test test test test junk";
let K;

let anvil, pub, vault, usdg, A, keeper, db, slotNow;
const art = (f, c) => JSON.parse(readFileSync(path.join(OUT, f, `${c}.json`), "utf8"));

before(async () => {
  if (!hasAnvil) return;
  anvil = spawn("anvil", ["--chain-id", "4663", "--port", String(PORT), "--silent"], { stdio: "ignore" });
  const viem = await import("viem");
  const { mnemonicToAccount, privateKeyToAccount } = await import("viem/accounts");
  const { toHex } = viem;
  K = [0, 1, 2, 3, 4].map((i) => toHex(mnemonicToAccount(MNEMONIC, { addressIndex: i }).getHdKey().privateKey));
  A = K.map((k) => privateKeyToAccount(k));
  const chain = viem.defineChain({ id: 4663, name: "local", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: { default: { http: [process.env.RPC_URL] } } });
  pub = viem.createPublicClient({ chain, transport: viem.http(process.env.RPC_URL) });
  for (let i = 0; i < 50; i++) {
    try {
      await pub.getBlockNumber();
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  const w = (i) => viem.createWalletClient({ account: A[i], chain, transport: viem.http(process.env.RPC_URL) });
  const deploy = async (a, args) => {
    const hash = await w(0).deployContract({ abi: a.abi, bytecode: a.bytecode.object, args });
    return (await pub.waitForTransactionReceipt({ hash })).contractAddress;
  };
  const mock = art("DuvenVault.t.sol", "MockUSDG");
  const v = art("DuvenVault.sol", "DuvenVault");
  usdg = await deploy(mock, []);
  // owner A0, keeper A1, treasury A2; caps 20 / 100 USDG
  vault = await deploy(v, [usdg, A[2].address, A[1].address, A[0].address, 20_000_000n, 100_000_000n]);
  const call = async (i, address, abi, functionName, args) => pub.waitForTransactionReceipt({ hash: await w(i).writeContract({ address, abi, functionName, args }) });
  // A3 deposits 5 USDG; A4 deposits nothing (to see a shortfall)
  await call(0, usdg, mock.abi, "mint", [A[3].address, 5_000_000n]);
  await call(3, usdg, mock.abi, "approve", [vault, 5_000_000n]);
  await call(3, vault, v.abi, "deposit", [5_000_000n]);

  process.env.VAULT_ADDRESS = vault;
  ({ db } = await import("../src/db.mjs"));
  const { addRecord } = await import("../src/records.mjs");
  const { makeKeeper } = await import("../src/keeper.mjs");
  // Records in the current hour: A3 pays 0.004 + 0.0015, A4 pays 0.002 (has no balance), one free-try record
  slotNow = Math.floor(Date.now() / 3_600_000);
  addRecord({ taskId: "t1", account: A[3].address, kind: "Fast", name: "m", tokensIn: 10, tokensOut: 5, providerUsd: 0.0037, paid: 4000 });
  addRecord({ taskId: "t1", account: A[3].address, kind: "Tool", name: "chain_read", paid: 1500 });
  addRecord({ taskId: "t2", account: A[4].address, kind: "Fast", name: "m", providerUsd: 0.0018, paid: 2000 });
  addRecord({ taskId: "t3", account: "", kind: "Fast", name: "m", providerUsd: 0.0001, paid: 108 });
  // An old closed hour the keeper missed: must expire, never be charged
  db.prepare("INSERT INTO slots (slot, root, prev_root, count, total_micro, totals, status, closed) VALUES (?, ?, ?, 1, 1000, ?, 'closed', ?)").run(
    slotNow - 10, "0x" + "ab".repeat(32), "0x" + "0".repeat(64), JSON.stringify({ [A[3].address]: 1000 }), Date.now(),
  );
  keeper = makeKeeper({ privateKey: K[1], vault, rpcClient: pub });
  // Move chain time into the next hour so slotNow is closed on chain too.
  await pub.request({ method: "evm_setNextBlockTimestamp", params: [(slotNow + 1) * 3600 + 30] });
  await pub.request({ method: "evm_mine", params: [] });
});
after(() => anvil?.kill());

const ABI = async () => (await import("../src/keeper.mjs")).VAULT_ABI;

test("refuses a key that is not the Vault's keeper", { skip: !hasAnvil }, async () => {
  const { makeKeeper } = await import("../src/keeper.mjs");
  await assert.rejects(makeKeeper({ privateKey: K[4], vault, rpcClient: pub }).check(), /not the Vault's keeper/);
  assert.equal(await keeper.check(), A[1].address);
});

test("settles the closed hour: root on chain, balances charged, shortfall recorded, old hour expired, fees swept", { skip: !hasAnvil }, async () => {
  const r = await keeper.tick((slotNow + 1) * 3_600_000 + 30_000);
  assert.deepEqual(r.expired, [slotNow - 10]);
  assert.deepEqual(r.settled, [slotNow]);
  const row = db.prepare("SELECT * FROM slots WHERE slot = ?").get(slotNow);
  assert.equal(row.status, "settled");
  const abi = await ABI();
  const onchain = await pub.readContract({ address: vault, abi, functionName: "slots", args: [BigInt(slotNow)] });
  assert.equal(onchain[0], row.root);
  assert.equal(onchain[2], 4n); // count includes the free-try record
  const bal = await pub.readContract({ address: vault, abi: [{ type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ type: "address" }], outputs: [{ type: "uint256" }] }], functionName: "balanceOf", args: [A[3].address] });
  assert.equal(bal, 5_000_000n - 5_500n);
  assert.deepEqual(JSON.parse(row.shortfall), { [A[4].address]: 2000 });
  assert.equal(r.swept.amount, 5500);
  const tre = await pub.readContract({ address: usdg, abi: [{ type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ type: "address" }], outputs: [{ type: "uint256" }] }], functionName: "balanceOf", args: [A[2].address] });
  assert.equal(tre, 5500n);
  assert.equal(db.prepare("SELECT status FROM slots WHERE slot = ?").get(slotNow - 10).status, "expired");
});

test("a second pass sends nothing (idempotent)", { skip: !hasAnvil }, async () => {
  const before = await pub.getTransactionCount({ address: A[1].address });
  const r = await keeper.tick((slotNow + 1) * 3_600_000 + 60_000);
  assert.deepEqual(r.settled, []);
  assert.equal(await pub.getTransactionCount({ address: A[1].address }), before);
});

test("a crash after the tx but before the DB update does not charge twice", { skip: !hasAnvil }, async () => {
  db.prepare("UPDATE slots SET status = 'settling' WHERE slot = ?").run(slotNow);
  const before = await pub.getTransactionCount({ address: A[1].address });
  const r = await keeper.tick((slotNow + 1) * 3_600_000 + 90_000);
  assert.deepEqual(r.settled, [slotNow]);
  assert.equal(await pub.getTransactionCount({ address: A[1].address }), before);
});
