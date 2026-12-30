"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { gw, usd, type Rec } from "@/lib/gateway";
import { useSession } from "@/lib/wallet/Session";
import { EXPLORER } from "@/lib/chain";
import { checkRecords } from "@/lib/merkle";
import u from "./ui.module.css";
import r from "./Records.module.css";

type Proof = Awaited<ReturnType<typeof gw.proof>>;

function download(name: string, text: string, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function Records({ lang, t }: { lang: Locale; t: Dictionary }) {
  const g = t.app.rec;
  const ss = useSession();
  const [recs, setRecs] = useState<Rec[] | null>(null);
  const [check, setCheck] = useState<"idle" | "busy" | "ok" | "changed" | "waiting" | "offline">("idle");
  const [open, setOpen] = useState<{ rec: Rec; proof: Proof | null } | null>(null);

  useEffect(() => {
    if (!ss.signedIn) return;
    gw.records()
      .then((x) => setRecs(x.records))
      .catch(() => setRecs([]));
  }, [ss.signedIn]);

  const list = ss.signedIn ? (recs ?? []) : [];
  // Paid per UTC hour over the last 24 hours.
  const now = Math.floor((list[0]?.ts ?? 0) / 3_600_000) || 0;
  const hours = Array.from({ length: 24 }, (_, i) => list.filter((x) => x.slot === now - 23 + i).reduce((s, x) => s + Number(x.paid), 0));
  const peak = Math.max(1, ...hours);
  const stat = (s: string) => (s === "settled" ? g.settled : s === "closed" ? g.closed : g.open);
  const strip = (x: Rec) => Object.fromEntries(Object.entries(x).filter(([k]) => k !== "slotStatus"));

  return (
    <>
      <div className={u.head}>
        <h1 className={u.h1}>{g.title}</h1>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            className={u.ghost}
            disabled={!list.length}
            onClick={() =>
              download(
                "duvenmar-records.csv",
                ["id,task,slot,kind,name,tokensIn,tokensOut,providerCost,paidMicro,ts,prevHash", ...list.map((x) => [x.id, x.task, x.slot, x.kind, x.name, x.tokensIn, x.tokensOut, x.providerCost, x.paid, new Date(x.ts).toISOString(), x.prevHash].join(","))].join("\n"),
                "text/csv",
              )
            }
          >
            {g.exportCsv}
          </button>
          <button className={u.ghost} disabled={!list.length} onClick={() => download("duvenmar-records.json", JSON.stringify(list.map(strip), null, 2), "application/json")}>
            {g.export}
          </button>
        </div>
      </div>
      <div className={u.stack}>
        <section className={u.card}>
          <div className={u.cardH}>
            <span>{g.usage}</span>
            <span className="num">24h · UTC</span>
          </div>
          <svg viewBox="0 0 480 80" width="100%" height="80" role="img" aria-label={g.usage}>
            {hours.map((v, i) => {
              const h = v ? Math.max(4, (v / peak) * 70) : 2;
              return <rect key={i} x={i * 20 + 2} y={76 - h} width={14} height={h} rx={2} fill={v ? "var(--accent)" : "var(--line-strong)"} />;
            })}
          </svg>
        </section>
        <section className={u.card}>
          {list.length ? (
            <div className={u.scroll}>
              <table className={u.table}>
                <thead>
                  <tr>
                    {g.cols.map((c) => (
                      <th key={c}>{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {list.map((x) => (
                    <tr key={x.id}>
                      <td className="num">{new Date(x.ts).toISOString().slice(5, 16).replace("T", " ")}</td>
                      <td className="num">{x.task.slice(0, 8)}</td>
                      <td>
                        {x.kind} <span className={u.mut}>· {x.name}</span>
                      </td>
                      <td className="num">{(x.tokensIn + x.tokensOut).toLocaleString("en-US")}</td>
                      <td className="num">${Number(x.providerCost).toFixed(5)}</td>
                      <td className="num">{usd(Number(x.paid), 5)}</td>
                      <td>
                        <button
                          className={r.proofBtn}
                          onClick={async () => {
                            setCheck("idle");
                            setOpen({ rec: x, proof: await gw.proof(x.id).catch(() => null) });
                          }}
                          data-s={x.slotStatus}
                        >
                          {stat(x.slotStatus)}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className={u.empty}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/img/lot-p5-peek.webp" alt="" width={240} height={240} />
              <p className={u.mut}>{g.empty}</p>
              <Link className={u.ghost} href={`/${lang}/proof`}>
                {g.verify} →
              </Link>
            </div>
          )}
        </section>
      </div>

      {open && (
        <div className={r.panel} role="dialog" aria-label={g.proof}>
          <div className={u.cardH}>
            <span>{g.proof}</span>
            <button className={u.ghost} onClick={() => setOpen(null)}>
              {g.close}
            </button>
          </div>
          <pre className={r.pre}>{JSON.stringify(strip(open.rec), null, 2)}</pre>
          <dl className={r.kv}>
            <div>
              <dt>{g.leaf}</dt>
              <dd className="num">{open.proof?.leaf ?? "·"}</dd>
            </div>
            <div>
              <dt>{g.root}</dt>
              <dd className="num">{open.proof?.root ?? g.open}</dd>
            </div>
            <div>
              <dt>{g.path}</dt>
              <dd className="num">{open.proof?.proof ? `${open.proof.proof.length} × keccak256` : "·"}</dd>
            </div>
            {open.proof?.tx && (
              <div>
                <dt>Tx</dt>
                <dd className="num">
                  <a href={`${EXPLORER}/tx/${open.proof.tx}`} target="_blank" rel="noopener noreferrer">
                    {open.proof.tx.slice(0, 12)}… ↗
                  </a>
                </dd>
              </div>
            )}
          </dl>
          <div className={r.check}>
            <button
              className={u.btn}
              disabled={check === "busy"}
              onClick={async () => {
                setCheck("busy");
                setCheck(
                  await checkRecords([strip(open.rec)])
                    .then((c) => (c.waiting ? "waiting" : c.ok ? "ok" : "changed") as "waiting" | "ok" | "changed")
                    .catch(() => "offline" as const),
                );
              }}
            >
              {check === "busy" ? g.checkBusy : g.checkBtn}
            </button>
            <p role="status" data-s={check}>
              {check === "ok" ? g.checkOk : check === "changed" ? g.checkBad : check === "waiting" ? g.checkWait : check === "offline" ? g.checkOff : null}
            </p>
          </div>
          <Link className={u.mut} href={`/${lang}/docs#records`}>
            {g.verify} →
          </Link>
        </div>
      )}
    </>
  );
}
