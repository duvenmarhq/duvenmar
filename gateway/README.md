# Duvenmar gateway

The agent backend: SIWE sign-in, task runner over OpenRouter, three tools, per-step cost records,
hourly Merkle roots, public proof endpoints. Node ≥ 22.13 (built-in `node:sqlite`), one dependency (`viem`).

## Run

```
cp .env.example .env     # then fill it in yourself; the OpenRouter key never leaves this file
npm install
npm start                # 127.0.0.1:8787
npm test                 # gateway e2e (mock models) + keeper against the real Vault on anvil
npm run keeper           # separate process; reads keeper.env (see keeper.env.example)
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

## Public reports

- `POST /api/tasks/{id}/share` (owner, finished task) returns an unguessable link id; `/unshare` deletes it for good.
- `GET /api/reports/{id}` is public: question, answer, web sources, steps, costs, leaf hashes with Merkle paths, hourly roots.
- Never included: wallet, record ids, task id, exact times, file names, tool arguments, step notes. Leaves are public,
  so a record's id or time would let anyone test known wallets against its hash.
- Takedown: `node src/takedown.mjs <report id>`. That task cannot be shared again.

## Keeper

A separate process with its own key (`keeper.env`, chmod 600, its own OS user in production). Every minute it:

1. closes finished hours into roots;
2. calls `settle(slot, root, prevRoot, count, accounts, amounts)` in batches of 50 — `prevRoot` is read from the
   Vault, and a batch already applied on chain (`batchApplied`) is never sent again, so a crash mid-way is safe;
3. marks hours older than the Vault's 3-hour window `expired` (never charged) and records any `shortfall`;
4. calls `sweep()` once accrued fees pass `KEEPER_SWEEP_MIN_USD`, and alarms when its gas runs low.

On start it refuses to run unless its key is the Vault's `keeper()` and the gateway caps equal the Vault's caps.
The gateway also stops a task (`paused_hour`) before a wallet or the whole service would pass the hourly caps,
so no work is ever run that the chain cannot charge.

## Security notes

- Writes need our own `Origin`; session cookie is HttpOnly, SameSite=Lax, `__Host-` + Secure in production.
- SIWE: domain, URI and chain 4663 checked, nonce single use (10 min), signature verified with viem (EOA + ERC-1271/6492).
- Tool output is wrapped as untrusted data; the system prompt forbids following instructions inside it. Answers are plain text.
- Web reader: http(s) on 80/443 only, every resolved address must be public, the socket is pinned to the vetted address
  (no DNS rebinding), redirects re-vetted, 2 MB / 10 s limits. In production run the gateway as its own OS user.
- Free try: 1 Fast task per IP (/64) per day, no search, $0.02 cap, $2/day global ceiling.
- Web search (`SEARCH_PROVIDER` = brave, exa or tavily, off by default): each query is its own priced Tool step.
  Before it runs it holds twice the list price against the task cap, the wallet's hour and the balance.
  The key is sent only in a request header; redirects are refused; results are clipped to 8 entries.
  Results are kept for the running task only: when a task ends, or stays paused for a day, only the URLs remain.

## Not done yet

- PDF reading, Pons token indexer.
- Overnight (batch) mode.
