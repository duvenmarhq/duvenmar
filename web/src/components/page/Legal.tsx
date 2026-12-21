import type { ReactNode } from "react";
import u from "./ui.module.css";

/** Long-form English body with a dated header. */
export function Legal({ updated, children }: { updated: string; children: ReactNode }) {
  return (
    <article className={u.prose} lang="en" style={{ padding: "72px 0", maxWidth: 720 }}>
      <p className="mono">Last updated {updated} · draft</p>
      {children}
    </article>
  );
}
