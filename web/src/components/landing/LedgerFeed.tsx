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
  const rows = Array.from({ length: 6 }, (_, k) => {
    if (!now) return { label: `--:${k}`, open: k === 0 };
    const d = new Date(now.getTime() - k * 3600_000);
    return { label: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:00`, open: k === 0 };
  });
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
        {rows.map((r) => (
          <div key={r.label} className={s.row} role="row" data-on>
            <span role="cell" className="num">
              {r.label}
            </span>
            <span role="cell" className="num">—</span>
            <span role="cell" className="num">—</span>
            <span role="cell" className="num">—</span>
            <span role="cell">
              <i className={s.dot} data-open={r.open} /> {r.open ? t.open : t.pending}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
