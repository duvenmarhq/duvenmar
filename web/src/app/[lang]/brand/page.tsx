import { Shell, Block } from "@/components/page/Shell";
import { loadPage, pageMeta } from "@/lib/page";
import u from "@/components/page/ui.module.css";
import b from "./brand.module.css";

export const generateMetadata = ({ params }: PageProps<"/[lang]/brand">) => pageMeta(params, "brand", "/brand");

const MARKS = [
  ["lot-mark-on-ink", "On ink", "#0b0f0d"],
  ["lot-mark-on-bone", "On bone", "#ece8de"],
  ["lot-mark-brass", "Brass", "#141a17"],
  ["lot-mark-mono-bone", "Mono bone", "#0b0f0d"],
  ["lot-mark-mono-ink", "Mono ink", "#ece8de"],
];
const COLORS = [
  ["Ink", "#0B0F0D", "Background"],
  ["Panel", "#141A17", "Surfaces"],
  ["Bone", "#ECE8DE", "Text · 15.8:1"],
  ["Gray", "#8C928C", "Secondary · 6.1:1"],
  ["Brass", "#DCC48A", "The one accent · 11.3:1"],
  ["Proof", "#5FCB8E", "Status only · 9.6:1"],
];
const POSES = [
  ["p1-still", "Still"],
  ["p2-swing", "Swing"],
  ["p3-verified", "Verified"],
  ["p4-point", "Point"],
  ["p5-peek", "Peek"],
  ["p6-inspect", "Inspect"],
  ["p7-present", "Present"],
  ["p8-idle", "Idle"],
];
const RULES = [
  "Lot never has a mouth, legs, brows or text on the body.",
  "Lot always hangs from a thread. Lot never stands on the ground.",
  "Lot never speaks: no speech bubbles, no copy in Lot's voice.",
  "One Lot per screen. Outside the hero, Lot is at most a third of the viewport tall.",
  "Brass is the only accent. One brass moment per screen.",
  "Keep the clear space around the mark equal to the cap's height.",
];

export default async function Brand({ params }: PageProps<"/[lang]/brand">) {
  const { lang, t } = await loadPage(params);
  const p = t.pg.brand;
  return (
    <Shell lang={lang} t={t} tone="brass" no="B" kicker={p.kicker} title={p.title} lede={p.lede} lot="lot-p1-still">
      <Block no="01" title="Mark">
        <div className={b.marks}>
          {MARKS.map(([file, name, bg]) => (
            <a key={file} href={`/brand/${file}.svg`} download className={b.mark} style={{ background: bg }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/brand/${file}.svg`} alt={`Lot mark, ${name}`} width={88} height={88} />
              <span className="mono">{name} · SVG ↓</span>
            </a>
          ))}
        </div>
      </Block>
      <Block no="02" title="Colour">
        <div className={b.colors}>
          {COLORS.map(([name, hex, use]) => (
            <div key={hex} className={b.color}>
              <i style={{ background: hex }} />
              <p>{name}</p>
              <p className="num mono">{hex}</p>
              <p className={u.note}>{use}</p>
            </div>
          ))}
        </div>
      </Block>
      <Block no="03" title="Type">
        <div className={b.type}>
          <p className={b.display}>Every price, plumb.</p>
          <p className="mono">Zalando Sans 300 / 400 / 500 · display and text</p>
          <p className={b.monoSample}>#143,456,459 · 16:24:13 UTC · $0.0090</p>
          <p className="mono">Reddit Mono 400 / 500 · numbers, labels, data</p>
        </div>
      </Block>
      <Block no="04" title="Lot">
        <div className={b.poses}>
          {POSES.map(([file, name], i) => (
            <figure key={file}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/img/lot-${file}.webp`} alt={`Lot, pose: ${name}`} width={504} height={504} loading="lazy" />
              <figcaption className="mono">
                P{i + 1} · {name}
              </figcaption>
            </figure>
          ))}
        </div>
      </Block>
      <Block no="05" title="Rules">
        <ol className={b.rules}>
          {RULES.map((r, i) => (
            <li key={r}>
              <span className="num">{String(i + 1).padStart(2, "0")}</span>
              {r}
            </li>
          ))}
        </ol>
      </Block>
    </Shell>
  );
}
