"use client";

import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { Prefs } from "@/components/site/Prefs";
import { saveDefaults, useDefaults } from "@/lib/defaults";
import { short, useWallet } from "@/lib/wallet/WalletProvider";
import { useSession } from "@/lib/wallet/Session";
import u from "./ui.module.css";

export function Settings({ lang, t }: { lang: Locale; t: Dictionary }) {
  const g = t.app.set;
  const d = useDefaults();
  const w = useWallet();
  const ss = useSession();
  return (
    <>
      <div className={u.head}>
        <h1 className={u.h1}>{g.title}</h1>
      </div>
      <div className={u.grid}>
        <div className={u.stack}>
          <section className={u.card}>
            <div className={u.cardH}>
              <span>{g.defaults}</span>
              <span>{g.saved}</span>
            </div>
            <div className={u.stack}>
              <label className={u.field}>
                <span className={u.label}>{g.defCap}</span>
                <span className={u.input} style={{ maxWidth: 220 }}>
                  $
                  <input inputMode="decimal" value={d.cap} onChange={(e) => saveDefaults({ cap: e.target.value.replace(/[^\d.,]/g, "") })} />
                </span>
              </label>
              <div className={u.field}>
                <span className={u.label}>{g.defTier}</span>
                <div className={u.seg}>
                  {t.app.agent.tiers.map((x, i) => (
                    <button key={x} aria-pressed={d.tier === i} onClick={() => saveDefaults({ tier: i })}>
                      {x}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>
          <section className={u.card}>
            <div className={u.cardH}>
              <span>{g.display}</span>
            </div>
            <Prefs lang={lang} t={t.prefs} />
          </section>
        </div>
        <div className={u.stack}>
          <section className={u.card}>
            <div className={u.cardH}>
              <span>{g.session}</span>
            </div>
            <div className={u.stack}>
              <p className="num">{w.address ? short(w.address) : "·"}</p>
              <p className={u.mut}>{t.app.w.siwe}</p>
              {ss.signedIn ? (
                <button className={u.ghost} onClick={ss.signOut}>
                  {t.app.w.signOut}
                </button>
              ) : (
                <button className={u.btn} disabled={!w.address || !ss.health || ss.signing} onClick={ss.signIn}>
                  {t.app.w.signIn}
                </button>
              )}
              {!ss.health && <p className={u.mut}>{t.app.agent.offline}</p>}
              {w.address && (
                <button className={u.ghost} onClick={w.disconnect}>
                  {t.app.w.disconnect}
                </button>
              )}
            </div>
          </section>
          <section className={u.card}>
            <div className={u.cardH}>
              <span>{g.shortcuts}</span>
            </div>
            <dl>
              {g.keys.map(([k, v]) => (
                <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: "1px solid var(--line)", fontSize: 14 }}>
                  <dt>
                    <kbd className="num" style={{ border: "1px solid var(--line-strong)", borderRadius: 5, padding: "2px 7px", fontSize: 12 }}>
                      {k}
                    </kbd>
                  </dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>
    </>
  );
}
