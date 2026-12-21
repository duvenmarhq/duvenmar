"use client";

import { useSyncExternalStore } from "react";

/** Task defaults kept on this device. */
export type Defaults = { cap: string; tier: number };
const KEY = "duven.defaults";
const FALLBACK: Defaults = { cap: "0.25", tier: 0 };
let cache: { raw: string | null; v: Defaults } = { raw: null, v: FALLBACK };

function read(): Defaults {
  const raw = localStorage.getItem(KEY);
  if (raw !== cache.raw) {
    try {
      cache = { raw, v: raw ? { ...FALLBACK, ...JSON.parse(raw) } : FALLBACK };
    } catch {
      cache = { raw, v: FALLBACK };
    }
  }
  return cache.v;
}
export function saveDefaults(d: Partial<Defaults>) {
  localStorage.setItem(KEY, JSON.stringify({ ...read(), ...d }));
  window.dispatchEvent(new Event("duven-defaults"));
}
export function useDefaults(): Defaults {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener("duven-defaults", cb);
      window.addEventListener("storage", cb);
      return () => {
        window.removeEventListener("duven-defaults", cb);
        window.removeEventListener("storage", cb);
      };
    },
    read,
    () => FALLBACK,
  );
}
