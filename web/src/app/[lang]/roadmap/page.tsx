import { Shell, Block } from "@/components/page/Shell";
import { loadPage, pageMeta } from "@/lib/page";
import u from "@/components/page/ui.module.css";
import r from "./roadmap.module.css";

export const generateMetadata = ({ params }: PageProps<"/[lang]/roadmap">) => pageMeta(params, "roadmap", "/roadmap");

// Milestones only, newest first. Small fixes and polish are left out.
const LOG: [string, string, string][] = [
  ["2026-12-30", "Proof", "Check a record, or your whole export, against the chain in your browser."],
  ["2026-12-30", "Agent", "Attach TXT, MD, CSV or JSON files to a task."],
  ["2026-12-30", "Web", "Reports open with the answer and mark each source as read or search result only."],
  ["2026-12-30", "Balance", "Deposit and withdraw USDG from the app. The Vault takes USDG only."],
  ["2026-12-30", "Security", "Page reader and task limits hardened after an internal review. Content Security Policy on every page."],
  ["2026-12-24", "Agent", "Public reports: share a finished task with its answer, steps, costs and hourly proof."],
  ["2026-12-22", "Launch", "duvenmar.com live, with live models, web search and the hourly keeper."],
  ["2026-12-22", "Contracts", "DuvenVault live on Robinhood Chain mainnet, caps 20 and 100 USDG per hour."],
  ["2026-12-22", "Agent", "Web search through Brave Search, priced as its own step."],
  ["2026-12-22", "Web", "Redesign of the landing, proof and docs: plumb-line transitions, ledger chain, Merkle path."],
  ["2026-12-22", "Keeper", "Hourly settlement on chain, fee sweep, hourly caps held in the gateway."],
  ["2026-12-22", "Code", "Source code public under the MIT license, with a security policy."],
  ["2026-12-22", "Agent", "Agent gateway: wallet sign-in, three tiers, priced steps, hourly Merkle roots."],
  ["2026-12-22", "Web", "Landing in four languages, app dashboard, proof, analytics, status and docs pages."],
  ["2026-12-21", "Brand", "Mascot Lot locked. Brand kit, logo set, eight poses, hero film."],
  ["2026-12-21", "Contracts", "DuvenVault final: hourly roots, caps, 3-hour withdraw delay. 35 tests, invariant run, fork test on 4663."],
  ["2026-12-21", "Reviews", "Review round 2 with no high or medium findings, then an internal security check."],
  ["2026-12-21", "Architecture", "Architecture v4 approved: agent-only model access, 8% margin, CREDIT as usage."],
];

export default async function Roadmap({ params }: PageProps<"/[lang]/roadmap">) {
  const { lang, t } = await loadPage(params);
  const p = t.pg.roadmap;
  type St = "done" | "now" | "next" | "later";
  // An item is plain text (it takes its phase's state) or [text, state] when it is ahead of its phase.
  const phases = (p.phases as [string, St, (string | [string, St])[]][]).map(
    ([name, st, items]) => [name, st, items.map((it) => (typeof it === "string" ? [it, st] : it))] as [string, St, [string, St][]],
  );
  const all = phases.flatMap(([, , items]) => items.map(([, s]) => s));
  const done = all.filter((st) => st === "done").length;
  return (
    <Shell lang={lang} t={t} tone="night" no="R" kicker={p.kicker} title={p.title} lede={p.lede} lot="lot-p6-inspect">
      <div className={r.meter} style={{ "--pct": done / all.length } as React.CSSProperties}>
        <p className={r.meterNum}>
          <span className="num">{done}</span>
          <span className={r.meterOf}>
            {p.of} {all.length} {p.progress}
          </span>
        </p>
        <div className={r.track} aria-hidden>
          {all.map((st, i) => (
            <i key={i} data-st={st} />
          ))}
        </div>
      </div>

      <ol className={r.timeline}>
        {phases.map(([name, st, items], i) => (
          <li key={name} className={r.phase} data-st={st}>
            <div className={r.head}>
              <span className={`mono ${r.no}`}>{String(i + 1).padStart(2, "0")}</span>
              <h2>{name}</h2>
              <span className={r.pill} data-st={st}>
                {p.state[st]}
              </span>
            </div>
            <i className={r.bob} aria-hidden />
            <ul className={r.items}>
              {items.map(([it, ist]) => (
                <li key={it} data-st={ist}>
                  <span className={r.mark} aria-hidden />
                  {it}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>

      <Block no="·" title={p.changelog}>
        <div>
          {LOG.map(([date, area, text]) => (
            <div key={date + area + text} className={`${u.row} ${r.log}`}>
              <span className="num mono">{date}</span>
              <span className="mono" style={{ color: "var(--accent)" }}>
                {area}
              </span>
              <span lang="en" style={{ color: "var(--fg-2)" }}>
                {text}
              </span>
            </div>
          ))}
        </div>
      </Block>
    </Shell>
  );
}
