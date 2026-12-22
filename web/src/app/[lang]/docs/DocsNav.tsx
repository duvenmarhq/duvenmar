"use client";

import { useEffect, useRef, useState } from "react";
import d from "./docs.module.css";

/** Section index on a plumb line: the bob hangs at the section you are reading. */
export function DocsNav({ sections, label }: { sections: readonly (readonly [string, string])[]; label: string }) {
  const [active, setActive] = useState(0);
  const [y, setY] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const at = hover ?? active;
  const links = useRef<(HTMLAnchorElement | null)[]>([]);

  useEffect(() => {
    const els = sections.map(([id]) => document.getElementById(id)).filter((e): e is HTMLElement => !!e);
    const onScroll = () => {
      const line = window.innerHeight * 0.35;
      let k = 0;
      els.forEach((el, i) => {
        if (el.getBoundingClientRect().top <= line) k = i;
      });
      setActive(k);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [sections]);

  useEffect(() => {
    const a = links.current[at];
    if (!a) return;
    const id = requestAnimationFrame(() => setY(a.offsetTop + a.offsetHeight / 2));
    return () => cancelAnimationFrame(id);
  }, [at]);

  return (
    <nav className={d.nav} aria-label={label}>
      <p className="mono">On this page</p>
      <div className={d.rail} onMouseLeave={() => setHover(null)} onBlur={() => setHover(null)}>
        <span className={d.thread} aria-hidden style={{ height: y ?? 0, opacity: y === null ? 0 : 1 }} />
        <span className={d.bob} aria-hidden style={{ transform: `translateY(${y ?? 0}px)`, opacity: y === null ? 0 : 1 }} />
        {sections.map(([id, text], i) => (
          <a
            key={id}
            ref={(el) => {
              links.current[i] = el;
            }}
            href={`#${id}`}
            aria-current={i === active ? "location" : undefined}
            data-at={i === at || undefined}
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
          >
            <span className="num">{String(i + 1).padStart(2, "0")}</span>
            {text}
          </a>
        ))}
      </div>
    </nav>
  );
}
