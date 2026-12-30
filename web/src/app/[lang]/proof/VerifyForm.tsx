"use client";

import { useState, type FormEvent } from "react";
import u from "@/components/page/ui.module.css";
import { checkRecords, parseRecords, type Check } from "@/lib/merkle";
import type { Dictionary } from "@/i18n/dictionaries";

const hour = (slot: number) => new Date(slot * 3_600_000).toISOString().slice(0, 16).replace("T", " ") + " UTC";

/** Paste an exported record, or the whole export. Hashing and comparing happen in this browser. */
export function VerifyForm({ t }: { t: Dictionary["pg"]["proof"]["check"] }) {
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "bad" | "offline" | Check>("idle");
  const busy = state === "busy";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const list = parseRecords(text);
    if (!list) return setState("bad");
    setState("busy");
    setState(await checkRecords(list).catch(() => "offline" as const));
  };

  return (
    <form className={u.glass} style={{ display: "grid", gap: 16 }} onSubmit={submit}>
      <label className={u.field}>
        <span>{t.label}</span>
        <textarea
          name="record"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setState("idle");
          }}
          placeholder='{"v":1,"id":"…","slot":499613,"paid":"5400",…}'
          spellCheck={false}
          required
        />
      </label>
      <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
        <button className={u.btn} aria-disabled={busy}>
          {busy ? t.busy : t.btn}
        </button>
        <div role="status" className={u.note} style={{ display: "grid", gap: 4, flex: "1 1 260px", minWidth: 0 }}>
          {state === "bad" && <p>{t.bad}</p>}
          {state === "offline" && <p>{t.offline}</p>}
          {typeof state === "object" && (
            <>
              {state.ok > 0 && <p style={{ color: "var(--ok)" }}>{t.ok.replace("{n}", String(state.ok)).replace("{m}", String(state.total))}</p>}
              {state.changed.length > 0 && (
                <p style={{ color: "var(--warn)", overflowWrap: "anywhere" }}>
                  {t.changed.replace("{n}", String(state.changed.length))} {state.changed.slice(0, 3).join(", ")}
                  {state.changed.length > 3 ? "…" : ""}
                </p>
              )}
              {state.waiting > 0 && <p>{t.waiting.replace("{n}", String(state.waiting))}</p>}
              {state.hours.slice(0, 3).map((h) => (
                <p key={h.slot} style={{ overflowWrap: "anywhere" }}>
                  {hour(h.slot)} · {h.root.slice(0, 18)}…{h.root.slice(-8)}
                </p>
              ))}
            </>
          )}
        </div>
      </div>
    </form>
  );
}
