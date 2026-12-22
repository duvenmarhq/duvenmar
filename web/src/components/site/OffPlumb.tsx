import Link from "next/link";
import s from "./OffPlumb.module.css";

/** The 404 body: Lot hangs off its own thread and keeps swinging. */
export function OffPlumb({ home = "/" }: { home?: string }) {
  return (
    <main id="main" className={s.wrap} data-theme="dark">
      <div className={s.swing} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/img/lot-p2-swing.webp" alt="" width={504} height={504} />
      </div>
      <p className="mono">404</p>
      <h1 className={s.h1}>Off plumb.</h1>
      <p className={s.lede}>This page does not exist. The plumb bob is still swinging.</p>
      <Link href={home} className={s.btn}>
        Back home <span aria-hidden>→</span>
      </Link>
    </main>
  );
}
