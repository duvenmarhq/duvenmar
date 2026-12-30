import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Shell, Block } from "@/components/page/Shell";
import { loadPage } from "@/lib/page";
import { getReport, type Report } from "@/lib/server/report";
import { splitAnswer } from "@/lib/answer";
import { EXPLORER, SITE_URL } from "@/lib/site";
import u from "@/components/page/ui.module.css";
import s from "./report.module.css";

// Rendered per request: an owner can take a report back at any moment.
export const instant = false;

const load = cache(getReport);
const split = (r: Report) => splitAnswer(r.answer, r.text, r.sources, r.found);
const clip = (x: string, n: number) => (x.length > n ? `${x.slice(0, n - 1).trimEnd()}…` : x);
const usd = (n: number) => `$${n.toFixed(5)}`;
const hour = (slot: number) => `${new Date(slot * 3_600_000).toISOString().slice(0, 16).replace("T", " ")} UTC`;

export async function generateMetadata({ params }: PageProps<"/[lang]/report/[id]">): Promise<Metadata> {
  const { id } = await params;
  const { lang, t } = await loadPage(params);
  const r = await load(id);
  const ok = typeof r !== "string";
  const title = ok ? clip(r.text, 70) : t.pg.report.kicker;
  const description = ok ? clip(split(r).body.replace(/\s+/g, " "), 180) : t.pg.report.note;
  return {
    title,
    description,
    // Written by users, not by us: reachable by link, never in search results.
    robots: { index: false, follow: false },
    alternates: { canonical: `/${lang}/report/${id}` },
    openGraph: { siteName: "Duvenmar", type: "article", url: `${SITE_URL}/${lang}/report/${id}`, title, description, images: [{ url: "/og.jpg", width: 1200, height: 630 }] },
  };
}

export default async function ReportPage({ params }: PageProps<"/[lang]/report/[id]">) {
  const { id } = await params;
  const { lang, t } = await loadPage(params);
  const p = t.pg.report;
  const g = t.app.agent;
  const r = await load(id);
  if (r === "missing") notFound();
  if (r === "offline") {
    return (
      <Shell lang={lang} t={t} tone="proof" no="S" kicker={p.kicker} title={g.offline} compact>
        {null}
      </Shell>
    );
  }
  const stat = (x: string) => (x === "settled" ? t.app.rec.settled : x === "closed" ? t.app.rec.closed : x === "open" ? t.app.rec.open : x);
  const { body, sources } = split(r);
  const srcLabel = { read: g.srcRead, found: g.srcFound, cited: g.srcCited };
  const long = r.text.length > 140;
  return (
    <Shell lang={lang} t={t} tone="proof" no="S" kicker={`${p.kicker} · ${r.tier} · ${r.date}`} title={clip(r.text, 140)} lede={p.note} compact>
      {long && (
        <Block title={p.question}>
          <p className={s.text}>{r.text}</p>
        </Block>
      )}
      <Block no="01" title={g.answer}>
        <p className={s.text}>{body}</p>
        {sources.length > 0 && (
          <>
            <h3 className={s.label}>{g.sources}</h3>
            <ul className={s.sources}>
              {sources.map(({ url, state }) => (
                <li key={url}>
                  {state === "cited" ? (
                    <span>{clip(url.replace(/^https?:\/\//, ""), 90)}</span>
                  ) : (
                    <a href={url} target="_blank" rel="noopener noreferrer nofollow ugc">
                      {clip(url.replace(/^https?:\/\//, ""), 90)} ↗
                    </a>
                  )}
                  <small data-state={state}>{srcLabel[state]}</small>
                </li>
              ))}
            </ul>
          </>
        )}
      </Block>
      <Block no="02" title={p.cost}>
        <ol className={s.steps}>
          {r.steps.map((x) => (
            <li key={x.n}>
              <span className="num">{String(x.n).padStart(2, "0")}</span>
              <span className={s.name}>
                {x.name}
                <small>
                  {x.kind}
                  {x.tokens ? ` · ${x.tokens.toLocaleString("en-US")} ${g.tokens}` : ""}
                  {x.host ? ` · ${x.host}` : ""}
                  {x.failed && <em> · {x.name === "web_read" ? p.unopened : g.failed}</em>}
                </small>
              </span>
              <span className={`num ${s.paid}`}>
                {x.paid ? usd(x.paid / 1e6) : g.free}
                {x.provider > 0 && (
                  <small>
                    {g.provider} {usd(x.provider)}
                  </small>
                )}
              </span>
            </li>
          ))}
        </ol>
        <p className={s.total}>
          <span>{g.total}</span>
          <b className="num">{usd(r.spent / 1e6)}</b>
        </p>
      </Block>
      <Block no="03" title={p.proof}>
        <p className={u.prose}>{p.proofBody}</p>
        {r.hours.map((h) => (
          <dl key={h.slot} className={`${u.kv} ${s.hour}`}>
            <div>
              <dt>{hour(h.slot)}</dt>
              <dd>{stat(h.status)}</dd>
            </div>
            <div>
              <dt>{t.app.rec.root}</dt>
              <dd>{h.root ?? p.pending}</dd>
            </div>
            {h.tx && (
              <div>
                <dt>{p.tx}</dt>
                <dd>
                  <a className={u.line} href={`${EXPLORER}/tx/${h.tx}`} target="_blank" rel="noopener noreferrer">
                    {h.tx.slice(0, 10)}…{h.tx.slice(-8)} ↗
                  </a>
                </dd>
              </div>
            )}
          </dl>
        ))}
        <p className={s.links}>
          <a className={u.ghost} href={`/api/reports/${r.id}`} target="_blank" rel="noopener nofollow">
            {p.json}
          </a>
          <Link className={u.btn} href={`/${lang}/app`}>
            {p.cta}
          </Link>
        </p>
      </Block>
    </Shell>
  );
}
