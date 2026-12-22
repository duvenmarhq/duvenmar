import type { Dictionary } from "@/i18n/dictionaries";
import p from "./proof.module.css";

type P = Dictionary["pg"]["proof"];

/** Worst case if the keeper key leaks: six hourly slots, each capped in code. */
export function LossScale({ t }: { t: P["lossScale"] }) {
  const rows = [
    { label: t.wallet, cap: 20, total: 120 },
    { label: t.all, cap: 100, total: 600 },
  ];
  return (
    <div className={p.loss}>
      {rows.map((r) => (
        <div key={r.label} className={p.lossRow}>
          <div className={p.lossHead}>
            <span className="mono">{r.label}</span>
            <b className="num">
              {r.total}
              <small>USDG</small>
            </b>
          </div>
          <ol className={p.hours} aria-label={`${r.cap} USDG ${t.perHour} × 6`}>
            {Array.from({ length: 6 }, (_, i) => (
              <li key={i} style={{ animationDelay: `${i * 90}ms` }}>
                <span className="num">+{r.cap}</span>
                <i aria-hidden />
                <small className="num">
                  {t.hour}
                  {i + 1}
                </small>
              </li>
            ))}
          </ol>
        </div>
      ))}
      <p className={p.lossNote}>{t.slots}</p>
    </div>
  );
}

/** A record climbing its Merkle proof to the hour's root. Leaf 3 of 8; its three siblings are the proof. */
export function MerklePath({ t }: { t: P["merkle"] }) {
  const W = 640;
  const H = 300;
  const lv = [250, 175, 100, 30];
  const xs = (n: number) => Array.from({ length: n }, (_, i) => ((i + 0.5) * W) / n);
  const path = [2, 1, 0, 0];
  const sib = [3, 0, 1];
  return (
    <figure className={p.merkle}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.caption}>
        {[8, 4, 2].map((n, l) =>
          xs(n).map((x, i) => {
            const px = xs(n / 2)[Math.floor(i / 2)];
            const on = path[l] === i && path[l + 1] === Math.floor(i / 2);
            return <line key={`${l}-${i}`} x1={x} y1={lv[l] - 9} x2={px} y2={lv[l + 1] + 9} className={on ? p.edgeOn : p.edge} pathLength={1} />;
          }),
        )}
        {[8, 4, 2, 1].map((n, l) =>
          xs(n).map((x, i) => {
            const isPath = path[l] === i;
            const isSib = l < 3 && sib[l] === i;
            const cls = l === 3 ? p.nodeRoot : isPath ? p.nodeOn : isSib ? p.nodeSib : p.node;
            return <rect key={`n${l}-${i}`} x={x - 22} y={lv[l] - 9} width={44} height={18} rx={9} className={cls} />;
          }),
        )}
        <text x={xs(8)[2]} y={H - 12} textAnchor="middle" className={p.lblOn}>
          {t.leaf}
        </text>
        <text x={xs(2)[1] + 34} y={lv[2] + 4} className={p.lbl}>
          {t.sibling}
        </text>
        <text x={W / 2 + 34} y={lv[3] + 4} className={p.lblOn}>
          {t.root}
        </text>
      </svg>
      <figcaption className={p.caption}>{t.caption}</figcaption>
    </figure>
  );
}
