import { config } from "../config.mjs";

/*
 * Web search adapters. One query per call, priced per query, recorded as its own Tool step.
 * Results are passed to the model for the current task only: when the task ends, the agent keeps
 * just the result URLs (see agent.mjs), because the providers' terms allow transient use, not storage.
 */
const TIMEOUT = 10_000;
const MAX_RESULTS = 8;

/** Default price per query in USD, by provider. Override with SEARCH_USD_PER_QUERY. */
export const PRICE = { brave: 0.005, exa: 0.005, tavily: 0.008 };

export const searchUsd = () => config.searchUsd ?? PRICE[config.searchProvider] ?? 0;
export const searchEnabled = () => config.searchProvider in PRICE && !!config.searchKey;

const clip = (s, n) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

const PROVIDERS = {
  brave: {
    req: (q) => [
      `https://api.search.brave.com/res/v1/web/search?${new URLSearchParams({ q, count: String(MAX_RESULTS), text_decorations: "0" })}`,
      { headers: { accept: "application/json", "x-subscription-token": config.searchKey } },
    ],
    parse: (b) => (b.web?.results || []).map((r) => ({ title: r.title, url: r.url, snippet: r.description, date: r.page_age || r.age })),
  },
  exa: {
    req: (q) => [
      "https://api.exa.ai/search",
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": config.searchKey },
        body: JSON.stringify({ query: q, numResults: MAX_RESULTS, type: "auto", contents: { highlights: { numSentences: 2 } } }),
      },
    ],
    parse: (b) => (b.results || []).map((r) => ({ title: r.title, url: r.url, snippet: (r.highlights || []).join(" … ") || r.text, date: r.publishedDate })),
    usd: (b) => (typeof b.costDollars?.total === "number" ? b.costDollars.total : null),
  },
  tavily: {
    req: (q) => [
      "https://api.tavily.com/search",
      {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${config.searchKey}` },
        body: JSON.stringify({ query: q, max_results: MAX_RESULTS, search_depth: "basic" }),
      },
    ],
    parse: (b) => (b.results || []).map((r) => ({ title: r.title, url: r.url, snippet: r.content, date: r.published_date })),
  },
};

/**
 * Runs one search. Returns { results, usd }. `usd` is what the provider charges for this query:
 * the provider's own figure when it reports one, else the configured price. A failed request costs 0.
 */
export async function webSearch(query, { fetchImpl = fetch, signal } = {}) {
  const p = PROVIDERS[config.searchProvider];
  if (!p || !config.searchKey) throw new Error("search_unavailable");
  const q = clip(query, 400);
  if (q.length < 2) throw new Error("empty_query");
  const [url, init] = p.req(q);
  const sig = signal ? AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT)]) : AbortSignal.timeout(TIMEOUT);
  const r = await fetchImpl(url, { ...init, signal: sig, redirect: "error" });
  if (r.status === 429) throw new Error("search_rate_limited");
  if (!r.ok) throw new Error(`search_failed_${r.status}`);
  const b = await r.json();
  const results = p
    .parse(b)
    .filter((x) => /^https?:\/\//i.test(x.url || ""))
    .slice(0, MAX_RESULTS)
    .map((x) => ({ title: clip(x.title, 200), url: String(x.url).slice(0, 2000), snippet: clip(x.snippet, 500), ...(x.date ? { date: clip(x.date, 40) } : {}) }));
  return { results, usd: p.usd?.(b) ?? searchUsd() };
}
