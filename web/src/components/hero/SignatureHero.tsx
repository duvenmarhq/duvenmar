"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { ScrambleText } from "./ScrambleText";
import { Scramble } from "./Scramble";
import { useBlock } from "./useBlock";
import { useNow, useReducedMotion } from "@/lib/hooks";
import s from "./SignatureHero.module.css";


function Cycler({ words }: { words: string[] }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setI((x) => (x + 1) % words.length), 2800);
    return () => clearInterval(id);
  }, [words.length]);
  return (
    <span className={s.cycler} aria-live="off">
      {words.map((w, k) => (
        <span key={w} className={s.word} data-on={k === i} aria-hidden={k !== i}>
          {w}
        </span>
      ))}
    </span>
  );
}

/** Plays the damped swing once, then holds still on the last frame. */
function LotVideo({ className }: { className: string }) {
  const still = useReducedMotion();
  if (still) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className={className} src="/img/lot-settle-end.webp" alt="Lot, the Duvenmar plumb bob, hanging still" />;
  }
  return (
    <video
      className={className}
      src="/img/lot-settle.mp4"
      poster="/img/lot-settle-start.webp"
      autoPlay
      muted
      playsInline
      preload="auto"
      aria-label="Lot, the Duvenmar plumb bob, swings and settles still"
    />
  );
}

export function SignatureHero({ lang, t }: { lang: Locale; t: Dictionary }) {
  const g = t.sig;
  const root = useRef<HTMLElement>(null);
  const block = useBlock();
  const now = useNow();
  const pad = (n: number) => String(n).padStart(2, "0");
  const clock = now ? `${pad(now.getUTCHours())}:${pad(now.getUTCMinutes())}:${pad(now.getUTCSeconds())}` : "--:--:--";
  const slot = now ? `${pad(now.getUTCHours())}:00` : "--:--";

  // Scroll progress of the pinned hero → --p (0..1).
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const span = r.height - window.innerHeight;
      const p = span > 0 ? Math.min(1, Math.max(0, -r.top / span)) : 0;
      el.style.setProperty("--p", p.toFixed(4));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <section ref={root} className={s.root} data-theme="dark" data-tone="hero">
      <div className={s.stage}>

        {/* Plumb line with ruler */}
        <div className={s.plumb} aria-hidden>
          <span className={s.pDot} data-end="top" />
          <span className={s.pDot} data-end="bottom" />
          <div className={s.ruler}>
            {Array.from({ length: 41 }, (_, k) => (
              <span key={k} className={s.tick} data-major={k % 5 === 0} style={{ top: `${k * 2.5}%` }}>
                {k % 5 === 0 && <em>{String(k * 25).padStart(4, "0")}</em>}
              </span>
            ))}
          </div>
          <span className={s.reading}>
            <i />
            <b className="num">{block ? <Scramble value={`#${block.toLocaleString("en-US")}`} ms={1200} delay={2200} /> : "#…"}</b>
          </span>
        </div>

        {/* Level line + live readings */}
        <div className={`${s.level} ${s.fade2}`} aria-hidden />
        <div className={`${s.readings} ${s.fade2}`}>
          <span className={s.mono}>CHAIN 4663</span>
          <span className={s.mono}>
            {g.slot} {slot} UTC
          </span>
          <span className={`${s.mono} num`}>{clock}</span>
          <span className={s.mono}>{g.topWord}</span>
        </div>

        <div className={s.fade}>
          <p className={`${s.mono} ${s.tl}`}>
            <ScrambleText text={g.brandTag} delay={200} />
          </p>
          <div className={s.headline}>
            <h1 className="sr-only">
              {g.lead} {g.words[0]}
            </h1>
            <p className={s.lead} aria-hidden>
              {g.lead}
            </p>
            <p className={s.big} aria-hidden>
              <Cycler words={g.words} />
            </p>
          </div>
          <div className={s.bl}>
            <p className={s.mono}>
              <ScrambleText text={g.tr1} delay={350} />
              <br />
              <ScrambleText text={g.tr2} delay={450} />
            </p>
            <Link href={`/${lang}/app`} className={s.pill}>
              <ScrambleText text={g.cta} delay={600} />
              <span className={s.arrow} aria-hidden>
                →
              </span>
            </Link>
          </div>
        </div>

        {/* Portrait card hanging on the plumb line; grows on scroll */}
        <div className={s.cardWrap}>
          <span className={s.corner} data-c="tl" aria-hidden />
          <span className={s.corner} data-c="tr" aria-hidden />
          <span className={s.corner} data-c="bl" aria-hidden />
          <span className={s.corner} data-c="br" aria-hidden />
          <div className={s.card}>
            <LotVideo className={s.imgLot} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className={s.imgRoom} src="/img/room-wide.webp" width={1584} height={672} alt="" aria-hidden decoding="async" />
            <span className={s.live}>
              <i /> LIVE
            </span>
          </div>
        </div>
      </div>

    </section>
  );
}
