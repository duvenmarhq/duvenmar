import { Shell, Block } from "@/components/page/Shell";
import { loadPage, pageMeta } from "@/lib/page";
import { EXPLORER, REPO_URL, VAULT } from "@/lib/site";
import u from "@/components/page/ui.module.css";

export const generateMetadata = ({ params }: PageProps<"/[lang]/links">) => pageMeta(params, "links", "/links");

export default async function Links({ params }: PageProps<"/[lang]/links">) {
  const { lang, t } = await loadPage(params);
  const p = t.pg.links;
  const rows: [string, string, string | null][] = [
    ["Website", "This site", `/${lang}`],
    ["GitHub", "Source code, MIT license", REPO_URL],
    ["Vault contract", `${VAULT} · Robinhood Chain`, `${EXPLORER}/address/${VAULT}`],
    ["X", "Published at launch", null],
    ["Telegram", "Published at launch", null],
  ];
  return (
    <Shell lang={lang} t={t} tone="hero" no="↗" kicker={p.kicker} title={p.title} lede={p.lede} lot="lot-p4-point">
      <Block no="01" title={p.kicker}>
        <div>
          {rows.map(([name, sub, href]) => (
            <div key={name} className={u.row}>
              <div>
                {name}
                <p style={{ overflowWrap: "anywhere" }}>{sub}</p>
              </div>
              {href ? (
                <a className={u.ghost} href={href} {...(href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                  Open
                </a>
              ) : (
                <span className="ui-badge">Soon</span>
              )}
            </div>
          ))}
        </div>
      </Block>
    </Shell>
  );
}
