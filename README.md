# Duvenmar

An AI research agent on Robinhood Chain where every step has a price you can check.

You write a task, pick a depth (Fast, Balanced, Deep) and a cost cap. The agent plans, uses its tools, and answers
with sources. Each step shows the provider's price and the price you pay. Every hour with usage, one Merkle root of
that hour's cost records is committed to a contract, so anyone can check a charge against its record.

> Status: pre-launch. The Vault is not deployed yet. The agent runs locally in test mode (mock models) or with an
> OpenRouter key you provide.

## Repository

| Folder | What it is |
|---|---|
| [`contracts/`](contracts) | `DuvenVault`: prepaid USDG balances, hourly `settle` with roots and hard caps, 3-hour withdraw delay. Foundry, Solidity 0.8.28, no proxy. |
| [`gateway/`](gateway) | Agent backend: SIWE sign-in, OpenRouter runner, tools (chain, web page reader, files), per-step records, hourly Merkle roots, public proof API. Node ≥ 22.13. |
| [`web/`](web) | Site and app: landing, proof, analytics, docs, status, brand pages and `/app` (Agent, Balance, Records, Credits, Settings). Next.js, four languages. |

## Run it locally

```bash
git clone --recurse-submodules <this repo>

# contracts
cd contracts && forge test --no-match-contract Fork

# gateway (test mode, no keys needed)
cd gateway && npm install && cp .env.example .env && npm test && npm start

# web (proxies /api to the gateway on :8787)
cd web && npm install && npm run dev
```

## Limits in code

- 20 USDG per wallet per hour, 100 USDG for everyone per hour.
- An hour can be settled at most 3 hours late; withdrawals wait 3 hours and are then free of charges.
- Worst case if the keeper key leaked and you react at once: 6 hourly slots = 120 USDG per wallet, 600 USDG in total.
- No proxy, no upgrade path. Ownership cannot be renounced, so the keeper can always be rotated.

## Honest limits

- Prompts and files pass through the gateway and the model providers. This is not private AI.
- Answers can be wrong. Nothing here is financial advice; answers about tokens are facts, risk flags and sources only.
- Per-wallet usage per hour is public in settle data. USDG can be frozen by its issuer.
- Two internal review rounds and a focused security audit; no external audit yet.
