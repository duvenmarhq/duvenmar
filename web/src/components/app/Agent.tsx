"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { useDefaults } from "@/lib/defaults";
import { gw, GwError, usd as fmtMicro, type StepEv, type TaskView } from "@/lib/gateway";
import { splitAnswer } from "@/lib/answer";
import { useSession } from "@/lib/wallet/Session";
import { useWallet } from "@/lib/wallet/WalletProvider";
import u from "./ui.module.css";
import a from "./Agent.module.css";
import { HourStrip } from "./HourStrip";
import { ShareReport } from "./ShareReport";

type Row = { n: number; kind: string; name: string; tokens: number; provider: number; paid: number; state: "running" | "done" | "wait"; error?: string | null };
type View = { tag: "example" | "live"; id?: string; task: string; tier: string; rows: Row[]; status: string; answer: string | null; sources: string[]; found?: string[]; plan: string[] };

/* Worked example about Duvenmar itself, so every statement in it is true. Prices are illustrative. */
const EX_PLAN = ["Read the Duvenmar docs on records and settlement", "Check the Vault status on Robinhood Chain", "Write a short answer with sources"];
const EX_ROWS: Row[] = [
  { n: 1, kind: "Fast", name: "Plan", tokens: 1240, provider: 0.0004, paid: 432, state: "wait" },
  { n: 2, kind: "File", name: "Read docs · records", tokens: 0, provider: 0, paid: 0, state: "wait" },
  { n: 3, kind: "Chain", name: "Vault status", tokens: 0, provider: 0, paid: 0, state: "wait" },
  { n: 4, kind: "Fast", name: "Answer", tokens: 3980, provider: 0.0013, paid: 1404, state: "wait" },
];
const EX_ANSWER =
  "Every hour with usage, the keeper commits one Merkle root of that hour's records, the hour's total and the previous root to the Vault. Empty hours are skipped. Charges are capped in code at 20 USDG per wallet and 100 USDG for everyone per hour, and an hour can be settled at most 3 hours late. The Vault is live on Robinhood Chain, and its first root was committed on 22 December 2026.";
const FILE_TYPES: Record<string, string> = { txt: "text/plain", md: "text/markdown", csv: "text/csv", json: "application/json" };
const usd4 = (n: number) => `$${n.toFixed(4)}`;

