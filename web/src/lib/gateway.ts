"use client";

/** Thin client for the agent gateway, reached through our own origin at /api. */
export type Bal = { onchain: number; unsettled: number; held: number; spendable: number };
export type Me = { address: string | null; freeLeft: number; vault: boolean; dev: boolean; balance?: Bal; offline?: boolean };
export type Health = { ok: boolean; mode: "mock" | "openrouter"; vault: boolean; search: boolean; offline?: boolean };
export type TaskView = { id: string; text: string; tier: string; status: string; cap: number; spent: number; free: boolean; created: number; answer?: string | null; sources?: string[]; share?: string | null };
export type StepEv = { n: number; kind: string; name: string; state: "running" | "done"; tokens?: number; provider?: number; paid?: number; record?: string; text?: string | null; source?: string | null; error?: string | null };
export type Rec = { id: string; task: string; slot: number; kind: string; name: string; tokensIn: number; tokensOut: number; providerCost: string; paid: string; ts: number; prevHash: string; slotStatus: string };

export class GwError extends Error {
  constructor(public status: number, public code: string) {
    super(code);
  }
}

async function call<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const r = await fetch(`/api${path}`, {
    ...init,
    method: init?.json !== undefined ? "POST" : init?.method || "GET",
    headers: init?.json !== undefined ? { "content-type": "application/json" } : undefined,
    body: init?.json !== undefined ? JSON.stringify(init.json) : undefined,
    credentials: "same-origin",
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new GwError(r.status, body.error || "unavailable");
  return body as T;
}

export const gw = {
  health: () => call<Health>("/health"),
  me: () => call<Me>("/me"),
  message: (address: string) => call<{ message: string }>(`/auth/message?address=${address}`),
  verify: (message: string, signature: string) => call<{ address: string }>("/auth/verify", { json: { message, signature } }),
  logout: () => call("/auth/logout", { json: {} }),
  createTask: (b: { text: string; tier: number; cap: number; tools: { chain: boolean; web: boolean; file: boolean }; files?: string[] }) => call<{ id: string }>("/tasks", { json: b }),
  /** Raw upload; the gateway takes plain text, Markdown, CSV and JSON. */
  upload: async (f: File, type: string) => {
    const r = await fetch(`/api/files?name=${encodeURIComponent(f.name)}`, { method: "POST", headers: { "content-type": type }, body: f, credentials: "same-origin" });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new GwError(r.status, body.error || "unavailable");
    return body as { id: string; name: string; bytes: number };
  },
  task: (id: string) => call<TaskView>(`/tasks/${id}`),
  tasks: () => call<{ tasks: TaskView[] }>("/tasks"),
  stop: (id: string) => call(`/tasks/${id}/stop`, { json: {} }),
  cont: (id: string, cap: number) => call(`/tasks/${id}/continue`, { json: { cap } }),
  share: (id: string) => call<{ share: string }>(`/tasks/${id}/share`, { json: {} }),
  unshare: (id: string) => call<{ share: null }>(`/tasks/${id}/unshare`, { json: {} }),
  records: () => call<{ records: Rec[] }>("/records?limit=500"),
  proof: (id: string) => call<{ leaf: string; proof: string[] | null; root: string | null; status: string; slot: number; tx: string | null }>(`/records/${id}/proof`),
};

export const usd = (micro: number, d = 4) => `$${(micro / 1e6).toFixed(d)}`;
