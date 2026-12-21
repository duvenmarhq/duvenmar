"use client";

import { useSyncExternalStore } from "react";

/* One shared 1 s clock for every live readout on the page. Server snapshot is null (no hydration mismatch). */
let now: Date | null = null;
const clockSubs = new Set<() => void>();
let clockId: ReturnType<typeof setInterval> | undefined;
function subscribeClock(cb: () => void) {
  clockSubs.add(cb);
  if (!clockId) {
    now = new Date();
    clockId = setInterval(() => {
      now = new Date();
      clockSubs.forEach((f) => f());
    }, 1000);
  }
  return () => {
    clockSubs.delete(cb);
    if (!clockSubs.size && clockId) {
      clearInterval(clockId);
      clockId = undefined;
    }
  };
}
export function useNow(): Date | null {
  return useSyncExternalStore(subscribeClock, () => now, () => null);
}

const RM = "(prefers-reduced-motion: reduce)";
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(RM);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(RM).matches,
    () => false,
  );
}

/** Reads a cookie reactively; writers dispatch "prefschange" after setting it. */
export function useCookie(name: string): string | null {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener("prefschange", cb);
      return () => window.removeEventListener("prefschange", cb);
    },
    () => {
      const m = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
      return m ? decodeURIComponent(m[1]) : null;
    },
    () => null,
  );
}
