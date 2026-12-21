import { Shell, Block } from "@/components/page/Shell";
import { loadPage, pageMeta } from "@/lib/page";
import u from "@/components/page/ui.module.css";

export const generateMetadata = ({ params }: PageProps<"/[lang]/links">) => pageMeta(params, "links", "/links");

export default async function Links({ params }: PageProps<"/[lang]/links">) {
  const { lang, t } = await loadPage(params);
  const p = t.pg.links;
  const rows: [string, string, string | null][] = [
    ["Website", "This site", `/${lang}`],
    ["X", "Published at launch", null],
    ["Telegram", "Published at launch", null],
    ["Vault contract", "Published at launch", null],
  ];
  return (
    <Shell lang={lang} t={t} tone="hero" no="↗" kicker={p.kicker} title={p.title} lede={p.lede} lot="lot-p4-point">
      <Block no="01" title={p.kicker}>
        <div>
          {rows.map(([name, sub, href]) => (
            <div key={name} className={u.row}>
              <div>
                {name}
                <p>{sub}</p>
              </div>
              {href ? (
                <a className={u.ghost} href={href}>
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
