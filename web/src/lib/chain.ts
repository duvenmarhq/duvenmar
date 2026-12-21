"use client";

import { useEffect, useState } from "react";

export const RPC = "https://robinhood-rpc.publicnode.com";
export const USDG = "0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168";
export const EXPLORER = "https://robinhoodchain.blockscout.com";

export async function rpc<T = string>(method: string, params: unknown[] = []): Promise<T> {
  const r = await fetch(RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const j = await r.json();
  if (j.error) throw new Error(j.error.message);
  return j.result as T;
}

/** Polls a read-only RPC value; keeps the last good value on failure. Returns [value, latencyMs, down]. */
export function usePoll<T>(fn: () => Promise<T>, ms = 8000): [T | null, number | null, boolean] {
  const [v, setV] = useState<T | null>(null);
  const [lat, setLat] = useState<number | null>(null);
  const [down, setDown] = useState(false);
  useEffect(() => {
    let alive = true;
    const tick = async () => {
      const t0 = performance.now();
      try {
        const x = await fn();
        if (!alive) return;
        setV(x);
        setLat(Math.round(performance.now() - t0));
        setDown(false);
      } catch {
        if (alive) setDown(true);
      }
    };
    tick();
    const id = setInterval(tick, ms);
    return () => {
      alive = false;
      clearInterval(id);
    };
    // fn is stable per call site by convention
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ms]);
  return [v, lat, down];
}

export const getBlock = async () => parseInt(await rpc("eth_blockNumber"), 16);
export const getGasGwei = async () => parseInt(await rpc("eth_gasPrice"), 16) / 1e9;
export const getUsdgSupply = async () =>
  Number(BigInt(await rpc("eth_call", [{ to: USDG, data: "0x18160ddd" }, "latest"])) / BigInt(1_000_000));
export const getChainId = async () => parseInt(await rpc("eth_chainId"), 16);
