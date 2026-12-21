"use client";

import { useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { locales, localeName, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { applyTheme, setCookie, type ThemePref, type TzPref } from "@/lib/prefs";
import { useCookie } from "@/lib/hooks";
import styles from "./Prefs.module.css";

export function Prefs({ lang, t }: { lang: Locale; t: Dictionary["prefs"] }) {
  const [open, setOpen] = useState(false);
  const theme = (useCookie("theme") as ThemePref | null) ?? "dark";
  const tz = (useCookie("tz") as TzPref | null) ?? "utc";
  const pathname = usePathname();
  const panelId = useId();
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    const onClick = (e: MouseEvent) => {
      if (!panelRef.current?.contains(e.target as Node) && !btnRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  const swap = (to: Locale) => pathname.replace(/^\/(en|zh|ko|ja)(?=\/|$)/, `/${to}`);

  const pickTheme = (p: ThemePref) => {
    setCookie("theme", p);
    applyTheme(p);
  };
  const pickTz = (p: TzPref) => {
    setCookie("tz", p);
    document.documentElement.setAttribute("data-tz", p);
    window.dispatchEvent(new CustomEvent("tzchange", { detail: p }));
  };

  return (
    <div className={styles.wrap}>
      <button
        ref={btnRef}
        className={styles.trigger}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        <span aria-hidden>{lang.toUpperCase()}</span>
        <span className="sr-only">
          {t.language}, {t.theme}, {t.time}
        </span>
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
          <path d="M2 4l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      </button>
      {open && (
        <div ref={panelRef} id={panelId} className={styles.panel}>
          <fieldset className={styles.group}>
            <legend className="mono">{t.language}</legend>
            {locales.map((l) => (
              <a
                key={l}
                href={swap(l)}
                lang={l}
                hrefLang={l}
                className={styles.option}
                aria-current={l === lang ? "true" : undefined}
                onClick={() => setCookie("lang", l)}
              >
                {localeName[l]}
              </a>
            ))}
          </fieldset>
          <fieldset className={styles.group}>
            <legend className="mono">{t.theme}</legend>
            <div className={styles.seg} role="radiogroup" aria-label={t.theme}>
              {(["dark", "light", "system"] as ThemePref[]).map((p) => (
                <button key={p} role="radio" aria-checked={theme === p} className={styles.segBtn} onClick={() => pickTheme(p)}>
                  {t[p]}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className={styles.group}>
            <legend className="mono">{t.time}</legend>
            <div className={styles.seg} role="radiogroup" aria-label={t.time}>
              {(["utc", "local"] as TzPref[]).map((p) => (
                <button key={p} role="radio" aria-checked={tz === p} className={styles.segBtn} onClick={() => pickTz(p)}>
                  {t[p]}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
      )}
    </div>
  );
}
