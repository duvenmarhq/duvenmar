import { Shell, Block } from "@/components/page/Shell";
import { LiveBlock, LiveGas, LiveSupply, SlotCountdown } from "@/components/live/Live";
import { loadPage, pageMeta } from "@/lib/page";
import u from "@/components/page/ui.module.css";

export const generateMetadata = ({ params }: PageProps<"/[lang]/analytics">) => pageMeta(params, "analytics", "/analytics");

export default async function Analytics({ params }: PageProps<"/[lang]/analytics">) {
  const { lang, t } = await loadPage(params);
  const a = t.pg.analytics;
  return (
    <Shell lang={lang} t={t} tone="night" no="A" kicker={a.kicker} title={a.title} lede={a.lede}>
      <Block no="01" title={a.usage}>
        <div className={u.tiles}>
          {[a.tasks, a.steps, a.charged, a.wallets, a.roots].map((k) => (
            <div key={k} className={u.tile}>
              <small className="mono">{k}</small>
              <b style={{ color: "var(--muted)" }}>—</b>
              <small>{a.atLaunch}</small>
            </div>
          ))}
        </div>
      </Block>
      <Block no="02" title={a.network}>
        <div className={u.tiles}>
          <div className={u.tile}>
            <small className="mono">{a.block}</small>
            <b>
              <LiveBlock />
            </b>
          </div>
          <div className={u.tile}>
            <small className="mono">{a.gas}</small>
            <b>
              <LiveGas />
            </b>
          </div>
          <div className={u.tile}>
            <small className="mono">{a.supply}</small>
            <b style={{ fontSize: 24 }}>
              <LiveSupply />
            </b>
          </div>
          <div className={u.tile}>
            <small className="mono">{a.slot}</small>
            <b>
              <SlotCountdown />
            </b>
          </div>
        </div>
      </Block>
      <Block no="03" title={a.method}>
        <p className={u.prose}>{a.methodBody}</p>
      </Block>
    </Shell>
  );
}
