import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { REPO_URL } from "@/lib/site";
import { LotMark } from "./LotMark";
import styles from "./Footer.module.css";

export function Footer({ lang, t, minimal = false }: { lang: Locale; t: Dictionary; minimal?: boolean }) {
  const f = t.footer;
  const cols = [
    { title: f.product, links: [[t.nav.openApp, "/app"], [t.nav.proof, "/proof"], [t.nav.analytics, "/analytics"], [f.status, "/status"]] },
    { title: f.resources, links: [[t.nav.docs, "/docs"], [t.nav.roadmap, "/roadmap"], [f.brand, "/brand"], ["GitHub", REPO_URL]] },
    { title: f.legal, links: [[f.terms, "/terms"], [f.privacy, "/privacy"], [f.security, "/security"]] },
  ];
  return (
    <footer className={styles.footer}>
      <div className={styles.top}>
        <div className={styles.brand}>
          <LotMark size={44} />
          {!minimal && <p className={styles.tag}>{f.tagline}</p>}
        </div>
        {cols.map((c) => (
          <nav key={c.title} aria-label={c.title} className={styles.col}>
            <span className="mono">{c.title}</span>
            {c.links.map(([label, href]) =>
              href.startsWith("http") ? (
                <a key={href} href={href} target="_blank" rel="noopener noreferrer">
                  {label} ↗
                </a>
              ) : (
                <Link key={href} href={`/${lang}${href}`}>
                  {label}
                </Link>
              ),
            )}
          </nav>
        ))}
      </div>
      <div className={styles.bottom}>
        <span className="mono">{f.chain}</span>
        <span className="mono">{f.seed}</span>
        <span className="mono">© 2026 Duvenmar</span>
      </div>
    </footer>
  );
}
