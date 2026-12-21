import { randomUUID } from "node:crypto";
import { parseAbi } from "viem";
import { db } from "./db.mjs";
import { config } from "./config.mjs";
import { client } from "./chain.mjs";

const VAULT_ABI = parseAbi(["function spendableOf(address) view returns (uint256)"]);
const cache = new Map(); // address -> { v, t }

/** On-chain spendable USDG (6 decimals = micro-USD). Dev balance stands in while no Vault is set. */
export async function onchainMicro(address) {
  if (!config.vault) return config.devBalanceMicro;
  const c = cache.get(address);
  if (c && Date.now() - c.t < 15_000) return c.v;
  const v = Number(await client.readContract({ address: config.vault, abi: VAULT_ABI, functionName: "spendableOf", args: [address] }));
  cache.set(address, { v, t: Date.now() });
  return v;
}

/** Charged in records but not yet taken on chain by settle. */
export function unsettledMicro(address) {
  return db
    .prepare("SELECT COALESCE(SUM(r.paid_micro),0) s FROM records r LEFT JOIN slots s ON s.slot = r.slot WHERE r.account = ? AND (s.status IS NULL OR s.status NOT IN ('settled','expired'))")
    .get(address).s;
}
export const heldMicro = (address) => db.prepare("SELECT COALESCE(SUM(micro),0) s FROM holds WHERE account = ?").get(address).s;

export async function balanceOf(address) {
  const onchain = await onchainMicro(address);
  const unsettled = unsettledMicro(address);
  const held = heldMicro(address);
  return { onchain, unsettled, held, spendable: Math.max(0, onchain - unsettled - held) };
}

/** Reserve the most a step can cost. Returns hold id, or null when the balance cannot cover it. */
export async function hold(address, taskId, micro) {
  const b = await balanceOf(address);
  if (b.spendable < micro) return null;
  const id = randomUUID();
  db.prepare("INSERT INTO holds (id, account, task_id, micro, created) VALUES (?, ?, ?, ?, ?)").run(id, address, taskId, micro, Date.now());
  return id;
}
export const release = (id) => id && db.prepare("DELETE FROM holds WHERE id = ?").run(id);
export const releaseTask = (taskId) => db.prepare("DELETE FROM holds WHERE task_id = ?").run(taskId);

/** Price paid for an upstream cost (USD float) in micro-USD, margin applied, rounded up. */
export const paidMicro = (usd) => (usd > 0 ? Math.ceil(usd * 1e6 * (1 + config.marginBps / 10_000)) : 0);

/** Room left in the current hour under the Vault's caps: per wallet and for everyone. */
export function hourRoom(address, slot) {
  const mine = db.prepare("SELECT COALESCE(SUM(paid_micro),0) s FROM records WHERE account = ? AND slot = ?").get(address, slot).s + heldMicro(address);
  const all =
    db.prepare("SELECT COALESCE(SUM(paid_micro),0) s FROM records WHERE account != '' AND slot = ?").get(slot).s +
    db.prepare("SELECT COALESCE(SUM(micro),0) s FROM holds").get().s;
  return Math.min(config.capPerAccountMicro - mine, config.capPerHourMicro - all);
}
