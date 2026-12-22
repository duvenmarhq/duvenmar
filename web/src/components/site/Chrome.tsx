"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { LotMark } from "./LotMark";
import { Prefs } from "./Prefs";
import s from "./Chrome.module.css";

/** Floating site chrome: Lot mark home button, round menu button, preferences. */
export function Chrome({ lang, t }: { lang: Locale; t: Dictionary }) {
  const pathname = usePathname();
  // Menu belongs to the page it was opened on: navigating closes it without an effect.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const setOpen = (v: boolean | ((x: boolean) => boolean)) =>
    setOpenOn((typeof v === "function" ? v(open) : v) ? pathname : null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenOn(null);
    document.addEventListener("keydown", onKey);
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = "";
    };
  }, [open]);

  // Headroom: the floating chrome steps aside while reading down, and returns on any scroll up.
  useEffect(() => {
    let last = window.scrollY;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const y = window.scrollY;
        const away = y > 240 && y > last + 4;
        if (away || y < last - 4 || y <= 240) document.documentElement.toggleAttribute("data-chrome-away", away);
        document.documentElement.toggleAttribute("data-scrolled", y > 240);
        last = y;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.documentElement.removeAttribute("data-chrome-away");
      document.documentElement.removeAttribute("data-scrolled");
    };
  }, []);

  const nav: [string, string][] = [
    [t.nav.openApp, "/app"],
    [t.nav.proof, "/proof"],
    [t.nav.analytics, "/analytics"],
    [t.nav.docs, "/docs"],
    [t.nav.roadmap, "/roadmap"],
    [t.footer.status, "/status"],
  ];

  return (
    <>
      <div className={s.scrim} aria-hidden />
      <Link href={`/${lang}`} className={s.logo} aria-label="Duvenmar home">
        <LotMark size={30} />
      </Link>
      <nav className={s.inline} aria-label={t.a11y.menu}>
        {["/proof", "/docs", "/app"].map((h) => nav.find(([, x]) => x === h)!).map(([label, href]) => {
          const to = `/${lang}${href}`;
          return (
            <Link key={href} href={to} aria-current={pathname === to ? "page" : undefined}>
              {label}
            </Link>
          );
        })}
      </nav>
      <div className={s.dock}>
        <button className={s.round} aria-expanded={open} aria-label={open ? t.a11y.close : t.a11y.menu} onClick={() => setOpen((v) => !v)}>
          <span className={s.dots} data-open={open} aria-hidden>
            <i />
            <i />
            <i />
            <i />
          </span>
        </button>
        <div className={s.prefsWrap}>
          <Prefs lang={lang} t={t.prefs} />
        </div>
      </div>
      {open && (
        <div className={s.menu} role="dialog" aria-modal="true" aria-label={t.a11y.menu}>
          <nav>
            {nav.map(([label, href], k) => (
              <Link key={href} href={`/${lang}${href}`} style={{ animationDelay: `${k * 50}ms` }}>
                <span className={s.mono}>0{k + 1}</span>
                {label}
              </Link>
            ))}
          </nav>
        </div>
      )}
    </>
  );
}
