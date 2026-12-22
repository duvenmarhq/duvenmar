import { Shell, Block } from "@/components/page/Shell";
import { LiveBlock, LiveSupply, LiveGas } from "@/components/live/Live";
import { VerifyForm } from "./VerifyForm";
import { LossScale, MerklePath } from "./ProofArt";
import { loadPage, pageMeta } from "@/lib/page";
import { EXPLORER } from "@/lib/site";
import u from "@/components/page/ui.module.css";

const USDG = "0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168";
const VAULT = "0x90C934F0CD6DA14C2BA26Ed7C3247de4a0620646";
export const generateMetadata = ({ params }: PageProps<"/[lang]/proof">) => pageMeta(params, "proof", "/proof");

export default async function Proof({ params }: PageProps<"/[lang]/proof">) {
  const { lang, t } = await loadPage(params);
  const p = t.pg.proof;
  return (
    <Shell lang={lang} t={t} tone="proof" no="P" kicker={p.kicker} title={p.title} lede={p.lede} lot="lot-p3-verified">
      <Block no="01" title={p.live}>
        <dl className={u.kv}>
          <div>
            <dt>{p.block}</dt>
            <dd>
              <LiveBlock />
            </dd>
          </div>
          <div>
            <dt>{p.supply}</dt>
            <dd>
              <LiveSupply />
            </dd>
          </div>
          <div>
            <dt>{p.gas}</dt>
            <dd>
              <LiveGas />
            </dd>
          </div>
        </dl>
      </Block>
      <Block no="02" title={p.contracts}>
        <dl className={u.kv}>
          <div>
            <dt>{p.vault}</dt>
            <dd>
              <a className={u.line} href={`${EXPLORER}/address/${VAULT}`} target="_blank" rel="noopener noreferrer">
                {VAULT.slice(0, 10)}…{VAULT.slice(-8)} ↗
              </a>
            </dd>
          </div>
          <div>
            <dt>{p.source}</dt>
            <dd>
              <a className={u.line} href={`https://repo.sourcify.dev/4663/${VAULT}`} target="_blank" rel="noopener noreferrer">
                {p.sourceVal} ↗
              </a>
            </dd>
          </div>
          <div>
            <dt>{p.usdg}</dt>
            <dd>
              <a className={u.line} href={`${EXPLORER}/address/${USDG}`} target="_blank" rel="noopener noreferrer">
                {USDG.slice(0, 10)}…{USDG.slice(-8)} ↗
              </a>
            </dd>
          </div>
          <div>
            <dt>{p.chain}</dt>
            <dd>Robinhood Chain · 4663</dd>
          </div>
        </dl>
      </Block>
      <Block no="03" title={p.limits}>
        <dl className={`${u.kv} ${u.gauge}`}>
          {[
            [p.capAcc, "20 USDG"],
            [p.capHour, "100 USDG"],
            [p.lag, "3 h"],
            [p.delay, "3 h"],
            [p.slot, "1 h"],
            [p.upgrade, p.none],
            [p.renounce, p.disabled],
          ].map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </Block>
      <Block no="04" title={p.loss}>
        <LossScale t={p.lossScale} />
        <p className={u.prose} style={{ marginTop: 24 }}>
          {p.lossBody}
        </p>
      </Block>
      <Block no="05" title={p.verify}>
        <p className={u.prose} style={{ marginBottom: 24 }}>
          {p.verifyBody}
        </p>
        <MerklePath t={p.merkle} />
        <VerifyForm labels={{ slot: p.slotLabel, record: p.recordLabel, btn: p.verifyBtn, off: p.verifyOff }} />
      </Block>
      <Block no="06" title={p.reviews}>
        <p className={u.prose} style={{ marginBottom: 24 }}>
          {p.reviewsBody}
        </p>
        <dl className={u.kv}>
          {[
            ["Review round 1", "1 high, 2 medium, fixed"],
            ["Review round 2", "0 high, 0 medium"],
            ["Security audit (focused)", "No new findings"],
            ["Tests", "35 passing, 8 invariants"],
            ["Invariant campaign", "65,536 calls"],
            ["Fork test on 4663", "Real USDG, passing"],
            ["External audit", "None yet"],
          ].map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </Block>
    </Shell>
  );
}
