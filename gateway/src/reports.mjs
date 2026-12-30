import { randomBytes } from "node:crypto";
import { db } from "./db.mjs";
import { TIERS } from "./models.mjs";
import { proofFor } from "./records.mjs";
import { citedResults } from "./agent.mjs";
import { HttpError } from "./http.mjs";

/**
 * Public reports: a finished task its owner chose to share, behind an unguessable link.
 * A cost record holds the wallet address, and every leaf hash is already public. Publishing a record's id, its
 * task id or its exact time would let anyone test known wallets against that leaf, so none of the three leave here.
 */
export const shareOf = (taskId) => db.prepare("SELECT id FROM reports WHERE task_id = ? AND removed = 0").get(taskId)?.id ?? null;

export function shareTask(t) {
  if (!t.account) throw new HttpError(402, "sign_in");
  if (t.status !== "done") throw new HttpError(409, "not_done");
  const row = db.prepare("SELECT id, removed FROM reports WHERE task_id = ?").get(t.id);
  if (row?.removed) throw new HttpError(403, "report_removed");
  if (row) return row.id;
  const id = randomBytes(16).toString("hex");
  db.prepare("INSERT INTO reports (id, task_id, created) VALUES (?, ?, ?)").run(id, t.id, Date.now());
  return id;
}

/** Deletes the link for good; sharing again makes a new one. A report we removed stays removed. */
export const unshareTask = (taskId) => db.prepare("DELETE FROM reports WHERE task_id = ? AND removed = 0").run(taskId).changes;

/** Operator takedown: node src/takedown.mjs <report id>. The owner cannot share that task again. */
export const removeReport = (id) => db.prepare("UPDATE reports SET removed = 1 WHERE id = ?").run(id).changes;

/** Per step: did the tool fail, and which site did a page read go to. Only the host leaves here, never other tool input. */
function stepNotes(taskId) {
  const notes = new Map();
  for (const e of db.prepare("SELECT data FROM events WHERE task_id = ? AND type = 'step' ORDER BY seq").all(taskId)) {
    const d = JSON.parse(e.data);
    const n = notes.get(d.n) || { host: null, failed: false };
    if (d.name === "web_read" && typeof d.args?.url === "string") n.host = URL.parse(d.args.url)?.hostname || null;
    if (d.state === "done") n.failed = !!d.error;
    notes.set(d.n, n);
  }
  return notes;
}

export function reportPublic(id) {
  const t = db.prepare("SELECT t.* FROM reports r JOIN tasks t ON t.id = r.task_id WHERE r.id = ? AND r.removed = 0 AND t.status = 'done'").get(id);
  if (!t) return null;
  const hours = new Map();
  const notes = stepNotes(t.id);
  const steps = db.prepare("SELECT id FROM records WHERE task_id = ? ORDER BY seq").all(t.id).map(({ id: rid }, i) => {
    const p = proofFor(rid);
    const { kind, name, tokensIn, tokensOut, providerCost, paid } = p.record;
    if (!hours.has(p.slot)) hours.set(p.slot, { slot: p.slot, root: p.root, status: p.status, tx: p.tx });
    return { n: i + 1, kind, name, tokens: tokensIn + tokensOut, provider: Number(providerCost), paid: Number(paid), slot: p.slot, leaf: p.leaf, proof: p.proof, host: null, failed: false, ...notes.get(i + 1) };
  });
  return {
    id,
    text: t.text,
    tier: TIERS[t.tier].name,
    date: new Date(t.created).toISOString().slice(0, 10),
    answer: t.answer,
    // Attached file names stay private; only web pages and chain addresses are listed.
    sources: JSON.parse(t.sources || "[]").filter((s) => /^https?:\/\//.test(s)),
    found: citedResults(JSON.parse(t.state || "{}").messages, t.answer || ""),
    spent: t.spent_micro,
    steps,
    hours: [...hours.values()],
  };
}
