import { Shell } from "@/components/page/Shell";
import { Legal } from "@/components/page/Legal";
import { loadPage, pageMeta } from "@/lib/page";

export const generateMetadata = ({ params }: PageProps<"/[lang]/terms">) => pageMeta(params, "terms", "/terms");

export default async function Terms({ params }: PageProps<"/[lang]/terms">) {
  const { lang, t } = await loadPage(params);
  const p = t.pg.terms;
  return (
    <Shell lang={lang} t={t} no="L" kicker={p.kicker} title={p.title} lede={p.lede}>
      <Legal updated="2026-12-22">
        <h2>1. The service</h2>
        <p>Duvenmar runs AI research tasks on your instruction and charges per step from a prepaid USDG balance held in a smart contract on Robinhood Chain.</p>
        <h2>2. Not advice</h2>
        <p>Answers can be wrong or incomplete. Nothing produced by Duvenmar is financial, investment, legal or tax advice. Answers about tokens contain facts, risk flags and sources only.</p>
        <h2>3. Your balance</h2>
        <p>Unspent balance remains withdrawable through the contract after a 3-hour delay. Charges for work you already ran may settle during that delay.</p>
        <h2>4. Fair use</h2>
        <p>Do not use the agent for unlawful activity, to attack systems, or to process data you have no right to share. We may refuse tasks that do.</p>
        <h2>5. Third parties</h2>
        <p>Tasks use third-party model and search providers. USDG is issued by a third party and may be frozen by its issuer.</p>
        <h2>6. Risk</h2>
        <p>Smart contracts and blockchains carry risk. The contracts have not had an external audit. Use only funds you can afford to lose.</p>
      </Legal>
    </Shell>
  );
}
