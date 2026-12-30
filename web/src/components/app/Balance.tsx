"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { EXPLORER } from "@/lib/chain";
import { allowanceReached, fromUnits, readAllowance, toUnits, tx, useVault, waitFor } from "@/lib/vault";
import { useWallet } from "@/lib/wallet/WalletProvider";
import { useSession } from "@/lib/wallet/Session";
import u from "./ui.module.css";
import b from "./Balance.module.css";

const DELAY = 3 * 3600;
const ZERO = BigInt(0);
const eth = (n: number | null) => (n === null ? "·" : n.toLocaleString("en-US", { maximumFractionDigits: 5, minimumFractionDigits: 2 }));
const hms = (s: number) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((x, i) => (i ? String(x).padStart(2, "0") : x)).join(":");

type Note = { kind: "busy" | "ok" | "err"; text: string; hash?: string };

/** Seconds left on the chain's clock. Ticks once a second while a withdrawal is waiting. */
function useLeft(readyAt: number, skew: number) {
  const [now, setNow] = useState<number | null>(null); // set after mount: the page itself is prerendered
  useEffect(() => {
    if (!readyAt) return;
    const tick = () => setNow(Date.now() / 1000);
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [readyAt]);
  if (!readyAt) return 0;
  return now === null ? DELAY : Math.max(0, Math.ceil(readyAt - (now + skew)));
}

function Amount({ id, label, value, onChange, max, maxLabel, error, disabled }: { id: string; label: string; value: string; onChange: (v: string) => void; max: bigint | null; maxLabel: string; error: string | null; disabled: boolean }) {
  return (
    <div className={u.field}>
      <label className={u.label} htmlFor={id}>
        {label}
      </label>
      <span className={u.input} data-err={!!error}>
        <input id={id} inputMode="decimal" autoComplete="off" placeholder="0.00" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, ""))} aria-invalid={!!error} aria-describedby={`${id}-msg`} />
        <span className={u.mut}>USDG</span>
        <button type="button" className={u.chip} disabled={disabled || !max} onClick={() => max && onChange(fromUnits(max))}>
          {maxLabel}
        </button>
      </span>
      <p id={`${id}-msg`} className={u.errMsg} hidden={!error}>
        {error}
      </p>
    </div>
  );
}

