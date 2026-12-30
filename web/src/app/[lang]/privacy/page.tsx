import { Shell } from "@/components/page/Shell";
import { Legal } from "@/components/page/Legal";
import { loadPage, pageMeta } from "@/lib/page";

export const generateMetadata = ({ params }: PageProps<"/[lang]/privacy">) => pageMeta(params, "privacy", "/privacy");

export default async function Privacy({ params }: PageProps<"/[lang]/privacy">) {
  const { lang, t } = await loadPage(params);
  const p = t.pg.privacy;
  return (
    <Shell lang={lang} t={t} no="L" kicker={p.kicker} title={p.title} lede={p.lede}>
      <Legal updated="2026-12-24">
        <h2>What we keep</h2>
        <p>Your wallet address, your task records (task text, steps, tokens, prices, time) and files you upload. Files are deleted automatically after 7 days. If you use the free try, your IP address is kept with that task for 7 days, to allow one per day. Our web server&apos;s access logs hold IP addresses for up to 14 days.</p>
        <h2>What leaves our servers</h2>
        <p>Prompts and files are sent to the model provider (OpenRouter) needed to run your task. Web search queries the agent writes go to Brave Search; results are used for that task only, and when it ends we keep just the result links. This is not private AI.</p>
        <h2>What is public on chain</h2>
        <p>Hourly Merkle roots, hourly totals and each wallet&apos;s charge per hour. Anyone can see how much a wallet spent in a given hour.</p>
        <h2>Public reports</h2>
        <p>
          A task is private unless you publish a report of it. A report shows your question, the answer, web sources, steps, costs and the hour each step ran in. It leaves out your wallet address and file names, but anyone may
          still match the hour and the cost to a wallet&apos;s charges on chain. You can take a report down at any time; copies other people made stay out of our reach.
        </p>
        <h2>What we never ask for</h2>
        <p>No email, no card, no seed phrase, no private key. Preferences such as language, theme and time zone are stored in cookies on your device only.</p>
        <h2>Analytics</h2>
        <p>No third-party trackers. Public usage numbers are computed from on-chain settle events.</p>
      </Legal>
    </Shell>
  );
}
