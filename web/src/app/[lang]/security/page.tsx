import { Shell, Block } from "@/components/page/Shell";
import { loadPage, pageMeta } from "@/lib/page";
import u from "@/components/page/ui.module.css";

export const generateMetadata = ({ params }: PageProps<"/[lang]/security">) => pageMeta(params, "security", "/security");

export default async function Security({ params }: PageProps<"/[lang]/security">) {
  const { lang, t } = await loadPage(params);
  const p = t.pg.security;
  return (
    <Shell lang={lang} t={t} tone="proof" no="X" kicker={p.kicker} title={p.title} lede={p.lede}>
      <Block no="01" title="What protects you">
        <ul className={u.prose} lang="en">
          <li>Your USDG sits in the Vault contract. It can be withdrawn on chain after a 3-hour delay, without our servers.</li>
          <li>Charges are capped in code: 20 USDG per wallet per hour and 100 USDG for everyone per hour.</li>
          <li>Hours older than 3 hours can no longer be settled, and a withdrawal that has matured cannot be charged.</li>
          <li>No proxy and no upgrade path. Ownership cannot be renounced, so a compromised keeper can always be replaced.</li>
          <li>Every charge is committed hourly as a Merkle root anyone can check.</li>
        </ul>
      </Block>
      <Block no="02" title="What does not">
        <ul className={u.prose} lang="en">
          <li>The keeper is trusted within its caps. The worst case is shown on the proof page.</li>
          <li>Prompts and files pass through our servers and model providers.</li>
          <li>USDG is issued by a third party that can freeze balances.</li>
          <li>There is no external audit yet.</li>
        </ul>
      </Block>
      <Block no="03" title="Reporting a problem">
        <div className={u.prose} lang="en">
          <p>
            Found a vulnerability? Please do not exploit it or share it publicly. Send a private report through{" "}
            <a href="https://github.com/duvenmarhq/duvenmar/security/advisories/new" target="_blank" rel="noopener noreferrer">
              GitHub ↗
            </a>
            .
          </p>
          <p>
            <strong>We will never ask for your seed phrase or private key</strong>, in any channel, for any reason.
          </p>
        </div>
      </Block>
    </Shell>
  );
}
