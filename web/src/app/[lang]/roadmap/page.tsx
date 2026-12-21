import { Shell, Block } from "@/components/page/Shell";
import { loadPage, pageMeta } from "@/lib/page";
import u from "@/components/page/ui.module.css";
import r from "./roadmap.module.css";

export const generateMetadata = ({ params }: PageProps<"/[lang]/roadmap">) => pageMeta(params, "roadmap", "/roadmap");

const LOG: [string, string, string][] = [
  ["2026-12-22", "Web", "Landing with nine sections, living fog per section, four languages. Proof, analytics, status, docs pages."],
  ["2026-12-21", "Brand", "Mascot Lot locked. Brand kit v1, logo set, master render, eight poses, hero video."],
  ["2026-12-21", "Contracts", "DuvenVault final: hourly roots, caps, 3-hour withdraw delay. 35 tests, 65,536-call invariant run, fork test on 4663."],
  ["2026-12-21", "Reviews", "Review round 2: no high or medium findings. Focused security audit: no new findings."],
  ["2026-12-21", "Architecture", "Architecture v4 approved: agent-only model access, 8% margin, CREDIT as usage."],
];

export default async function Roadmap({ params }: PageProps<"/[lang]/roadmap">) {
  const { lang, t } = await loadPage(params);
  const p = t.pg.roadmap;
  const items = t.land.road.items;
  return (
    <Shell lang={lang} t={t} tone="night" no="R" kicker={p.kicker} title={p.title} lede={p.lede} lot="lot-p6-inspect">
      <ol className={r.phases}>
        {items.map(([when, what], i) => (
          <li key={when} data-now={i === 0}>
            <i aria-hidden />
            <span className="mono">{String(i + 1).padStart(2, "0")}</span>
            <h2>{when}</h2>
            <p>{what}</p>
          </li>
        ))}
      </ol>
      <Block no="—" title={p.changelog}>
        <div>
          {LOG.map(([date, area, text]) => (
            <div key={date + area} className={`${u.row} ${r.log}`}>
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
