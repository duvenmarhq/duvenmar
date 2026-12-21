"use client";

import { useEffect, useState } from "react";

const POOL = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/** Letters resolve left to right from noise, like an instrument warming up. */
export function ScrambleText({ text, delay = 0, ms = 900 }: { text: string; delay?: number; ms?: number }) {
  const [out, setOut] = useState(text);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const start = performance.now() + delay;
    const step = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - start) / ms));
      const locked = Math.floor(p * text.length);
      setOut(
        text
          .split("")
          .map((ch, i) => (i < locked || ch === " " || /[^\x00-\x7F]/.test(ch) ? ch : POOL[(Math.random() * POOL.length) | 0]))
          .join(""),
      );
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [text, delay, ms]);
  return <span aria-label={text}>{out}</span>;
}
