# Duvenmar gateway

The agent backend: SIWE sign-in, task runner over OpenRouter, three tools, per-step cost records,
hourly Merkle roots, public proof endpoints. Node ≥ 22.13 (built-in `node:sqlite`), one dependency (`viem`).

## Run

```
cp .env.example .env     # then fill it in yourself; the OpenRouter key never leaves this file
npm install
npm start                # 127.0.0.1:8787
npm test                 # 10 end-to-end tests, mock models, throwaway DB
```

The web app proxies `/api/*` to `GATEWAY_URL` (default `http://127.0.0.1:8787`). In production nginx can send
`/api/` straight to the gateway; keep `proxy_buffering off` for `/api/tasks/*/events` (SSE).

## How money works here

- Every step is priced from OpenRouter's `usage.cost` × (1 + `MARGIN_BPS`), rounded up to 1 micro-USD (= 1 USDG unit).
- Before a model call the worst case is **held** from the wallet's spendable balance; it is released after the call.
- Spendable = Vault `spendableOf` − charged-but-unsettled − held. Without `VAULT_ADDRESS`, `DEV_BALANCE_USD` stands in (never in production).
- The task stops and asks (`paused_cap`) before a call could cross the user's cap, and `paused_balance` when the balance cannot cover it.

## Records and proof

- Record = canonical JSON `{v,id,task,account,slot,kind,name,tokensIn,tokensOut,providerCost,paid,ts,prevHash}`; leaf = `keccak256(utf8(json))`.
- Each finished UTC hour with records closes into a root (sorted-pair keccak, odd node carried up), `prevRoot` = last non-empty root,
  and per-wallet totals — exactly what `DuvenVault.settle` takes. Free-try records (`account: ""`) are in the root but never charged.
- Public: `GET /api/roots/{slot}`, `GET /api/analytics`. Owner only: `GET /api/records`, `GET /api/records/{id}/proof`.

## Security notes

- Writes need our own `Origin`; session cookie is HttpOnly, SameSite=Lax, `__Host-` + Secure in production.
- SIWE: domain, URI and chain 4663 checked, nonce single use (10 min), signature verified with viem (EOA + ERC-1271/6492).
- Tool output is wrapped as untrusted data; the system prompt forbids following instructions inside it. Answers are plain text.
- Web reader: http(s) on 80/443 only, every resolved address must be public, the socket is pinned to the vetted address
  (no DNS rebinding), redirects re-vetted, 2 MB / 10 s limits. In production run the gateway as its own OS user.
- Free try: 1 Fast task per IP (/64) per day, no search, $0.02 cap, $2/day global ceiling.

## Not done yet

- Keeper (closes → `settle` on chain → `sweep`), as its own process with its own key.
- Web search provider (off until a provider's terms are checked), PDF reading, Pons token indexer.
- Overnight (batch) mode.
