"use client";

import u from "@/components/page/ui.module.css";

/** Disabled: the in-browser check is not built yet. Records and public reports already list leaf, path and root. */
export function VerifyForm({ labels }: { labels: { slot: string; record: string; btn: string; off: string } }) {
  return (
    <form className={u.glass} style={{ display: "grid", gap: 16 }} onSubmit={(e) => e.preventDefault()} aria-describedby="verify-off">
      <label className={u.field}>
        <span>{labels.slot}</span>
        <input name="slot" placeholder="2026-12-22 14:00" disabled />
      </label>
      <label className={u.field}>
        <span>{labels.record}</span>
        <textarea name="record" placeholder='{"id":"…","slot":…,"paid":"0.0090"}' disabled />
      </label>
      <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
        <button type="button" className={u.btn} aria-disabled="true" title={labels.off}>
          {labels.btn}
        </button>
        <span id="verify-off" className={u.note}>
          {labels.off}
        </span>
      </div>
    </form>
  );
}
