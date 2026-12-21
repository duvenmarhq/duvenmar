import { Shell, Block } from "@/components/page/Shell";
import { RpcHealth } from "@/components/live/Live";
import { loadPage, pageMeta } from "@/lib/page";
import u from "@/components/page/ui.module.css";

export const generateMetadata = ({ params }: PageProps<"/[lang]/status">) => pageMeta(params, "status", "/status");

export default async function Status({ params }: PageProps<"/[lang]/status">) {
  const { lang, t } = await loadPage(params);
  const s = t.pg.status;
  const parts: [string, string, React.ReactNode][] = [
    [s.web, "duvenmar", <span key="w" className="ui-badge" data-s="ok">{s.ok}</span>],
    [s.rpc, "robinhood-rpc.publicnode.com", <RpcHealth key="r" ok={s.ok} down={s.down} latency={s.latency} />],
    [s.gateway, "OpenRouter adapter", <span key="g" className="ui-badge">{s.notYet}</span>],
    [s.indexer, "Pons tokens · RPC", <span key="i" className="ui-badge">{s.notYet}</span>],
    [s.keeper, "settle · sweep", <span key="k" className="ui-badge">{s.notYet}</span>],
  ];
  return (
    <Shell lang={lang} t={t} tone="proof" no="S" kicker={s.kicker} title={s.title} lede={s.lede}>
      <Block no="01" title={s.kicker}>
        <div>
          {parts.map(([name, sub, badge]) => (
            <div key={name} className={u.row}>
              <div>
                {name}
                <p className="num">{sub}</p>
              </div>
              {badge}
            </div>
          ))}
        </div>
      </Block>
      <Block no="02" title={s.incidents}>
        <p className={u.prose}>{s.noIncidents}</p>
      </Block>
    </Shell>
  );
}
