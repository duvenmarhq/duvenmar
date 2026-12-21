/**
 * Duvenmar keeper: its own process, its own key, nothing else.
 * Every minute: close finished hours → settle(slot, root, prevRoot, count, accounts, amounts) in batches → sweep.
 * Idempotent: a batch already applied on chain (batchApplied) is never sent twice, so a crash mid-way is safe.
 * The key is read from KEEPER_PRIVATE_KEY (keeper.env, not the gateway's .env) and never printed.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createWalletClient, http, parseAbi, keccak256, encodeAbiParameters, parseEventLogs, formatUnits } from "viem";
import { privateKeyToAccount } from "viem/accounts";

const here = path.dirname(fileURLToPath(import.meta.url));
const keeperEnv = path.join(here, "..", "keeper.env");
if (existsSync(keeperEnv) && !process.env.GATEWAY_NO_ENV) process.loadEnvFile(keeperEnv);

const { config } = await import("./config.mjs");
const { db } = await import("./db.mjs");
const { client, robinhood } = await import("./chain.mjs");
const { closeSlots } = await import("./records.mjs");

export const VAULT_ABI = parseAbi([
  "function keeper() view returns (address)",
  "function currentSlot() view returns (uint64)",
  "function lastSlot() view returns (uint64)",
  "function lastRoot() view returns (bytes32)",
  "function slots(uint64) view returns (bytes32 root, bytes32 prevRoot, uint64 count, uint128 total)",
  "function batchApplied(bytes32) view returns (bool)",
  "function treasuryAccrued() view returns (uint256)",
  "function capPerAccount() view returns (uint256)",
  "function capPerHour() view returns (uint256)",
  "function settle(uint64 slot, bytes32 root, bytes32 prevRoot, uint64 count, address[] accounts, uint256[] amounts)",
  "function sweep()",
  "event Charged(uint64 indexed slot, address indexed account, uint256 fromCredit, uint256 fromBalance, uint256 shortfall)",
]);

const ZERO = "0x" + "0".repeat(64);
const BATCH = Number(process.env.KEEPER_BATCH || 50);
const SWEEP_MIN = BigInt(Math.round(Number(process.env.KEEPER_SWEEP_MIN_USD || 10) * 1e6));
const MIN_ETH = Number(process.env.KEEPER_MIN_ETH || 0.0005);
const MAX_LAG = 3n;
const log = (msg, extra = {}) => console.log(JSON.stringify({ t: new Date().toISOString(), msg, ...extra }));

export function makeKeeper({ privateKey = process.env.KEEPER_PRIVATE_KEY, vault = config.vault, rpcClient = client } = {}) {
  if (!vault) throw new Error("VAULT_ADDRESS is not set");
  if (!/^0x[0-9a-fA-F]{64}$/.test(privateKey || "")) throw new Error("KEEPER_PRIVATE_KEY missing or malformed (keeper.env)");
  const account = privateKeyToAccount(privateKey);
  const wallet = createWalletClient({ account, chain: rpcClient.chain || robinhood, transport: http(rpcClient.transport?.url || config.rpcUrl) });
  const read = (functionName, args = []) => rpcClient.readContract({ address: vault, abi: VAULT_ABI, functionName, args });
  const send = async (functionName, args) => {
    const { request } = await rpcClient.simulateContract({ account, address: vault, abi: VAULT_ABI, functionName, args });
    const hash = await wallet.writeContract(request);
    const receipt = await rpcClient.waitForTransactionReceipt({ hash, timeout: 120_000 });
    if (receipt.status !== "success") throw new Error(`${functionName} reverted in ${hash}`);
    return receipt;
  };
  const mark = (slot, fields) => {
    const k = Object.keys(fields);
    db.prepare(`UPDATE slots SET ${k.map((x) => `${x} = ?`).join(", ")} WHERE slot = ?`).run(...k.map((x) => fields[x]), slot);
  };

  async function check() {
    const onchainKeeper = await read("keeper");
    if (onchainKeeper.toLowerCase() !== account.address.toLowerCase()) throw new Error("this key is not the Vault's keeper");
    const [capA, capH] = await Promise.all([read("capPerAccount"), read("capPerHour")]);
    if (Number(capA) !== config.capPerAccountMicro || Number(capH) !== config.capPerHourMicro) throw new Error("gateway caps differ from the Vault's caps");
    return account.address;
  }

  async function settleSlot(s, prevRoot) {
    const totals = Object.entries(JSON.parse(s.totals)).sort(([a], [b]) => a.toLowerCase().localeCompare(b.toLowerCase()));
    const chunks = [];
    for (let i = 0; i < Math.max(1, totals.length); i += BATCH) chunks.push(totals.slice(i, i + BATCH));
    const txs = [];
    const shortfall = {};
    for (const chunk of chunks) {
      const accounts = chunk.map(([a]) => a);
      const amounts = chunk.map(([, v]) => BigInt(v));
      const batchId = keccak256(encodeAbiParameters([{ type: "uint64" }, { type: "address[]" }, { type: "uint256[]" }], [BigInt(s.slot), accounts, amounts]));
      if (await read("batchApplied", [batchId])) continue;
      const receipt = await send("settle", [BigInt(s.slot), s.root, prevRoot, BigInt(s.count), accounts, amounts]);
      txs.push(receipt.transactionHash);
      for (const ev of parseEventLogs({ abi: VAULT_ABI, logs: receipt.logs, eventName: "Charged" })) {
        if (ev.args.shortfall > 0n) shortfall[ev.args.account] = Number(ev.args.shortfall);
      }
    }
    return { txs, shortfall };
  }

  /** One pass. Returns a summary for logs and tests. */
  async function tick(now = Date.now()) {
    try {
      closeSlots(now);
    } catch (e) {
      if (!/UNIQUE/.test(e.message)) throw e; // the gateway closed it first
    }
    const cur = await read("currentSlot");
    let lastSlot = await read("lastSlot");
    let lastRoot = await read("lastRoot");
    const out = { settled: [], expired: [], swept: null };
    const pending = db.prepare("SELECT * FROM slots WHERE status IN ('closed','settling') ORDER BY slot").all();
    for (const s of pending) {
      const slot = BigInt(s.slot);
      if (slot >= cur) break;
      if (slot + MAX_LAG < cur || (lastRoot !== ZERO && slot < lastSlot)) {
        mark(s.slot, { status: "expired" });
        out.expired.push(s.slot);
        log("slot expired, not charged", { slot: s.slot, total: s.total_micro });
        continue;
      }
      let prevRoot = lastRoot;
      if (lastRoot !== ZERO && slot === lastSlot) {
        const info = await read("slots", [slot]);
        if (info[0].toLowerCase() !== s.root.toLowerCase()) {
          mark(s.slot, { status: "conflict" });
          log("ALARM root on chain differs from ours", { slot: s.slot });
          continue;
        }
        prevRoot = info[1];
      }
      mark(s.slot, { status: "settling" });
      const { txs, shortfall } = await settleSlot(s, prevRoot);
      mark(s.slot, { status: "settled", prev_root: prevRoot, tx: txs[txs.length - 1] || s.tx, shortfall: JSON.stringify(shortfall), settled: Date.now() });
      lastSlot = slot;
      lastRoot = s.root;
      out.settled.push(s.slot);
      log("settled", { slot: s.slot, count: s.count, total: s.total_micro, txs, shortfall });
    }
    const accrued = await read("treasuryAccrued");
    if (accrued >= SWEEP_MIN) {
      const r = await send("sweep", []);
      out.swept = { amount: Number(accrued), tx: r.transactionHash };
      log("swept", { usdg: formatUnits(accrued, 6), tx: r.transactionHash });
    }
    const eth = Number(formatUnits(await rpcClient.getBalance({ address: account.address }), 18));
    if (eth < MIN_ETH) log("ALARM keeper gas low", { eth });
    return out;
  }

  return { address: account.address, check, tick };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  const k = makeKeeper();
  log("keeper starting", { keeper: await k.check(), vault: config.vault });
  const loop = async () => {
    try {
      await k.tick();
    } catch (e) {
      log("ALARM tick failed", { error: String(e.shortMessage || e.message).slice(0, 300) });
    }
    setTimeout(loop, Number(process.env.KEEPER_INTERVAL_SEC || 60) * 1000);
  };
  loop();
}
