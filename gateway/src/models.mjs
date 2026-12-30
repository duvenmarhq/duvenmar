import { config } from "./config.mjs";

/** Depth, not a model. Each tier lists models in order of preference; OpenRouter falls back down the list. */
export const TIERS = [
  { name: "Fast", models: ["anthropic/claude-haiku-5.5", "deepseek/deepseek-v4.1-flash"], maxSteps: 6, maxTokens: 1500 },
  { name: "Balanced", models: ["google/gemini-3.8-flash", "anthropic/claude-haiku-5.5"], maxSteps: 10, maxTokens: 3000 },
  { name: "Deep", models: ["anthropic/claude-opus-5.5", "google/gemini-3.8-flash"], maxSteps: 16, maxTokens: 6000 },
];

/* Per-token USD prices from OpenRouter's public model list, refreshed hourly. Used only for holds (worst case). */
let prices = {};
let pricesAt = 0;
export async function priceOf(model) {
  if (config.modelMode === "mock") return { prompt: 1e-7, completion: 5e-7 };
  if (Date.now() - pricesAt > 3_600_000) {
    try {
      const r = await fetch("https://openrouter.ai/api/v1/models", { signal: AbortSignal.timeout(10_000) });
      const j = await r.json();
      prices = Object.fromEntries(j.data.map((m) => [m.id, { prompt: Number(m.pricing.prompt), completion: Number(m.pricing.completion) }]));
      pricesAt = Date.now();
    } catch {
      /* keep the last list */
    }
  }
  return prices[model] || { prompt: 2e-5, completion: 1e-4 }; // unknown = assume expensive
}

/** Worst-case USD for one model call: every model in the fallback list, full prompt, full completion. */
export async function maxCallUsd(tier, promptTokens) {
  let worst = 0;
  for (const m of tier.models) {
    const p = await priceOf(m);
    worst = Math.max(worst, promptTokens * p.prompt + tier.maxTokens * p.completion);
  }
  return worst;
}

/**
 * One chat completion with tools. Returns { message, model, tokensIn, tokensOut, usd }.
 * usd is upstream usage.cost as OpenRouter reports it.
 */
export async function chat(tier, messages, tools, signal) {
  if (config.modelMode === "mock") return mockChat(tier, messages, tools);
  const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    signal: AbortSignal.any([signal, AbortSignal.timeout(180_000)]),
    headers: {
      authorization: `Bearer ${config.openrouterKey}`,
      "content-type": "application/json",
      "x-title": "Duvenmar",
    },
    body: JSON.stringify({
      models: tier.models,
      messages,
      tools,
      max_tokens: tier.maxTokens,
      usage: { include: true },
    }),
  });
  if (!r.ok) {
    const e = new Error(`upstream_${r.status}`);
    e.upstreamStatus = r.status;
    throw e;
  }
  const j = await r.json();
  if (j.error) throw new Error(`upstream_${j.error.code || "error"}`);
  const u = j.usage || {};
  return {
    message: j.choices[0].message,
    model: j.model,
    tokensIn: u.prompt_tokens || 0,
    tokensOut: u.completion_tokens || 0,
    usd: typeof u.cost === "number" ? u.cost : null,
  };
}

/* Deterministic stand-in for tests: plan → one tool call per enabled tool → answer. */
function mockChat(tier, messages, tools) {
  const toolMsgs = messages.filter((m) => m.role === "tool").length;
  // Search first when it is offered, the way a real run starts.
  const names = (tools || []).map((t) => t.function.name).sort((a, b) => (b === "web_search") - (a === "web_search"));
  const tokensIn = JSON.stringify(messages).length >> 2;
  const base = { model: tier.models[0], tokensIn, tokensOut: 120 };
  const usd = tokensIn * 1e-7 + 120 * 5e-7;
  if (toolMsgs < Math.min(names.length, 2)) {
    const name = names[toolMsgs];
    const args = name === "chain_read" ? { address: "0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168", what: "token" } : name === "read_file" ? { id: "first" } : name === "web_search" ? { query: "Robinhood Chain USDG" } : { url: "https://example.com/" };
    return { ...base, usd, message: { role: "assistant", content: toolMsgs ? null : "Plan: read the sources, then answer.", tool_calls: [{ id: `c${toolMsgs}`, type: "function", function: { name, arguments: JSON.stringify(args) } }] } };
  }
  return { ...base, usd, message: { role: "assistant", content: "Mock answer based on the tool results above.\n\nSources: example" } };
}
