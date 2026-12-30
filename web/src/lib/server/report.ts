import { headers } from "next/headers";

const GATEWAY = process.env.GATEWAY_URL ?? "http://127.0.0.1:8787";

export type Report = {
  id: string;
  text: string;
  tier: string;
  date: string;
  answer: string;
  sources: string[];
  /** Search results the answer names but the agent did not open. */
  found?: string[];
  spent: number;
  steps: { n: number; kind: string; name: string; tokens: number; provider: number; paid: number; slot: number; leaf: string; proof: string[] | null; host?: string | null; failed?: boolean }[];
  hours: { slot: number; root: string | null; status: string; tx: string | null }[];
};

/** The report, "missing" when it was never shared or was taken back, or "offline" when the gateway cannot answer. */
export async function getReport(id: string): Promise<Report | "missing" | "offline"> {
  if (!/^[0-9a-f]{32}$/.test(id)) return "missing";
  const ip = (await headers()).get("x-real-ip");
  try {
    const r = await fetch(`${GATEWAY}/api/reports/${id}`, { headers: ip ? { "x-real-ip": ip } : {}, cache: "no-store", signal: AbortSignal.timeout(4000) });
    if (r.status === 404) return "missing";
    return r.ok ? ((await r.json()) as Report) : "offline";
  } catch {
    return "offline";
  }
}
