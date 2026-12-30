"use client";

import { useEffect, useRef, useState } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import { short, useWallet } from "@/lib/wallet/WalletProvider";
import { EXPLORER } from "@/lib/chain";
import s from "./App.module.css";

/** Connect / account button with an EIP-6963 wallet picker and an account menu. */
export function WalletButton({ t }: { t: Dictionary["app"]["w"] }) {
  const w = useWallet();
  const [pick, setPick] = useState(false);
  const [asked, setAsked] = useState(false);
  const [menu, setMenu] = useState(false);
  const [copied, setCopied] = useState(false);
  const dlg = useRef<HTMLDialogElement>(null);
  const btn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (pick) dlg.current?.showModal();
  }, [pick]);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !(e.target as HTMLElement).closest("[data-acct]")) setMenu(false);
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", close);
    };
  }, [menu]);

  if (w.address) {
    return (
      <div className={s.acct} data-acct>
        <button className={s.wbtn} data-on aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
          <i className={s.avatar} style={{ background: `conic-gradient(from ${parseInt(w.address.slice(2, 6), 16) % 360}deg, #dcc48a, #2c4b3e, #ece8de, #dcc48a)` }} />
          <span className="num">{short(w.address)}</span>
        </button>
        {menu && (
          <div className={s.menu} role="menu">
            <p className="num">{short(w.address)}</p>
            <button
              role="menuitem"
              onClick={() => {
                navigator.clipboard.writeText(w.address!);
                setCopied(true);
                setTimeout(() => setCopied(false), 1400);
              }}
            >
              {copied ? t.copied : t.copy}
            </button>
            <a role="menuitem" href={`${EXPLORER}/address/${w.address}`} target="_blank" rel="noopener noreferrer">
              {t.explorer} ↗
            </a>
            <button role="menuitem" onClick={() => (w.disconnect(), setMenu(false))}>
              {t.disconnect}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      {/* Same element before and after the silent reconnect: swapping it made the browser count a late paint. */}
      <button ref={btn} className={w.ready ? s.wbtn : `${s.wbtn} ${s.skel}`} onClick={() => setPick(true)} disabled={!w.ready || w.connecting}>
        {w.connecting ? t.connecting : t.connect}
      </button>
      {pick && (
        <dialog
          ref={dlg}
          className={s.dialog}
          aria-label={t.choose}
          onClose={() => {
            setPick(false);
            setAsked(false);
            btn.current?.focus();
          }}
        >
          <h2>{t.choose}</h2>
          {w.wallets.length ? (
            <ul className={s.wallets}>
              {w.wallets.map((x) => (
                <li key={x.uuid}>
                  <button
                    onClick={async () => {
                      setAsked(true);
                      // Stay open on a refusal, so the reason can be read and the wallet tried again.
                      if (await w.connect(x)) dlg.current?.close();
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {x.icon ? <img src={x.icon} alt="" width={28} height={28} /> : <i className={s.wIcon} />}
                    {x.name}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className={s.noWallet}>
              <p>{t.none}</p>
              <p className={s.mut}>{t.noneHint}</p>
            </div>
          )}
          {asked && w.error && <p className={s.err} role="alert">{w.error === "rejected" ? t.rejected : t.failed}</p>}
          <p className={s.mut}>{t.siwe}</p>
          <p className={s.mut}>{t.neverSeed}</p>
          <form method="dialog">
            <button className={s.btnGhost}>Esc</button>
          </form>
        </dialog>
      )}
    </>
  );
}
