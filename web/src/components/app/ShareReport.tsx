"use client";

import { useEffect, useState } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import { gw, GwError } from "@/lib/gateway";
import u from "./ui.module.css";
import a from "./Agent.module.css";

/** Owner controls for one finished task: read what goes public, publish the link, copy it, take it back. */
export function ShareReport({ id, t }: { id: string; t: Dictionary["app"]["agent"]["share"] }) {
  const [share, setShare] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let on = true;
    gw.task(id).then((x) => on && setShare(x.share ?? null)).catch(() => {});
    return () => {
      on = false;
    };
  }, [id]);

  const act = async (fn: () => Promise<{ share: string | null }>) => {
    setBusy(true);
    setErr(null);
    try {
      setShare((await fn()).share);
      setAsking(false);
      setCopied(false);
    } catch (e) {
      setErr(e instanceof GwError && e.code === "report_removed" ? t.removed : t.failed);
    } finally {
      setBusy(false);
    }
  };
  // No locale in the link: it opens in the reader's own language.
  const url = share ? `${window.location.origin}/report/${share}` : "";

  return (
    <div className={a.share}>
      {share ? (
        <>
          <p className={u.label}>{t.live}</p>
          <input className={a.shareUrl} readOnly value={url} aria-label={t.live} onFocus={(e) => e.target.select()} />
          <div className={a.shareBtns}>
            <button className={u.btn} onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true), () => setErr(t.failed))}>
              {copied ? t.copied : t.copy}
            </button>
            <a className={u.ghost} href={url} target="_blank" rel="noopener">
              {t.open}
            </a>
            <button className={u.ghost} disabled={busy} onClick={() => act(() => gw.unshare(id))}>
              {t.stop}
            </button>
          </div>
        </>
      ) : asking ? (
        <>
          <p className={u.label}>{t.title}</p>
          <p className={u.mut}>{t.shown}</p>
          <p className={u.mut}>{t.hidden}</p>
          <div className={a.shareBtns}>
            <button className={u.btn} disabled={busy} onClick={() => act(() => gw.share(id))}>
              {t.publish}
            </button>
            <button className={u.ghost} onClick={() => setAsking(false)}>
              {t.cancel}
            </button>
          </div>
        </>
      ) : (
        <div className={a.shareBtns}>
          <button className={u.ghost} onClick={() => setAsking(true)}>
            {t.button}
          </button>
        </div>
      )}
      {err && (
        <p className={u.errMsg} role="alert">
          {err}
        </p>
      )}
    </div>
  );
}
