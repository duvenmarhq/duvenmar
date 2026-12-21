import { randomUUID } from "node:crypto";
import { db, tx } from "./db.mjs";
import { leafOf, rootOf, proofOf } from "./merkle.mjs";

const ZERO = "0x" + "0".repeat(64);
export const slotOf = (ms) => Math.floor(ms / 3_600_000);

/**
 * Appends one cost record. Canonical JSON with a fixed key order; prevHash chains every record.
 * account "" = free try (paid by Duvenmar, kept in the root for transparency, never settled).
 */
export function addRecord({ taskId, account, kind, name, tokensIn = 0, tokensOut = 0, providerUsd = 0, paid = 0 }) {
  return tx(() => {
    const prev = db.prepare("SELECT hash FROM records ORDER BY seq DESC LIMIT 1").get();
    const ts = Date.now();
    const rec = {
      v: 1,
      id: randomUUID(),
      task: taskId,
      account: account || "",
      slot: slotOf(ts),
      kind,
      name,
      tokensIn,
      tokensOut,
      providerCost: providerUsd.toFixed(8),
      paid: String(paid),
      ts,
      prevHash: prev ? prev.hash : ZERO,
    };
    const json = JSON.stringify(rec);
    const hash = leafOf(json);
    db.prepare("INSERT INTO records (id, task_id, account, slot, json, hash, paid_micro, ts) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(
      rec.id, taskId, rec.account, rec.slot, json, hash, paid, ts,
    );
    return rec;
  });
}

const leavesOf = (slot) => db.prepare("SELECT id, hash, account, paid_micro FROM records WHERE slot = ? ORDER BY seq").all(slot);

/** Closes every finished hour that has records: root, prevRoot, count and per-account totals. */
export function closeSlots(now = Date.now()) {
  const cur = slotOf(now);
  const open = db
    .prepare("SELECT DISTINCT r.slot FROM records r LEFT JOIN slots s ON s.slot = r.slot WHERE s.slot IS NULL AND r.slot < ? ORDER BY r.slot")
    .all(cur);
  for (const { slot } of open) {
    tx(() => {
      const rows = leavesOf(slot);
      const root = rootOf(rows.map((r) => r.hash));
      const last = db.prepare("SELECT root FROM slots WHERE slot < ? ORDER BY slot DESC LIMIT 1").get(slot);
      const totals = {};
      let total = 0;
      for (const r of rows) {
        if (!r.account || !r.paid_micro) continue;
        totals[r.account] = (totals[r.account] || 0) + r.paid_micro;
        total += r.paid_micro;
      }
      db.prepare("INSERT INTO slots (slot, root, prev_root, count, total_micro, totals, status, closed) VALUES (?, ?, ?, ?, ?, ?, 'closed', ?)").run(
        slot, root, last ? last.root : ZERO, rows.length, total, JSON.stringify(totals), Date.now(),
      );
    });
  }
  return open.length;
}

export function proofFor(recordId) {
  const r = db.prepare("SELECT slot, json, hash, account FROM records WHERE id = ?").get(recordId);
  if (!r) return null;
  const s = db.prepare("SELECT root, prev_root, status, tx FROM slots WHERE slot = ?").get(r.slot);
  const leaves = leavesOf(r.slot).map((x) => x.hash);
  return {
    record: JSON.parse(r.json),
    leaf: r.hash,
    account: r.account,
    slot: r.slot,
    proof: s ? proofOf(leaves, leaves.indexOf(r.hash)) : null,
    root: s ? s.root : null,
    prevRoot: s ? s.prev_root : null,
    status: s ? s.status : "open",
    tx: s ? s.tx : null,
  };
}

export function slotPublic(slot) {
  const s = db.prepare("SELECT * FROM slots WHERE slot = ?").get(slot);
  if (!s) return null;
  return {
    slot,
    root: s.root,
    prevRoot: s.prev_root,
    count: s.count,
    total: s.total_micro,
    totals: JSON.parse(s.totals),
    leaves: leavesOf(slot).map((x) => x.hash),
    status: s.status,
    tx: s.tx,
  };
}
