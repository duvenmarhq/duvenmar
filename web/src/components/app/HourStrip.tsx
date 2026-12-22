"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import h from "./HourStrip.module.css";

const HOUR = 3_600_000;
const pad = (n: number) => String(n).padStart(2, "0");

/** The hour you are spending in: when it seals, and the caps that hold for it. */
export function HourStrip({ lang, t }: { lang: Locale; t: Dictionary["app"]["agent"]["hour"] }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);

  const start = now === null ? null : Math.floor(now / HOUR) * HOUR;
  const left = now === null || start === null ? null : start + HOUR - now;
  const pct = left === null ? 0 : 100 - (left / HOUR) * 100;
  const hh = (ms: number) => pad(new Date(ms).getUTCHours());
  const slot = start === null ? "--:00 → --:00" : `${hh(start)}:00 → ${hh(start + HOUR)}:00`;
  const sealIn = left === null ? "--:--" : `${pad(Math.floor(left / 60000))}:${pad(Math.floor((left % 60000) / 1000))}`;

  return (
    <section className={h.strip} aria-label={t.title}>
      <div className={h.top}>
        <span className={h.label}>{t.title}</span>
        <span className="num">{slot} UTC</span>
      </div>
      <div className={h.track} aria-hidden>
        <i className={h.fill} style={{ width: `${pct}%` }} />
        <i className={h.bob} style={{ left: `${pct}%` }} />
        {[25, 50, 75].map((q) => (
          <i key={q} className={h.tick} style={{ left: `${q}%` }} />
        ))}
      </div>
      <dl className={h.facts}>
        <div>
          <dt>{t.sealIn}</dt>
          <dd className="num">
            {sealIn}
          </dd>
        </div>
        <div>
          <dt>{t.perWallet}</dt>
          <dd className="num">$20.00</dd>
        </div>
        <div>
          <dt>{t.perHour}</dt>
          <dd className="num">$100.00</dd>
        </div>
        <div>
          <dt>{t.late}</dt>
          <dd className="num">3 h</dd>
        </div>
      </dl>
      <p className={h.note}>
        {t.note}{" "}
        <Link href={`/${lang}/proof`} className={h.link}>
          {t.proof} <span aria-hidden>→</span>
        </Link>
      </p>
    </section>
  );
}
