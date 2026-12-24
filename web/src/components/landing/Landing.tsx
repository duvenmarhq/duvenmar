import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { RunMeter } from "./RunMeter";
import { LedgerFeed } from "./LedgerFeed";
import { Clocks } from "./Clocks";
import s from "./Landing.module.css";

function Head({ no, kicker, title }: { no: string; kicker: string; title: string }) {
  return (
    <header className={s.head}>
      <p className={s.kick}>
        <span className="num">{no}</span>
        <i aria-hidden />
        {kicker}
      </p>
      <h2 className={s.h2} data-reveal>
        {title}
      </h2>
    </header>
  );
}

export function Landing({ lang, t }: { lang: Locale; t: Dictionary }) {
  const L = t.land;
  return (
    <>
      <section id="product" className={s.section} data-tone="brass">
        <div className={s.split}>
          <div>
            <Head {...L.run} />
            <p className={s.body} data-reveal data-delay="0.1">
              {L.run.body}
            </p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className={s.lotSide} src="/img/lot-p4-point.webp" alt="" aria-hidden loading="lazy" width={504} height={504} />
          </div>
          <RunMeter t={L.run} />
        </div>
      </section>

      <section className={s.section} data-tone="proof">
        <div className={s.how}>
          <div className={s.howSticky}>
            <Head {...L.how} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className={s.lotHow} src="/img/lot-p3-verified.webp" alt="" aria-hidden loading="lazy" width={504} height={504} />
          </div>
          <ol className={s.steps}>
            {L.how.steps.map(([title, body], i) => (
              <li key={title} className={s.step}>
                <span className={s.stepNo}>{String(i + 1).padStart(2, "0")}</span>
                <h3 data-reveal>{title}</h3>
                <p data-reveal data-delay="0.08">
                  {body}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className={s.section} data-tone="night">
        <div className={s.split}>
          <div>
            <Head {...L.feed} />
            <p className={s.body} data-reveal data-delay="0.1">
              {L.feed.body}
            </p>
          </div>
          <LedgerFeed t={L.feed} />
        </div>
      </section>

      <section className={s.section} data-tone="hero">
        <Head {...L.tiers} />
        <div className={s.tiers} data-stagger>
          {L.tiers.items.map(([name, body, models], i) => (
            <article key={name} className={s.glass}>
              <p className="mono">0{i + 1}</p>
              <h3>{name}</h3>
              <p>{body}</p>
              <p className={s.models}>{models}</p>
            </article>
          ))}
          <article className={`${s.glass} ${s.wide}`}>
            <div>
              <p className="mono">{L.tiers.soon}</p>
              <h3>{L.tiers.overnight[0]}</h3>
            </div>
            <p>{L.tiers.overnight[1]}</p>
          </article>
        </div>
      </section>

      <section className={s.section} data-tone="proof">
        <div className={s.split}>
          <div>
            <Head {...L.diff} />
            <div className={s.signWrap}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className={s.lotSide} src="/img/lot-p7-present.webp" alt="" aria-hidden loading="lazy" width={504} height={504} />
              <span className={s.sign} aria-hidden>
                20
                <small>USDG/h</small>
              </span>
            </div>
          </div>
          <div className={s.diffCol}>
          <dl className={s.diff} data-stagger>
            {L.diff.items.map(([title, body], i) => (
              <div key={title}>
                <dt>
                  <span className="num">{String(i + 1).padStart(2, "0")}</span>
                  {title}
                </dt>
                <dd>{body}</dd>
              </div>
            ))}
          </dl>
          <ul className={s.caps} data-stagger>
            {L.diff.caps.map(([v, label]) => (
              <li key={label}>
                <b className="num">{v}</b>
                <span className="mono">{label}</span>
              </li>
            ))}
          </ul>
          </div>
        </div>
      </section>

      <section className={s.section} data-tone="brass">
        <Head {...L.token} />
        <p className={s.body} data-reveal data-delay="0.1">
          {L.token.body}
        </p>
        <div className={s.split3} data-stagger>
          {L.token.split.map(([pct, label]) => (
            <div key={label} className={s.share} style={{ flexGrow: parseInt(pct) || 1 }}>
              <b>{pct}</b>
              <span className="mono">{label}</span>
            </div>
          ))}
        </div>
        <p className={s.desk}>
          <span className="mono">{L.token.desk}</span>
          <b className="num">{L.token.deskVal}</b>
        </p>
      </section>

      <section className={s.section} data-tone="night">
        <Head {...L.road} />
        <ol className={s.road} data-stagger>
          {L.road.items.map(([when, what], i) => (
            <li key={when} data-now={i === 0}>
              <i aria-hidden />
              <p className="mono">{when}</p>
              <p>{what}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className={s.section} data-tone="ink">
        <div className={s.split}>
          <Head {...L.faq} />
          <div className={s.faq}>
            {L.faq.items.map(([q, a]) => (
              <details key={q}>
                <summary>
                  {q}
                  <i aria-hidden />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className={`${s.section} ${s.outro}`} data-tone="ember">
        <p className={s.giant} data-reveal>
          {L.footer.big}
        </p>
        <Clocks labels={L.footer.clocks} />
        <a href={`/${lang}/app?example=1`} className={s.outroCta}>
          {t.sig.cta}
          <span className={s.arrow} aria-hidden>
            →
          </span>
        </a>
      </section>
    </>
  );
}
