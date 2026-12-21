"use client";

import { useEffect, useState } from "react";

const RPC = "https://robinhood-rpc.publicnode.com";

export function useBlock(intervalMs = 4000) {
  const [block, setBlock] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const r = await fetch(RPC, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_blockNumber", params: [] }),
        });
        const j = await r.json();
        if (alive) setBlock(parseInt(j.result, 16));
      } catch {
        /* keep last value; status shown elsewhere */
      }
    };
    tick();
    const id = setInterval(tick, intervalMs);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [intervalMs]);
  return block;
}
