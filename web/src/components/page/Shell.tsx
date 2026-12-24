import type { ReactNode } from "react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { Motion } from "@/components/landing/Motion";
import { Chrome } from "@/components/site/Chrome";
import { Footer } from "@/components/site/Footer";
import { LotMark } from "@/components/site/LotMark";
import s from "./Page.module.css";

type Tone = "hero" | "brass" | "night" | "proof" | "ember" | "ink";

/** Every sub-page: living fog in one tone, floating chrome, giant head, footer. Always dark like the landing. */
export function Shell({
  lang,
  t,
  tone = "ink",
  no,
  kicker,
  title,
  lede,
  lot,
  compact,
  children,
}: {
  lang: Locale;
  t: Dictionary;
  tone?: Tone;
  no: string;
  kicker: string;
  title: string;
  lede?: string;
  lot?: string;
  /** Smaller head for long, user-written titles. */
  compact?: boolean;
  children: ReactNode;
}) {
  return (
    <div data-theme="dark">
      <Motion />
      <Chrome lang={lang} t={t} />
      <main id="main" className={s.main} data-tone={tone}>
        <header className={s.head} data-compact={compact || undefined}>
          <div>
            <p className={s.kick}>
              <span className={s.kickMark} data-no={no} aria-hidden>
                <LotMark size={16} />
              </span>
              <i aria-hidden />
              {kicker}
            </p>
            <h1 className={s.h1} data-reveal>
              {title}
            </h1>
            {lede && (
              <p className={s.lede} data-reveal data-delay="0.1">
                {lede}
              </p>
            )}
          </div>
          {lot && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className={s.lot} src={`/img/${lot}.webp`} alt="" aria-hidden width={504} height={504} />
          )}
        </header>
        {children}
      </main>
      <Footer lang={lang} t={t} minimal />
    </div>
  );
}

export function Block({ title, no, children, id }: { title: string; no?: string; children: ReactNode; id?: string }) {
  return (
    <section className={s.block} id={id}>
      <h2 className={s.h2}>
        {no && (
          <span className={`num ${s.mark}`}>
            {no}
            <i className={s.plumb} aria-hidden />
          </span>
        )}
        {title}
      </h2>
      <div>{children}</div>
    </section>
  );
}
