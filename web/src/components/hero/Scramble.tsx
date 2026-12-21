"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "@/lib/hooks";

const HEX = "0123456789abcdef";
const DEC = "0123456789";

/** Scrambles characters for `ms`, then locks to `value` (respects reduced motion). */
export function Scramble({ value, ms = 1400, delay = 0 }: { value: string; ms?: number; delay?: number }) {
  const reduce = useReducedMotion();
  const [out, setOut] = useState(value.replace(/[0-9a-f]/gi, "0"));
  useEffect(() => {
    if (reduce) return;
    let raf = 0;
    const start = performance.now() + delay;
    const step = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - start) / ms));
      const locked = Math.floor(p * value.length);
      setOut(
        value
          .split("")
          .map((ch, i) => {
            if (i < locked || !/[0-9a-f]/i.test(ch)) return ch;
            const pool = /^#?[\d,]+$/.test(value) ? DEC : HEX;
            return pool[(Math.random() * pool.length) | 0];
          })
          .join(""),
      );
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, ms, delay, reduce]);
  return <span className="num">{reduce ? value : out}</span>;
}