export function Balance({ lang, t }: { lang: Locale; t: Dictionary }) {
  const g = t.app.bal;
  const w = useWallet();
  const ss = useSession();
  const { vault: v, reload } = useVault(w.address);
  const [tab, setTab] = useState<"dep" | "wd">("dep");
  const [dep, setDep] = useState("");
  const [wd, setWd] = useState("");
  const [note, setNote] = useState<Note | null>(null);
  const left = useLeft(v?.requested ? v.readyAt : 0, v?.skew ?? 0);

  const gb = ss.signedIn ? ss.me?.balance : undefined;
  const dev = !!ss.me?.dev && !!gb;
  const used = gb ? BigInt(gb.unsettled + gb.held) : ZERO;
  // The chain is the source; our server only knows what is used but not settled yet.
  const spendable = dev ? BigInt(gb.spendable) : v ? (v.spendable > used ? v.spendable - used : ZERO) : null;
  const show = (x: bigint | null | undefined) => (x === null || x === undefined ? "·" : fromUnits(x));

  const busy = note?.kind === "busy";
  const depN = toUnits(dep);
  const wdN = toUnits(wd);
  const depErr = !dep ? null : !depN ? g.invalid : v && depN > v.wallet ? g.over : null;
  const wdErr = !wd ? null : !wdN ? g.invalid : v && wdN > v.balance ? g.overVault : null;
  const canSend = !!w.address && !!v && !w.wrongChain && !busy;
  const online = !!ss.health;

  /** Asks the wallet, waits for the chain, reports in words. True only when the chain confirmed success. */
  const run = async (what: { to: string; data: string }, ask: string, done?: string) => {
    let hash: string | undefined;
    try {
      setNote({ kind: "busy", text: ask });
      hash = await w.send(what);
      setNote({ kind: "busy", text: g.waiting, hash });
      const r = await waitFor(hash);
      if (r !== "ok") {
        setNote({ kind: "err", text: g[r], hash });
        return false;
      }
      if (done) setNote({ kind: "ok", text: done, hash });
      return true;
    } catch (e) {
      const { code, message } = e as { code?: number; message?: string };
      setNote({ kind: "err", hash, text: code === 4001 ? g.rejected : message === "wrong_chain" ? g.wrongChain : message === "account_changed" ? g.changed : g.failed });
      return false;
    } finally {
      reload();
      w.refresh();
      ss.refresh();
    }
  };

  const deposit = async () => {
    if (!canSend || !w.address || !depN || depErr) return;
    const from = w.address;
    setNote({ kind: "busy", text: g.waiting });
    const allowed = await readAllowance(from).catch(() => ZERO);
    if (allowed < depN) {
      if (!(await run(tx.approve(depN), g.approve.replace("{n}", fromUnits(depN))))) return;
      setNote({ kind: "busy", text: g.waiting });
      if (!(await allowanceReached(from, depN))) return setNote({ kind: "err", text: g.lowAllowance });
    }
    if (await run(tx.deposit(depN), g.sendDeposit, g.depDone)) setDep("");
  };
  const request = async () => {
    if (canSend && wdN && !wdErr && (await run(tx.requestWithdraw(wdN), g.confirm, g.reqDone))) setWd("");
  };
  const cancel = () => canSend && run(tx.cancelWithdraw(), g.confirm, g.cancelDone);
  const withdraw = () => canSend && run(tx.withdraw(), g.confirm, g.wdDone);

  const payout = v ? (v.requested < v.balance ? v.requested : v.balance) : ZERO;
  const stage = !v?.requested ? 0 : left > 0 ? 1 : 2;

  return (
    <>
      <div className={u.head}>
        <h1 className={u.h1}>{g.title}</h1>
      </div>
      <div className={u.grid}>
        <div className={u.stack}>
          <section className={`${u.card} ${b.dial}`}>
            <div className={b.ring}>
              <svg viewBox="0 0 200 200" aria-hidden>
                <circle cx="100" cy="100" r="88" />
                {Array.from({ length: 60 }, (_, i) => (
                  <line key={i} x1="100" y1="6" x2="100" y2={i % 5 ? 12 : 18} transform={`rotate(${i * 6} 100 100)`} />
                ))}
              </svg>
              <div className={b.read}>
                <span className={u.label}>{g.spendable}</span>
                <span className={u.big} data-long={show(spendable).length > 7 || undefined}>
                  {show(spendable)}
                </span>
                {(dev || v) && (
                  <span className="ui-badge" data-s={dev ? "warn" : "ok"}>
                    {dev ? g.testBalance : g.onchain}
                  </span>
                )}
              </div>
            </div>
            <dl className={b.kv}>
              <div>
                <dt>{g.vault} · USDG</dt>
                <dd className="num">{show(v?.balance)}</dd>
              </div>
              {!!v?.requested && (
                <div>
                  <dt>{g.requested}</dt>
                  <dd className="num">{show(v.requested)}</dd>
                </div>
              )}
              {gb && (
                <>
                  <div>
                    <dt>{g.unsettled}</dt>
                    <dd className="num">{fromUnits(BigInt(gb.unsettled))}</dd>
                  </div>
                  <div>
                    <dt>{g.held}</dt>
                    <dd className="num">{fromUnits(BigInt(gb.held))}</dd>
                  </div>
                </>
              )}
              <div>
                <dt>{g.wallet} · USDG</dt>
                <dd className="num">{show(v?.wallet)}</dd>
              </div>
              <div>
                <dt>{g.wallet} · ETH</dt>
                <dd className="num">{w.address ? eth(w.balances.eth) : "·"}</dd>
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
            <button role="tab" aria-selected={tab === "dep"} disabled={busy} onClick={() => (setTab("dep"), setNote(null))}>
              {g.deposit}
            </button>
            <button role="tab" aria-selected={tab === "wd"} disabled={busy} onClick={() => (setTab("wd"), setNote(null))}>
              {g.withdraw}
            </button>
          </div>

          {tab === "dep" ? (
            <form
              className={u.stack}
              onSubmit={(e) => {
                e.preventDefault();
                deposit();
              }}
            >
              <Amount id="dep" label={g.amount} value={dep} onChange={setDep} max={v?.wallet ?? null} maxLabel={g.max} error={depErr} disabled={busy} />
              <button className={u.btn} disabled={!canSend || !online || !depN || !!depErr}>
                {depN && !depErr ? g.depositN.replace("{n}", fromUnits(depN)) : g.depositBtn}
              </button>
              <p className={u.mut}>{!w.address ? g.connectFirst : !online ? g.paused : g.noAudit}</p>
            </form>
          ) : (
            <div className={u.stack}>
              <ol className={b.timeline}>
                {g.withdrawSteps.map((s, i) => (
                  <li key={s} aria-current={!!w.address && i === stage ? "step" : undefined}>
                    <span className="num">{i + 1}</span>
                    {s}
                  </li>
                ))}
              </ol>
              {stage === 0 ? (
                <form
                  className={u.stack}
                  onSubmit={(e) => {
                    e.preventDefault();
                    request();
                  }}
                >
                  <p className={b.avail}>
                    <span className={u.mut}>{g.available}</span>
                    <span className="num">{show(v?.balance)} USDG</span>
                  </p>
                  <Amount id="wd" label={g.amount} value={wd} onChange={setWd} max={v?.balance ?? null} maxLabel={g.max} error={wdErr} disabled={busy} />
                  <button className={u.btn} disabled={!canSend || !wdN || !!wdErr}>
                    {g.requestBtn}
                  </button>
                </form>
              ) : (
                <>
                  <div className={b.countdown}>
                    <p className={b.avail}>
                      <span className={u.mut}>{left > 0 ? g.requested : g.ready}</span>
                      <span className="num">{show(payout)} USDG</span>
                    </p>
                    <span className={`${u.label} num`}>{hms(left)}</span>
                    <div className={b.track} aria-hidden>
                      <i style={{ width: `${Math.min(100, 100 - (left / DELAY) * 100)}%` }} />
                    </div>
                  </div>
                  <button className={u.btn} disabled={!canSend || left > 0} onClick={withdraw}>
                    {g.withdrawN.replace("{n}", show(payout))}
                  </button>
                  <button className={u.ghost} disabled={!canSend} onClick={cancel}>
                    {g.cancel}
                  </button>
                </>
              )}
              <p className={u.mut}>
                {g.withdrawBody} {g.less}
              </p>
              <Link href={`/${lang}/docs#balance`} className={u.mut}>
                /docs → {g.withdraw}
              </Link>
            </div>
          )}

          {w.address && w.balances.eth === 0 && <p className={`${u.errMsg} ${b.after}`}>{g.noGas}</p>}
          <div role="status" aria-live="polite">
            {note && (
              <p className={b.status} data-k={note.kind}>
                {note.text}
                {note.hash && (
                  <a href={`${EXPLORER}/tx/${note.hash}`} target="_blank" rel="noopener noreferrer">
                    {g.viewTx} ↗
                  </a>
                )}
              </p>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
