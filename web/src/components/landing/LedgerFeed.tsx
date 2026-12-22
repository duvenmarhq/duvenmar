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
      </div>
      <SlotChain t={t.chain} label={slotLabel} example={t.example} />
    </div>
  );
}

/* Worked example of how slots chain: every root carries the previous one. Numbers are illustrative. */
const CHAIN = [
  { k: 1, steps: 42, paid: "$0.3184", root: "0x9c1e…4a7d", prev: "0x51b0…e2c9" },
  { k: 2, steps: 0 },
  { k: 3, steps: 17, paid: "$0.0912", root: "0x51b0…e2c9", prev: "0xd47a…08f3" },
  { k: 4, steps: 66, paid: "$0.5530", root: "0xd47a…08f3", prev: "0x2f6c…b915" },
] as const;

function SlotChain({ t, label, example }: { t: Dictionary["land"]["feed"]["chain"]; label: (k: number) => string; example: string }) {
  return (
    <div className={s.chain} aria-label={t.title} role="group">
      <div className={s.chainTop}>
        <span className="mono">{t.title}</span>
        <em className={s.exTag}>{example}</em>
      </div>
      <ol className={s.chainList}>
        {CHAIN.map((c) => (
          <li key={c.k} className={s.node} data-empty={c.steps === 0 || undefined}>
            <i className={s.bobDot} aria-hidden />
            <span className={`num ${s.nodeSlot}`}>{label(c.k).slice(-5)}</span>
            {"root" in c ? (
              <>
                <span className={`num ${s.nodeRoot}`}>{c.root}</span>
                <span className={`num ${s.nodeMeta}`}>
                  {c.steps} {t.steps} · {c.paid}
                </span>
                <span className={`num ${s.nodePrev}`}>
                  {t.prev} <b>{c.prev}</b>
                </span>
              </>
            ) : (
              <span className={s.nodeSkip}>{t.skipped}</span>
            )}
          </li>
        ))}
      </ol>
      <p className={s.feedNote}>{t.note}</p>
    </div>
  );
}
