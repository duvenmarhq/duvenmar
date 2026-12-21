import { Shell } from "@/components/page/Shell";
import { Legal } from "@/components/page/Legal";
import { loadPage, pageMeta } from "@/lib/page";

export const generateMetadata = ({ params }: PageProps<"/[lang]/privacy">) => pageMeta(params, "privacy", "/privacy");

export default async function Privacy({ params }: PageProps<"/[lang]/privacy">) {
  const { lang, t } = await loadPage(params);
  const p = t.pg.privacy;
  return (
    <Shell lang={lang} t={t} no="L" kicker={p.kicker} title={p.title} lede={p.lede}>
      <Legal updated="2026-12-22">
        <h3>What we keep</h3>
        <p>Your wallet address, your task records (task text, steps, tokens, prices, time) and files you upload. Files are deleted automatically after 7 days.</p>
        <h3>What leaves our servers</h3>
        <p>Prompts and files are sent to the model and search providers needed to run your task. This is not private AI.</p>
        <h3>What is public on chain</h3>
        <p>Hourly Merkle roots, hourly totals and each wallet&apos;s charge per hour. Anyone can see how much a wallet spent in a given hour.</p>
        <h3>What we never ask for</h3>
        <p>No email, no card, no seed phrase, no private key. Preferences such as language, theme and time zone are stored in cookies on your device only.</p>
        <h3>Analytics</h3>
        <p>No third-party trackers. Public usage numbers are computed from on-chain settle events.</p>
      </Legal>
    </Shell>
  );
}
