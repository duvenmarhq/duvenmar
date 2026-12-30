"use client";

import { useCallback, useEffect, useState } from "react";
import { USDG, rpc } from "@/lib/chain";
import { VAULT } from "@/lib/site";

/* DuvenVault calls, encoded by hand: every argument is one 32-byte word, so no ABI library is needed. */
const word = (v: bigint | string) => (typeof v === "bigint" ? v.toString(16) : v.toLowerCase().replace("0x", "")).padStart(64, "0");
const call = (to: string, data: string) => rpc("eth_call", [{ to, data }, "latest"]);

export const tx = {
  approve: (amount: bigint) => ({ to: USDG, data: "0x095ea7b3" + word(VAULT) + word(amount) }),
  deposit: (amount: bigint) => ({ to: VAULT, data: "0xb6b55f25" + word(amount) }),
  requestWithdraw: (amount: bigint) => ({ to: VAULT, data: "0x745400c9" + word(amount) }),
  cancelWithdraw: () => ({ to: VAULT, data: "0x84b76824" }),
  withdraw: () => ({ to: VAULT, data: "0x3ccfd60b" }),
};

export const readUsdg = async (a: string) => BigInt(await call(USDG, "0x70a08231" + word(a)));
export const readAllowance = async (a: string) => BigInt(await call(USDG, "0xdd62ed3e" + word(a) + word(VAULT)));

/** USDG has 6 decimals. Text to units without floats; null when it is not a plain positive amount. */
export function toUnits(text: string): bigint | null {
  const m = /^(\d{0,12})(?:[.,](\d{0,6}))?$/.exec(text.trim());
  if (!m || (!m[1] && !m[2])) return null;
  const v = BigInt(m[1] || "0") * BigInt(1_000_000) + BigInt((m[2] || "").padEnd(6, "0"));
  return v > BigInt(0) ? v : null;
}
/** Exact amount, at least two decimals: 1500000 → "1.50", 1234567 → "1.234567". */
export function fromUnits(v: bigint): string {
  const s = v.toString().padStart(7, "0");
  const frac = s.slice(-6).replace(/0+$/, "").padEnd(2, "0");
  return `${s.slice(0, -6)}.${frac}`;
}

export type VaultState = {
  wallet: bigint; // USDG in the wallet
  balance: bigint; // withdrawable balance in the Vault
  spendable: bigint; // what the agent may still use
  requested: bigint; // pending withdrawal, 0 = none
  readyAt: number; // unix seconds
  skew: number; // chain time minus this device's time, in seconds
};

/** Reads an account straight from the chain, so it works without our server. Null until the first read. */
export function useVault(address: string | null) {
  const [got, setGot] = useState<{ for: string; v: VaultState } | null>(null);
  const read = useCallback(async () => {
    if (!address) return;
    try {
      const [wallet, balance, spendable, req, block] = await Promise.all([
        readUsdg(address),
        call(VAULT, "0x70a08231" + word(address)),
        call(VAULT, "0x09eff073" + word(address)),
        call(VAULT, "0xad605ffc" + word(address)),
        rpc<{ timestamp: string }>("eth_getBlockByNumber", ["latest", false]),
      ]);
      setGot({
        for: address,
        v: {
          wallet,
          balance: BigInt(balance),
          spendable: BigInt(spendable),
          requested: BigInt("0x" + req.slice(2, 66)),
          readyAt: Number(BigInt("0x" + req.slice(66, 130))),
          skew: Number(BigInt(block.timestamp)) - Date.now() / 1000,
        },
      });
    } catch {
      /* keep the last good read; the app already shows a notice when the RPC is down */
    }
  }, [address]);
  useEffect(() => {
    const first = setTimeout(read, 0);
    const id = setInterval(read, 15_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [read]);
  return { vault: got && got.for === address ? got.v : null, reload: read };
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Waits for a transaction. "slow" means unknown: it may still go through. */
export async function waitFor(hash: string, limit = 120_000): Promise<"ok" | "reverted" | "slow"> {
  const end = Date.now() + limit;
  while (Date.now() < end) {
    const r = await rpc<{ status: string } | null>("eth_getTransactionReceipt", [hash]).catch(() => null);
    if (r) return r.status === "0x1" ? "ok" : "reverted";
    await wait(1500);
  }
  return "slow";
}

/** The public RPC is several nodes; one may lag a block behind the receipt we just saw. */
export async function allowanceReached(address: string, amount: bigint) {
  for (let i = 0; i < 6; i++) {
    const a = await readAllowance(address).catch(() => null);
    if (a !== null && a >= amount) return true;
    await wait(1000);
  }
  return false;
}
