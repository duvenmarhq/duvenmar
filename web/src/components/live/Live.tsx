"use client";

import { getBlock, getGasGwei, getUsdgSupply, usePoll } from "@/lib/chain";
import { useNow } from "@/lib/hooks";

export function LiveBlock() {
  const [v, , down] = usePoll(getBlock, 4000);
  return <span className="num">{v ? `#${v.toLocaleString("en-US")}` : down ? "—" : "…"}</span>;
}
export function LiveGas() {
  const [v, , down] = usePoll(getGasGwei, 10000);
  return <span className="num">{v !== null ? `${v.toFixed(4)} gwei` : down ? "—" : "…"}</span>;
}
export function LiveSupply() {
  const [v, , down] = usePoll(getUsdgSupply, 30000);
  return <span className="num">{v !== null ? `${v.toLocaleString("en-US")} USDG` : down ? "—" : "…"}</span>;
}
export function SlotCountdown() {
  const now = useNow();
  if (!now) return <span className="num">--:--</span>;
  const left = 3600 - (now.getUTCMinutes() * 60 + now.getUTCSeconds());
  const p = (n: number) => String(n).padStart(2, "0");
  return <span className="num">{`${p(Math.floor(left / 60))}:${p(left % 60)}`}</span>;
}
export function RpcHealth({ ok, down, latency }: { ok: string; down: string; latency: string }) {
  const [v, lat, isDown] = usePoll(getBlock, 6000);
  const state = isDown ? "err" : v ? "ok" : "warn";
  return (
    <span className="ui-badge" data-s={state}>
      {isDown ? down : v ? `${ok} · ${lat} ms ${latency}` : "…"}
    </span>
  );
}
