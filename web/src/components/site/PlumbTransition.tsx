"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import s from "./PlumbTransition.module.css";

const DROP_MS = 320;

/**
 * Page transition: a brass thread drops from the point you clicked while the old page dims,
 * then falls through as the new page settles. Lives in the root layout, so it spans the swap.
 */
export function PlumbTransition() {
  const pathname = usePathname();
  const veil = useRef<HTMLDivElement>(null);
  const t0 = useRef(0);
  const timers = useRef<number[]>([]);
  const first = useRef(true);

  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));
  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  const setNav = (v: string | null) => {
    const html = document.documentElement;
    if (v) html.setAttribute("data-nav", v);
    else html.removeAttribute("data-nav");
    if (veil.current) veil.current.dataset.state = v ?? "idle";
  };

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname === location.pathname || url.pathname.startsWith("/api")) return;
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const r = a.getBoundingClientRect();
      const x = e.detail === 0 ? r.left + r.width / 2 : e.clientX;
      veil.current?.style.setProperty("--x", `${Math.round(x)}px`);
      clear();
      t0.current = performance.now();
      setNav("out");
      // A navigation that never lands (offline, error) must not leave the page dimmed.
      later(() => setNav(null), 4000);
    };
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      clear();
    };
  }, []);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (document.documentElement.getAttribute("data-nav") !== "out") return;
    clear();
    const wait = Math.max(0, DROP_MS - (performance.now() - t0.current));
    later(() => {
      setNav("in");
      later(() => setNav(null), 720);
    }, wait);
  }, [pathname]);

  return (
    <div ref={veil} className={s.veil} data-state="idle" aria-hidden>
      <span className={s.thread}>
        <i className={s.bob} />
      </span>
    </div>
  );
}
