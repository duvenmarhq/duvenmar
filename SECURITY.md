# Security

## We will never ask for your seed phrase or private key

Not in a DM, not in a form, not "to verify your wallet". Signing in to Duvenmar is a SIWE message that only proves you
own a wallet; no funds move. Anyone asking for more is not us. Official links are listed at duvenmar.com/en/links.

## Reporting a vulnerability

Please do not open a public issue and do not exploit the bug. Send a private report through GitHub:
<https://github.com/duvenmarhq/duvenmar/security/advisories/new>. The Vault is live on mainnet, so please include the contract
function or endpoint and how to reproduce it on a fork or locally.

## Scope

- `contracts/` — `DuvenVault` (prepaid USDG, hourly settle, caps, withdraw delay)
- `gateway/` — sign-in, task runner, tools, cost records, Merkle roots
- `web/` — site and app

## What is and is not protected

- Charges are capped in code: 20 USDG per wallet and 100 USDG in total per hour; an hour settles at most 3 hours late.
- Withdrawals wait 3 hours, then work even if our servers are offline.
- The keeper is trusted within those caps. Worst case if its key leaked and you react at once: 120 USDG per wallet, 600 USDG in total.
- No external audit yet (two internal review rounds and an internal security check).
