import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import u from "./ui.module.css";

export function Credits({ t }: { lang: Locale; t: Dictionary }) {
  const g = t.app.cr;
  return (
    <>
      <div className={u.head}>
        <h1 className={u.h1}>{g.title}</h1>
        <span className="ui-badge" data-s="warn">
          {g.locked}
        </span>
      </div>
      <section className={u.card} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 32, alignItems: "center" }}>
        <div className={u.stack}>
          <p style={{ fontSize: 20, fontWeight: 300, lineHeight: 1.45, maxWidth: 620 }}>{g.body}</p>
          <ul style={{ display: "grid", gap: 10, listStyle: "none" }}>
            {g.points.map((p) => (
              <li key={p} className={u.mut} style={{ display: "flex", gap: 10 }}>
                <span style={{ color: "var(--accent)" }}>—</span>
                {p}
              </li>
            ))}
          </ul>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/img/lot-p8-idle.webp" alt="" width={220} height={220} style={{ maskImage: "radial-gradient(closest-side,#000 62%,transparent)", opacity: 0.85 }} />
      </section>
    </>
  );
}
