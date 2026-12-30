import { Shell } from "@/components/page/Shell";
import { loadPage, pageMeta } from "@/lib/page";
import u from "@/components/page/ui.module.css";
import d from "./docs.module.css";
import { DocsNav } from "./DocsNav";

export const generateMetadata = ({ params }: PageProps<"/[lang]/docs">) => pageMeta(params, "docs", "/docs");

const SECTIONS = [
  ["quickstart", "Quickstart"],
  ["tiers", "Tiers and models"],
  ["costs", "Costs and the cap"],
  ["balance", "Balance and withdrawals"],
  ["records", "Records and proof"],
  ["contracts", "The Vault contract"],
  ["limits", "Limits and honesty"],
] as const;

const METHODS = [
  ["deposit(amount)", "Add USDG to your balance.", "anyone"],
  ["requestWithdraw(amount)", "Start the 3-hour delay.", "anyone"],
  ["withdraw()", "Take it out after the delay.", "anyone"],
  ["cancelWithdraw()", "Cancel a pending request.", "anyone"],
  ["spendableOf(account)", "Balance minus matured requests.", "view"],
  ["settle(slot, root, …)", "Commit one hour; capped per wallet and per hour.", "keeper"],
  ["sweep()", "Move settled fees to the treasury.", "keeper"],
] as const;

const DEPTH = [
  ["Fast", "Small, quick models", 34],
  ["Balanced", "Mid-size models, more steps", 62],
  ["Deep", "Frontier models, most steps", 100],
] as const;

export default async function Docs({ params }: PageProps<"/[lang]/docs">) {
  const { lang, t } = await loadPage(params);
  const p = t.pg.docs;
  return (
    <Shell lang={lang} t={t} tone="ink" no="D" kicker={p.kicker} title={p.title} lede={p.lede}>
      <div className={d.layout}>
        <DocsNav sections={SECTIONS} label="Docs" />
        <article className={`${u.prose} ${d.article}`} lang="en">
          <section id="quickstart">
            <h2>Quickstart</h2>
            <ol>
              <li>Connect a wallet on Robinhood Chain (4663) and sign in. Your account is your wallet; there is no email and no card.</li>
              <li>Deposit USDG into the Vault on the Balance page. You need a little ETH for gas.</li>
              <li>Write a task, pick a tier, set a cost cap (default $0.25) and run it.</li>
              <li>Watch each step: the tool or tier used, tokens, the provider&apos;s price and the price you pay.</li>
            </ol>
            <p>
              No wallet yet? One small task per day is free on the Fast tier, without web search.
            </p>
          </section>

          <section id="tiers">
            <h2>Tiers and models</h2>
            <p>
              You choose depth, not a model. <strong>Fast</strong> uses small, quick models. <strong>Balanced</strong> uses mid-size models and more
              steps. <strong>Deep</strong> uses frontier models and the most steps. Paid web search works on every tier.
            </p>
            <ol className={d.depth} aria-label="Tier depth">
              {DEPTH.map(([name, what, len]) => (
                <li key={name} style={{ ["--len" as string]: `${len}%` }}>
                  <i aria-hidden />
                  <b>{name}</b>
                  <span>{what}</span>
                </li>
              ))}
            </ol>
            <p>
              Models today, with the fallback second. <strong>Fast</strong>: Claude Haiku 5.5, DeepSeek V4.1 Flash. <strong>Balanced</strong>: Gemini 3.8
              Flash, Claude Haiku 5.5. <strong>Deep</strong>: Claude Opus 5.5, Gemini 3.8 Flash. Each step shows the model that answered.
            </p>
            <p>The agent has three tools: Robinhood Chain reads (whether an address is a contract, token name, supply and owner, and a holder&apos;s balance), the web (paid search plus an isolated page reader), and your files (TXT, MD, CSV or JSON, up to 10 MB each, the first 30,000 characters are read, deleted after 7 days).</p>
          </section>

          <section id="costs">
            <h2>Costs and the cap</h2>
            <p>
              Each step costs what the provider charged (<code>usage.cost</code>, as reported upstream) plus an <strong>8% margin</strong>. Chain reads
              are free. Before a step runs, its maximum cost is held from your balance; after it finishes, the real cost is charged and the rest is
              released.
            </p>
            <p>When the next step would cross your cap, the agent stops and asks before spending more.</p>
            <pre className={u.pre}>{`paid = provider_cost × 1.08
step 04 · model · 6,930 tokens
provider  $0.0061
you pay   $0.0066`}</pre>
          </section>

          <section id="balance">
            <h2>Balance and withdrawals</h2>
            <p>
              Your USDG sits in the Vault contract, not with us. To withdraw, request an amount; after a <strong>3-hour delay</strong> you can withdraw
              it on chain, even if our servers are offline. During the delay, charges for work you already ran can still settle.
            </p>
            <p>The app shows a countdown, and the request survives a page reload.</p>
          </section>

          <section id="records">
            <h2>Records and proof</h2>
            <p>
              Every step becomes a record: id, task, tier or tool, tokens, provider price, price paid, time and the previous record&apos;s hash. Every hour
              with usage, the keeper commits one Merkle root of that hour&apos;s records, the hour&apos;s total and the previous root to the Vault. Empty
              hours are skipped.
            </p>
            <p>To check a record, open it in the app and press Check on chain, or paste your export on the proof page. Your browser hashes the record, rebuilds the hour&apos;s root and compares it with the Vault. The hour&apos;s hash list comes from our server, which cannot fake a match.</p>
            <pre className={u.pre}>{`leaf  = keccak256(record)
root  = merkle(leaves of slot)
check = root == Vault.slots(slot).root`}</pre>
          </section>

          <section id="contracts">
            <h2>The Vault contract</h2>
            <p>Solidity 0.8.28, no proxy, no upgrade path. Ownership cannot be renounced, so the keeper can always be rotated.</p>
            <dl className={d.methods}>
              {METHODS.map(([sig, what, who]) => (
                <div key={sig}>
                  <dt>
                    <code>{sig}</code>
                    <span className={d.who} data-who={who}>
                      {who}
                    </span>
                  </dt>
                  <dd>{what}</dd>
                </div>
              ))}
            </dl>
            <p>Caps written in code: 20 USDG per wallet per hour, 100 USDG for everyone per hour, settle at most 3 hours late.</p>
          </section>

          <section id="limits">
            <h2>Limits and honesty</h2>
            <ul>
              <li>Prompts and files pass through Duvenmar and the model provider (OpenRouter); web search queries go to Brave Search. This is not private AI.</li>
              <li>Answers can be wrong. Nothing here is investment advice. Coin answers are facts, risk flags and sources only.</li>
              <li>Per-wallet usage per hour is public in settle data.</li>
              <li>USDG can be frozen by its issuer.</li>
              <li>The contracts have had two internal review rounds and an internal security check, but no external audit yet.</li>
            </ul>
          </section>
        </article>
      </div>
    </Shell>
  );
}
