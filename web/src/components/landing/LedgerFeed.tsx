"use client";

import type { Dictionary } from "@/i18n/dictionaries";
import { useBlock } from "@/components/hero/useBlock";
import { useNow } from "@/lib/hooks";
import s from "./Landing.module.css";

/** Last hourly slots. Pre-launch: no settles exist yet, so we say so instead of inventing numbers. */
export function LedgerFeed({ t }: { t: Dictionary["land"]["feed"] }) {
  const block = useBlock();
  const now = useNow();
  const pad = (n: number) => String(n).padStart(2, "0");
  const slotLabel = (k: number) => {
    if (!now) return "----------- --:00";
    const d = new Date(now.getTime() - k * 3600_000);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:00`;
  };
  const left = now ? 3600 - (now.getUTCMinutes() * 60 + now.getUTCSeconds()) : 0;
  return (
    <div className={s.feed}>
      <div className={s.feedTop}>
        <span className="mono">
          {t.now} · <span className="num" style={{ color: "var(--fg)" }}>{block ? `#${block.toLocaleString("en-US")}` : "…"}</span>
        </span>
        <span className="mono num">
          {pad(Math.floor(left / 60))}:{pad(left % 60)}
        </span>
      </div>
      <div className={s.table} role="table">
        <div className={`${s.row} ${s.headRow}`} role="row">
          {t.cols.map((c) => (
            <span key={c} role="columnheader">
              {c}
            </span>
          ))}
        </div>
        <div className={s.row} role="row" data-on>
          <span role="cell" className="num">
            {slotLabel(0)}
          </span>
          <span role="cell" className="num">·</span>
          <span role="cell" className="num">·</span>
          <span role="cell" className="num">·</span>
          <span role="cell">
            <i className={s.dot} data-open /> {t.pending}
          </span>
        </div>
        {/* One worked row, labelled as an example, so the columns read before real slots exist. */}
        <div className={`${s.row} ${s.exRow}`} role="row" data-on>
          <span role="cell" className="num">
            <em className={s.exTag}>{t.example}</em>
            {slotLabel(1)}
          </span>
          <span role="cell" className="num">42</span>
          <span role="cell" className="num">$0.3184</span>
          <span role="cell" className="num">0x9c1e…4a7d</span>
          <span role="cell">
            <i className={s.dot} /> {t.example}
          </span>
        </div>
        <p className={s.feedNote}>{t.exampleNote}</p>
      </div>
    </div>
  );
}
