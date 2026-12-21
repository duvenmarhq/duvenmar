import Link from "next/link";
import s from "./not-found.module.css";

/* Rendered inside the locale layout; params are not available here, so links go to the locale root via "/". */
export default function NotFound() {
  return (
    <main id="main" className={s.wrap} data-theme="dark">
      <div className={s.swing} aria-hidden>
        <span className={s.thread} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/img/lot-p2-swing.webp" alt="" width={504} height={504} />
      </div>
      <p className="mono">404</p>
      <h1 className={s.h1}>Off plumb.</h1>
      <p className={s.lede}>This page does not exist. Lot is still swinging.</p>
      <Link href="/" className={s.btn}>
        Back home →
      </Link>
    </main>
  );
}
