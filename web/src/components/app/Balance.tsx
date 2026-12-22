"use client";

import { useState } from "react";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { useWallet } from "@/lib/wallet/WalletProvider";
import { useSession } from "@/lib/wallet/Session";
import u from "./ui.module.css";
import b from "./Balance.module.css";

const GAS_KEEP = 0.0003; // ETH kept for gas when paying with ETH and pressing Max
const parse = (v: string) => Number(v.replace(",", "."));
const fmt = (n: number | null, d: number) => (n === null ? "·" : n.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: Math.min(2, d) }));

export function Balance({ lang, t }: { lang: Locale; t: Dictionary }) {
  const g = t.app.bal;
  const w = useWallet();
  const ss = useSession();
  const gb = ss.signedIn ? ss.me?.balance : undefined;
  const m2 = (v: number) => (v / 1e6).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  const [tab, setTab] = useState<"dep" | "wd">("dep");
  const [token, setToken] = useState<"USDG" | "ETH">("USDG");
  const [amt, setAmt] = useState("");
  const have = token === "USDG" ? w.balances.usdg : w.balances.eth;
  const n = parse(amt);
  const over = !!amt && have !== null && n > have;
  const bad = !!amt && (!Number.isFinite(n) || n <= 0);

  return (
    <>
      <div className={u.head}>
        <h1 className={u.h1}>{g.title}</h1>
      </div>
      <div className={u.grid}>
        <div className={u.stack}>
          <section className={`${u.card} ${b.dial}`}>
            <div className={b.ring} aria-hidden>
              <svg viewBox="0 0 200 200">
                <circle cx="100" cy="100" r="88" />
                {Array.from({ length: 60 }, (_, i) => (
                  <line key={i} x1="100" y1="6" x2="100" y2={i % 5 ? 12 : 18} transform={`rotate(${i * 6} 100 100)`} />
                ))}
              </svg>
              <div className={b.read}>
                <span className={u.label}>{g.vault}</span>
                <span className={u.big}>{gb ? m2(gb.spendable) : "·"}</span>
                <span className="ui-badge" data-s={gb && ss.me?.vault ? "ok" : "warn"}>
                  {gb && ss.me?.dev ? g.testBalance : g.atLaunch}
                </span>
              </div>
            </div>
            <dl className={b.kv}>
              <div>
                <dt>{g.spendable}</dt>
                <dd className="num">{gb ? m2(gb.spendable) : "·"}</dd>
              </div>
              {gb && (
                <>
                  <div>
                    <dt>{g.unsettled}</dt>
                    <dd className="num">{m2(gb.unsettled)}</dd>
                  </div>
                  <div>
                    <dt>{g.held}</dt>
                    <dd className="num">{m2(gb.held)}</dd>
                  </div>
                </>
              )}
              <div>
                <dt>{g.wallet} · USDG</dt>
                <dd className="num">{w.address ? fmt(w.balances.usdg, 2) : "·"}</dd>
              </div>
              <div>
                <dt>{g.wallet} · ETH</dt>
                <dd className="num">{w.address ? fmt(w.balances.eth, 5) : "·"}</dd>
              </div>
            </dl>
            {!w.address && <p className={u.mut}>{g.connectFirst}</p>}
            {w.address && (
              <button className={u.ghost} onClick={w.addUsdg}>
                + {g.addUsdg}
              </button>
            )}
          </section>
          <p className={`${u.mut} ${b.note}`}>{g.lossNote}</p>
        </div>

        <section className={u.card}>
          <div className={u.seg} role="tablist" style={{ marginBottom: 22 }}>
            <button role="tab" aria-selected={tab === "dep"} onClick={() => setTab("dep")}>
              {g.deposit}
            </button>
            <button role="tab" aria-selected={tab === "wd"} onClick={() => setTab("wd")}>
              {g.withdraw}
            </button>
          </div>

          {tab === "dep" ? (
            <form className={u.stack} onSubmit={(e) => e.preventDefault()}>
              <div className={u.field}>
                <span className={u.label}>{g.pay}</span>
                <div className={u.seg}>
                  {(["USDG", "ETH"] as const).map((x) => (
                    <button type="button" key={x} aria-pressed={token === x} onClick={() => setToken(x)}>
                      {x}
                    </button>
                  ))}
                </div>
              </div>
              <label className={u.field}>
                <span className={u.label}>{g.amount}</span>
                <span className={u.input} data-err={over || bad}>
                  <input
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0.00"
                    value={amt}
                    onChange={(e) => setAmt(e.target.value.replace(/[^\d.,]/g, ""))}
                    aria-invalid={over || bad}
                    aria-describedby="amt-msg"
                  />
                  <span className={u.mut}>{token}</span>
                  <button
                    type="button"
                    className={u.chip}
                    disabled={have === null}
                    onClick={() => have !== null && setAmt(String(Math.max(0, token === "ETH" ? have - GAS_KEEP : have).toFixed(token === "ETH" ? 6 : 2)))}
                  >
                    {g.max}
                  </button>
                </span>
              </label>
              <p id="amt-msg" className={over ? u.errMsg : u.mut}>
                {over ? g.over : token === "ETH" ? g.gasLeft : "\u00a0"}
              </p>
              <button className={u.btn} disabled>
                {g.depositBtn}
              </button>
              <p className={u.mut}>{g.atLaunch}</p>
            </form>
          ) : (
            <div className={u.stack}>
              <ol className={b.timeline}>
                {g.withdrawSteps.map((s, i) => (
                  <li key={s}>
                    <span className="num">{i + 1}</span>
                    {s}
                  </li>
                ))}
              </ol>
              <p className={u.mut}>{g.withdrawBody}</p>
              <div className={b.countdown}>
                <span className={u.label}>3:00:00</span>
                <div className={b.track} aria-hidden>
                  <i />
                </div>
              </div>
              <button className={u.btn} disabled>
                {g.requestBtn}
              </button>
              <Link href={`/${lang}/docs#balance`} className={u.mut}>
                /docs → {g.withdraw}
              </Link>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
