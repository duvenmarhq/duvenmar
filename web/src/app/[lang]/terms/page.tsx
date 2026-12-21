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
        <h3>1. The service</h3>
        <p>Duvenmar runs AI research tasks on your instruction and charges per step from a prepaid USDG balance held in a smart contract on Robinhood Chain.</p>
        <h3>2. Not advice</h3>
        <p>Answers can be wrong or incomplete. Nothing produced by Duvenmar is financial, investment, legal or tax advice. Answers about tokens contain facts, risk flags and sources only.</p>
        <h3>3. Your balance</h3>
        <p>Unspent balance remains withdrawable through the contract after a 3-hour delay. Charges for work you already ran may settle during that delay.</p>
        <h3>4. Fair use</h3>
        <p>Do not use the agent for unlawful activity, to attack systems, or to process data you have no right to share. We may refuse tasks that do.</p>
        <h3>5. Third parties</h3>
        <p>Tasks use third-party model and search providers. USDG is issued by a third party and may be frozen by its issuer.</p>
        <h3>6. Risk</h3>
        <p>Smart contracts and blockchains carry risk. The contracts have not had an external audit. Use only funds you can afford to lose.</p>
      </Legal>
    </Shell>
  );
}
