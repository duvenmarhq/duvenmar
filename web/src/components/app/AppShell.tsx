"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { LotMark } from "@/components/site/LotMark";
import { Prefs } from "@/components/site/Prefs";
import { LiveBlock } from "@/components/live/Live";
import { WalletProvider, useWallet } from "@/lib/wallet/WalletProvider";
import { SessionProvider, useSession } from "@/lib/wallet/Session";
import { WalletButton } from "./WalletButton";
import s from "./App.module.css";

const ICONS: Record<string, ReactNode> = {
  agent: <path d="M4 6h16M4 12h10M4 18h7" />,
  balance: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 4v8l5 3" />
    </>
  ),
  records: <path d="M5 4h14v16H5zM9 9h6M9 13h6M9 17h3" />,
  credits: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" />
    </>
  ),
};

export function AppShell({ lang, t, prefs, children }: { lang: Locale; t: Dictionary["app"]; prefs: Dictionary["prefs"]; children: ReactNode }) {
  return (
    <WalletProvider>
      <SessionProvider>
        <Frame lang={lang} t={t} prefs={prefs}>
          {children}
        </Frame>
      </SessionProvider>
    </WalletProvider>
  );
}

function Frame({ lang, t, prefs, children }: { lang: Locale; t: Dictionary["app"]; prefs: Dictionary["prefs"]; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const w = useWallet();
  const ss = useSession();
  const [keys, setKeys] = useState(false);
  const dlg = useRef<HTMLDialogElement>(null);
  const base = `/${lang}/app`;
  const items = [
    ["agent", "", t.nav.agent],
    ["balance", "/balance", t.nav.balance],
    ["records", "/records", t.nav.records],
    ["credits", "/credits", t.nav.credits],
    ["settings", "/settings", t.nav.settings],
  ] as const;

  // 1–5 jump between sections, ? shows shortcuts. Ignored while typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, select, [contenteditable]") || e.metaKey || e.ctrlKey || e.altKey) return;
      const n = Number(e.key);
      if (n >= 1 && n <= items.length) router.push(base + items[n - 1][1]);
      if (e.key === "?") setKeys(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  useEffect(() => {
    if (keys) dlg.current?.showModal();
  }, [keys]);

  return (
    <div className={s.app}>
      <aside className={s.side}>
        <Link href={`/${lang}`} className={s.brand} aria-label={`Duvenmar: ${t.nav.site}`}>
          <LotMark size={26} />
          <span>Duvenmar</span>
        </Link>
        <nav className={s.nav} aria-label="App">
          {items.map(([key, path, label], i) => {
            const href = base + path;
            const on = path ? pathname.startsWith(href) : pathname === base;
            return (
              <Link key={key} href={href} aria-current={on ? "page" : undefined} className={s.navItem}>
                <svg viewBox="0 0 24 24" aria-hidden>
                  {ICONS[key]}
                </svg>
                <span>{label}</span>
                {key === "credits" ? <em className={s.lock}>T0</em> : <kbd>{i + 1}</kbd>}
              </Link>
            );
          })}
        </nav>
        <div className={s.sideFoot}>
          <p className={s.net}>
            <i aria-hidden />
            Robinhood Chain
            <span>
              <LiveBlock />
            </span>
          </p>
          <Link href={`/${lang}`} className={s.back}>
            ← {t.nav.site}
          </Link>
        </div>
      </aside>

      <div className={s.mainCol}>
        <header className={s.top}>
          <Link href={`/${lang}`} className={s.mBrand} aria-label={t.nav.site}>
            <LotMark size={26} />
          </Link>
          <p className={s.pre}>
            {ss.health?.mode === "openrouter" && ss.health.vault ? (
              <span className="ui-badge" data-s="ok">
                {t.live}
              </span>
            ) : ss.health ? (
              <span className="ui-badge" data-s="warn">
                {ss.health.mode === "mock" ? t.testMode : t.agent.offline}
              </span>
            ) : (
              <span className="ui-badge" data-s="warn">
                {t.agent.offline}
              </span>
            )}
          </p>
          <div className={s.topR}>
            <Prefs lang={lang} t={prefs} />
            <WalletButton t={t.w} />
          </div>
        </header>
        {w.wrongChain && (
          <div className={s.banner} role="alert">
            <span>{t.w.wrong}</span>
            <button onClick={w.switchChain}>{t.w.switch}</button>
          </div>
        )}
        {w.address && !w.wrongChain && ss.health && !ss.signedIn && (
          <div className={s.banner} data-k="info" role="status">
            <span>{t.w.siwe}</span>
            <button onClick={ss.signIn} disabled={ss.signing}>
              {ss.signing ? t.w.connecting : t.w.signIn}
            </button>
          </div>
        )}
        {ss.signError && (
          <div className={s.banner} role="alert">
            {ss.signError === "rejected" ? t.w.rejected : t.w.signFailed}
          </div>
        )}
        {w.address && w.balances.down && (
          <div className={s.banner} data-k="info" role="status">
            {t.w.rpcDown}
          </div>
        )}
        <main id="main" className={s.content}>
          {children}
        </main>
      </div>

      <nav className={s.tabs} aria-label="App">
        {items.map(([key, path, label]) => {
          const href = base + path;
          const on = path ? pathname.startsWith(href) : pathname === base;
          return (
            <Link key={key} href={href} aria-current={on ? "page" : undefined}>
              <svg viewBox="0 0 24 24" aria-hidden>
                {ICONS[key]}
              </svg>
              {label}
            </Link>
          );
        })}
      </nav>

      {keys && (
        <dialog ref={dlg} className={s.dialog} onClose={() => setKeys(false)} aria-label={t.set.shortcuts}>
          <h2>{t.set.shortcuts}</h2>
          <dl className={s.keys}>
            {t.set.keys.map(([k, v]) => (
              <div key={k}>
                <dt>
                  <kbd>{k}</kbd>
                </dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <form method="dialog">
            <button className={s.btnGhost}>Esc</button>
          </form>
        </dialog>
      )}
    </div>
  );
}
