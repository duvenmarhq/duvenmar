"use client";

import { rpc } from "@/lib/chain";
import { VAULT } from "@/lib/site";

/* Checks a cost record in the browser. Same rules as the gateway: leaf = keccak256(record JSON), pairs are sorted, an odd node is carried up. */
const M = (BigInt(1) << BigInt(64)) - BigInt(1);
const rol = (x: bigint, n: number) => (n ? ((x << BigInt(n)) | (x >> BigInt(64 - n))) & M : x);
const RC: bigint[] = [];
const ROT: number[] = Array(25).fill(0);
{
  let r = 1;
  for (let i = 0; i < 24; i++) {
    let c = BigInt(0);
    for (let j = 0; j < 7; j++) {
      if (r & 1) c ^= BigInt(1) << BigInt((1 << j) - 1);
      r = r & 0x80 ? ((r << 1) ^ 0x171) & 0xff : r << 1;
    }
    RC.push(c);
  }
  let [x, y] = [1, 0];
  for (let t = 0; t < 24; t++) {
    ROT[x + 5 * y] = (((t + 1) * (t + 2)) / 2) % 64;
    [x, y] = [y, (2 * x + 3 * y) % 5];
  }
}

export function keccak256(data: Uint8Array): string {
  const rate = 136;
  const len = Math.ceil((data.length + 1) / rate) * rate;
  const p = new Uint8Array(len);
  p.set(data);
  p[data.length] = 1;
  p[len - 1] |= 0x80;
  const view = new DataView(p.buffer);
  let s: bigint[] = Array(25).fill(BigInt(0));
  for (let off = 0; off < len; off += rate) {
    for (let i = 0; i < 17; i++) s[i] ^= view.getBigUint64(off + i * 8, true);
    for (const rc of RC) {
      const c = [0, 1, 2, 3, 4].map((x) => s[x] ^ s[x + 5] ^ s[x + 10] ^ s[x + 15] ^ s[x + 20]);
      for (let i = 0; i < 25; i++) s[i] ^= c[(i + 4) % 5] ^ rol(c[(i + 1) % 5], 1);
      const b: bigint[] = Array(25);
      for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) b[y + 5 * ((2 * x + 3 * y) % 5)] = rol(s[x + 5 * y], ROT[x + 5 * y]);
      s = b.map((v, i) => v ^ (~b[i - (i % 5) + ((i + 1) % 5)] & M & b[i - (i % 5) + ((i + 2) % 5)]));
      s[0] ^= rc;
    }
  }
  const out = new DataView(new ArrayBuffer(32));
  for (let i = 0; i < 4; i++) out.setBigUint64(i * 8, s[i], true);
  return "0x" + Array.from(new Uint8Array(out.buffer), (v) => v.toString(16).padStart(2, "0")).join("");
}

const bytes = (hex: string) => Uint8Array.from(hex.slice(2).match(/../g) ?? [], (h) => parseInt(h, 16));
const pair = (a: string, b: string) => keccak256(bytes(a < b ? a + b.slice(2) : b + a.slice(2)));
export function rootOf(leaves: string[]): string {
  let level = leaves;
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) next.push(i + 1 < level.length ? pair(level[i], level[i + 1]) : level[i]);
    level = next;
  }
  return level[0];
}

const KEYS = ["v", "id", "task", "account", "slot", "kind", "name", "tokensIn", "tokensOut", "providerCost", "paid", "ts", "prevHash"];
export const leafOf = (rec: Record<string, unknown>) => keccak256(new TextEncoder().encode(JSON.stringify(Object.fromEntries(KEYS.map((k) => [k, rec[k]])))));

export type Check = { total: number; ok: number; changed: string[]; waiting: number; hours: { slot: number; root: string; match: boolean }[] };

/** Reads pasted JSON: one record, or the whole export. Null when it holds anything else. */
export function parseRecords(text: string): Record<string, unknown>[] | null {
  try {
    const j = JSON.parse(text);
    const list = Array.isArray(j) ? j : [j];
    return list.length && list.length <= 500 && list.every((x) => x && typeof x.id === "string" && Number.isSafeInteger(x.slot) && KEYS.every((k) => k in x)) ? list : null;
  } catch {
    return null;
  }
}

/**
 * The hour's hash list comes from our server and its root from the Vault. The server cannot fake a match:
 * the list must rebuild the exact root on chain, and the record's own hash must be in it.
 */
export async function checkRecords(list: Record<string, unknown>[]): Promise<Check> {
  const out: Check = { total: list.length, ok: 0, changed: [], waiting: 0, hours: [] };
  for (const slot of [...new Set(list.map((x) => x.slot as number))].sort((a, b) => b - a)) {
    const mine = list.filter((x) => x.slot === slot);
    // slots(uint64) → root, prevRoot, count, total
    const word = await rpc("eth_call", [{ to: VAULT, data: "0x" + SLOTS + slot.toString(16).padStart(64, "0") }, "latest"]);
    const root = "0x" + word.slice(2, 66);
    if (/^0x0+$/.test(root)) {
      out.waiting += mine.length;
      continue;
    }
    const r = await fetch(`/api/roots/${slot}`);
    if (!r.ok) throw new Error("offline");
    const leaves = ((await r.json()) as { leaves?: string[] }).leaves ?? [];
    const match = leaves.length > 0 && leaves.every((x) => /^0x[0-9a-f]{64}$/.test(x)) && rootOf(leaves) === root;
    out.hours.push({ slot, root, match });
    const set = new Set(leaves);
    for (const x of mine) {
      if (match && set.has(leafOf(x))) out.ok++;
      else out.changed.push(String(x.id));
    }
  }
  return out;
}
const SLOTS = "1e30f392";