export function Agent({ lang, t }: { lang: Locale; t: Dictionary["app"] }) {
  const g = t.agent;
  const def = useDefaults();
  const ss = useSession();
  const w = useWallet();
  const [task, setTask] = useState("");
  const [tier, setTier] = useState<number | null>(null);
  const [cap, setCap] = useState<string | null>(null);
  const [tools, setTools] = useState([true, true, false]);
  const [view, setView] = useState<View | null>(null);
  const [exN, setExN] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [history, setHistory] = useState<TaskView[]>([]);
  const [busy, setBusy] = useState(false);
  const [files, setFiles] = useState<{ id: string; name: string }[]>([]);
  const [fileErr, setFileErr] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const es = useRef<EventSource | null>(null);
  const tierV = tier ?? def.tier;
  const capV = cap ?? def.cap;
  const capN = Number(capV.replace(",", ".")) || 0;

  const online = !!ss.health;
  const free = online && !ss.signedIn && !w.address && (ss.me?.freeLeft ?? 0) > 0;
  const canRun = online && (ss.signedIn || free) && task.trim().length >= 3;
  const live = view?.tag === "live" && ["queued", "running"].includes(view.status);
  const exRunning = view?.tag === "example" && exN <= EX_ROWS.length && view.status === "running";

  const loadHistory = useCallback(() => {
    if (ss.signedIn) gw.tasks().then((r) => setHistory(r.tasks)).catch(() => {});
  }, [ss.signedIn]);
  useEffect(loadHistory, [loadHistory]);
  useEffect(() => () => es.current?.close(), []);

  // "/" focuses the composer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || (e.target as HTMLElement).closest("input, textarea")) return;
      e.preventDefault();
      box.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Example replay: one step every 900 ms.
  useEffect(() => {
    if (view?.tag !== "example" || view.status !== "running") return;
    const id = setTimeout(() => {
      if (exN >= EX_ROWS.length) {
        setView((v) => (v ? { ...v, status: "done", answer: EX_ANSWER } : v));
        return;
      }
      setExN((n) => n + 1);
    }, exN === 0 ? 600 : 900);
    return () => clearTimeout(id);
  }, [view, exN]);

  const exampleRows = EX_ROWS.map((r, i) => ({ ...r, state: (i < exN ? "done" : i === exN && view?.status === "running" ? "running" : "wait") as Row["state"] }));
  const rows = view?.tag === "live" ? view.rows : exampleRows;
  const total = rows.filter((r) => r.state === "done").reduce((s, r) => s + r.paid, 0) / 1e6;
  const shown = view?.answer ? (view.tag === "live" ? splitAnswer(view.answer, view.task, view.sources, view.found) : { body: view.answer, sources: [] }) : null;
  const srcLabel = { read: g.srcRead, found: g.srcFound, cited: g.srcCited };
  const pct = capN ? Math.min(100, (total / capN) * 100) : 0;

  const follow = (id: string, text: string, tierName: string) => {
    es.current?.close();
    setView({ tag: "live", id, task: text, tier: tierName, rows: [], status: "queued", answer: null, sources: [], plan: [] });
    const src = new EventSource(`/api/tasks/${id}/events`);
    es.current = src;
    src.addEventListener("step", (e) => {
      const d = JSON.parse((e as MessageEvent).data) as StepEv;
      setView((v) => {
        if (!v || v.id !== id) return v;
        const rows = v.rows.filter((r) => r.n !== d.n);
        rows.push({ n: d.n, kind: d.kind, name: d.name, tokens: d.tokens ?? 0, provider: d.provider ?? 0, paid: d.paid ?? 0, state: d.state, error: d.error });
        rows.sort((x, y) => x.n - y.n);
        const plan = !v.plan.length && d.state === "done" && d.text && d.n === 1 ? [d.text] : v.plan;
        return { ...v, rows, plan, status: "running" };
      });
    });
    src.addEventListener("status", (e) => {
      const d = JSON.parse((e as MessageEvent).data) as { status: string; answer?: string; sources?: string[]; found?: string[] };
      setView((v) => (v && v.id === id ? { ...v, status: d.status, answer: d.answer ?? v.answer, sources: d.sources ?? v.sources, found: d.found ?? v.found } : v));
      if (!["queued", "running"].includes(d.status)) {
        src.close();
        ss.refresh();
        loadHistory();
      }
    });
  };

  const attach = async (list: FileList | null) => {
    setFileErr(null);
    setUploading(true);
    let room = 5 - files.length;
    for (const f of Array.from(list ?? [])) {
      const type = FILE_TYPES[f.name.split(".").pop()?.toLowerCase() ?? ""];
      if (!type || f.size > 10 * 1024 * 1024 || !f.size || room < 1) {
        setFileErr(g.file.bad);
        continue;
      }
      try {
        const { id, name } = await gw.upload(f, type);
        room--;
        setFiles((x) => [...x, { id, name }]);
      } catch (e) {
        setFileErr(e instanceof GwError && e.code === "file_quota" ? g.file.full : g.file.failed);
      }
    }
    setUploading(false);
    if (picker.current) picker.current.value = "";
  };

  const runLive = async () => {
    setErr(null);
    setBusy(true);
    try {
      const { id } = await gw.createTask({ text: task.trim(), tier: free ? 0 : tierV, cap: capN, tools: { chain: tools[0], web: tools[1], file: tools[2] && files.length > 0 }, files: tools[2] ? files.map((f) => f.id) : [] });
      follow(id, task.trim(), g.tiers[free ? 0 : tierV]);
    } catch (e) {
      setErr(e instanceof GwError ? e.code : "unavailable");
    } finally {
      setBusy(false);
    }
  };
  const play = () => {
    es.current?.close();
    setTask(g.examples[0]);
    setExN(0);
    setView({ tag: "example", task: g.examples[0], tier: g.tiers[0], rows: [], status: "running", answer: null, sources: [], plan: EX_PLAN });
  };
  // Arriving from "Run a task" before launch: show what a run looks like straight away.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("example") !== "1") return;
    window.history.replaceState(null, "", window.location.pathname);
    const id = setTimeout(() => play(), 700);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const stop = () => {
    if (view?.tag === "live" && view.id) gw.stop(view.id).catch(() => {});
    else setView((v) => (v ? { ...v, status: "stopped" } : v));
  };
  const raise = async () => {
    if (!view?.id) return;
    const next = Math.max(capN, (view.rows.reduce((s, r) => s + r.paid, 0) / 1e6) * 2, 0.5);
    setCap(String(next.toFixed(2)));
    await gw.cont(view.id, next).catch((e) => setErr(e instanceof GwError ? e.code : "unavailable"));
    follow(view.id, view.task, view.tier);
  };

  const hint = !online
    ? g.offline
    : ss.signedIn
      ? null
      : free
        ? g.freeTry
        : !w.address && ss.me?.freeLeft === 0
          ? g.freeUsed
          : g.signInToRun;
  const statusText: Record<string, string> = { running: g.running, queued: g.running, done: g.done, stopped: g.stopped, failed: g.failed, paused_cap: g.paused_cap, paused_balance: g.paused_balance, paused_hour: g.paused_hour };
  const errText = err === "free_used" ? g.freeUsed : err === "sign_in" ? g.signInToRun : err ? (g.errs[err as keyof typeof g.errs] ?? g.errs.other) : null;

  return (
    <>
      <div className={u.head}>
        <h1 className={u.h1}>{g.title}</h1>
        <span className={`${u.mut} ${a.kbd}`}>{g.shortcut}</span>
      </div>
      <div className={u.grid}>
        <div className={u.stack}>
          <section className={`${u.card} ${a.composer}`} aria-label={g.title}>
            <textarea
              id="duven-task"
              ref={box}
              className={a.box}
              value={task}
              onChange={(e) => setTask(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && canRun && !live) runLive();
              }}
              placeholder={g.placeholder}
              rows={3}
              maxLength={4000}
              aria-label={g.placeholder}
            />
            <div className={a.chips}>
              {g.examples.map((x) => (
                <button key={x} className={u.chip} onClick={() => setTask(x)} aria-pressed={task === x}>
                  {x}
                </button>
              ))}
            </div>
            <div className={a.controls}>
              <div className={a.ctl}>
                <span className={u.label}>{g.tier}</span>
                <div className={u.seg} role="group" aria-label={g.tier}>
                  {g.tiers.map((x, i) => (
                    <button key={x} aria-pressed={(free ? 0 : tierV) === i} disabled={free && i > 0} onClick={() => setTier(i)}>
                      {x}
                    </button>
                  ))}
                </div>
              </div>
              <div className={a.ctl}>
                <span className={u.label}>{g.tools}</span>
                <div className={u.seg} role="group" aria-label={g.tools}>
                  {g.toolNames.map((x, i) => (
                    <button key={x} aria-pressed={tools[i]} onClick={() => setTools((ts) => ts.map((v, k) => (k === i ? !v : v)))}>
                      {x}
                    </button>
                  ))}
                </div>
              </div>
              <label className={a.ctl}>
                <span className={u.label}>{g.cap}</span>
                <span className={a.cap}>
                  $
                  <input inputMode="decimal" value={capV} onChange={(e) => setCap(e.target.value.replace(/[^\d.,]/g, ""))} aria-label={g.cap} />
                </span>
              </label>
            </div>
            {tools[2] && (
              <div className={a.files}>
                <input ref={picker} type="file" hidden multiple accept=".txt,.md,.csv,.json" onChange={(e) => attach(e.target.files)} aria-label={g.file.add} />
                <button className={u.ghost} disabled={!ss.signedIn || uploading || files.length >= 5} onClick={() => picker.current?.click()}>
                  {uploading ? g.file.busy : `+ ${g.file.add}`}
                </button>
                {files.map((f) => (
                  <span key={f.id} className={a.fileChip}>
                    <span>{f.name}</span>
                    <button onClick={() => setFiles((x) => x.filter((y) => y.id !== f.id))} aria-label={`${g.file.remove} ${f.name}`}>
                      ×
                    </button>
                  </span>
                ))}
                <p className={fileErr ? u.errMsg : u.mut} role={fileErr ? "alert" : undefined}>
                  {fileErr ?? (ss.signedIn ? g.file.hint : g.signInToRun)}
                </p>
              </div>
            )}
            <div className={a.runRow}>
              <p className={errText ? u.errMsg : u.mut} role={errText ? "alert" : undefined}>
                {errText || hint || "\u00a0"}
              </p>
              <div className={a.runBtns}>
                {live || exRunning ? (
                  <button className={u.ghost} onClick={stop}>
                    ■ {g.stop}
                  </button>
                ) : (
                  <button className={u.ghost} onClick={play}>
                    ▷ {g.example}
                  </button>
                )}
                <button
                  className={u.btn}
                  aria-disabled={!canRun || live || busy}
                  title={!canRun && !live && !busy ? g.runWhy : undefined}
                  onClick={() => (canRun && !live && !busy ? runLive() : document.getElementById("duven-task")?.focus())}
                >
                  {g.run} <kbd className={a.kbd}>⌘↵</kbd>
                </button>
              </div>
            </div>
          </section>

          {view && (
            <section className={`${u.card} ${a.run}`} aria-live="polite">
              <div className={u.cardH}>
                {view.tag === "example" ? (
                  <span className="ui-badge" data-s="warn">
                    {g.exampleTag}
                  </span>
                ) : (
                  <span className="ui-badge" data-s={view.status === "done" ? "ok" : view.status.startsWith("paused") || view.status === "failed" ? "err" : "warn"}>
                    {statusText[view.status] ?? view.status}
                  </span>
                )}
                <span className="num">{view.tier}</span>
              </div>
              <h2 className={a.task}>{view.task}</h2>
              {view.plan.length > 0 && (
                <div className={a.block}>
                  <p className={u.label}>{g.plan}</p>
                  {view.tag === "example" ? (
                    <ol className={a.plan}>
                      {view.plan.map((p) => (
                        <li key={p} lang="en">
                          {p}
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className={a.planText}>{view.plan[0]}</p>
                  )}
                </div>
              )}
              <div className={a.block}>
                <p className={u.label}>{g.steps}</p>
                <ol className={a.steps}>
                  {rows.map((s) => (
                    <li key={s.n} data-state={s.state}>
                      <i aria-hidden />
                      <span className="num">{String(s.n).padStart(2, "0")}</span>
                      <span lang="en">
                        {s.name}
                        {s.error ? <small className={u.mut}> · {s.error}</small> : null}
                      </span>
                      <em>{s.kind}</em>
                    </li>
                  ))}
                </ol>
              </div>
              {view.status === "paused_cap" && (
                <div className={a.runBtns}>
                  <button className={u.btn} onClick={raise}>
                    {g.raise}
                  </button>
                </div>
              )}
              {shown && (
                <div className={a.block}>
                  <p className={u.label}>{g.answer}</p>
                  <p className={a.answer} lang={view.tag === "example" ? "en" : undefined}>
                    {shown.body}
                  </p>
                  <p className={u.label} style={{ marginTop: 18 }}>
                    {g.sources}
                  </p>
                  <ul className={a.sources}>
                    {view.tag === "example" ? (
                      <>
                        <li>
                          <Link href={`/${lang}/docs#records`}>duvenmar · docs · records</Link>
                        </li>
                        <li>
                          <Link href={`/${lang}/proof`}>duvenmar · proof</Link>
                        </li>
                        <li>
                          <span>Robinhood Chain · eth_getCode (Vault)</span>
                        </li>
                      </>
                    ) : (
                      shown.sources.map(({ url, state }) => (
                        <li key={url}>
                          {state !== "cited" && /^https?:\/\//.test(url) ? (
                            <a href={url} title={url} target="_blank" rel="noopener noreferrer nofollow ugc">
                              {url.replace(/^https?:\/\//, "").slice(0, 60)} · {srcLabel[state]} ↗
                            </a>
                          ) : (
                            <span>
                              {url.replace(/^https?:\/\//, "")} · {srcLabel[state]}
                            </span>
                          )}
                        </li>
                      ))
                    )}
                  </ul>
                </div>
              )}
              {view.tag === "live" && view.id && view.status === "done" && ss.signedIn && <ShareReport key={view.id} id={view.id} t={g.share} />}
            </section>
          )}
        </div>

        <div className={u.stack}>
          <section className={u.card} aria-label={g.cost}>
            <div className={u.cardH}>
              <span>{g.cost}</span>
              <span className="num">×1.08</span>
            </div>
            <table className={u.table}>
              <thead>
                <tr>
                  <th>#</th>
                  <th>{g.provider}</th>
                  <th style={{ textAlign: "right" }}>{g.youPay}</th>
                </tr>
              </thead>
              <tbody>
                {!view && (
                  <tr>
                    <td colSpan={3} className={a.costEmpty}>
                      {g.costEmpty}
                    </td>
                  </tr>
                )}
                {view && rows.map((s) => {
                  const on = s.state === "done";
                  return (
                    <tr key={s.n} className={a.costRow} data-on={on}>
                      <td className="num">
                        {String(s.n).padStart(2, "0")} <span className={u.mut}>{s.kind}</span>
                        <br />
                        <span className={u.mut}>{on && s.tokens ? `${s.tokens.toLocaleString("en-US")} ${g.tokens}` : on ? g.free : "·"}</span>
                      </td>
                      <td className="num">{on ? usd4(s.provider) : "·"}</td>
                      <td className="num" style={{ textAlign: "right" }}>
                        {on ? fmtMicro(s.paid) : "·"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className={a.total}>
              <span>{g.total}</span>
              <b className="num">{usd4(total)}</b>
            </div>
            <div className={a.capBar} aria-hidden>
              <i style={{ width: `${pct}%` }} />
            </div>
            <p className={u.mut}>
              <span className="num">{usd4(Math.max(0, capN - total))}</span> {g.capLeft} (${capV || "0"})
            </p>
          </section>

          <section className={u.card} aria-label={g.history}>
            <div className={u.cardH}>
              <span>{g.history}</span>
              <span className="num">{history.length}</span>
            </div>
            {history.length ? (
              <ul className={a.hist}>
                {history.slice(0, 12).map((h) => (
                  <li key={h.id}>
                    <button
                      onClick={async () => {
                        const full = await gw.task(h.id).catch(() => null);
                        if (full) follow(full.id, full.text, full.tier);
                      }}
                    >
                      <span>{h.text}</span>
                      <span className="num">
                        {fmtMicro(h.spent)} · {statusText[h.status] ?? h.status}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={u.mut}>{g.historyEmpty}</p>
            )}
          </section>
        </div>
      </div>
      <HourStrip lang={lang} t={g.hour} />
    </>
  );
}
