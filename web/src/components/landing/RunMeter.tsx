"use client";

import { useEffect, useRef, useState } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import { useReducedMotion } from "@/lib/hooks";
import s from "./Landing.module.css";

const LIST = [0.0021, 0, 0.005, 0.0061, 0.0083];
const MARGIN = 1.08;
const fmt = (n: number) => (n === 0 ? "$0.0000" : `$${n.toFixed(4)}`);

/** Example run: steps tick in one by one when the panel enters view; total counts up. */
export function RunMeter({ t }: { t: Dictionary["land"]["run"] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [ticked, setShown] = useState(0);
  const reduce = useReducedMotion();
  const shown = reduce ? LIST.length : ticked;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce) return;
    let id: ReturnType<typeof setInterval> | undefined;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && !id) {
          id = setInterval(() => setShown((n) => (n >= LIST.length ? n : n + 1)), 650);
          io.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      if (id) clearInterval(id);
    };
  }, [reduce]);
  const total = LIST.slice(0, shown).reduce((a, b) => a + b * MARGIN, 0);
  const pct = Math.min(100, (total / 0.25) * 100);

  return (
    <div ref={ref} className={s.meter}>
      <div className={s.meterHead}>
        <p className={s.task}>“{t.task}”</p>
        <div className={s.chips}>
          <span>{t.tier}</span>
          <span>{t.cap}</span>
        </div>
      </div>
      <div className={s.table} role="table">
        <div className={`${s.row} ${s.headRow}`} role="row">
          {t.cols.map((c) => (
            <span key={c} role="columnheader">
              {c}
            </span>
          ))}
        </div>
        {t.steps.map(([name, tool, tok], i) => (
          <div key={name} className={s.row} role="row" data-on={i < shown}>
            <span role="cell">
              <em className="num">{String(i + 1).padStart(2, "0")}</em> {name}
            </span>
            <span role="cell">{tool}</span>
            <span role="cell" className="num">
              {tok}
            </span>
            <span role="cell" className="num">
              {fmt(LIST[i])}
            </span>
            <span role="cell" className={`num ${s.paid}`}>
              {fmt(LIST[i] * MARGIN)}
            </span>
          </div>
        ))}
      </div>
      <div className={s.meterFoot}>
        <div className={s.capBar} aria-hidden>
          <i style={{ width: `${pct}%` }} />
        </div>
        <p>
          <span className="mono">{t.total}</span>
          <b className="num">{fmt(total)}</b>
        </p>
      </div>
      <p className={s.note}>{t.note}</p>
    </div>
  );
}
