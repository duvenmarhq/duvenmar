import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { config } from "./config.mjs";

mkdirSync(config.dataDir, { recursive: true });
export const db = new DatabaseSync(process.env.DB_PATH || path.join(config.dataDir, "gateway.db"));
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS nonces (nonce TEXT PRIMARY KEY, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, address TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY, account TEXT, ip_key TEXT, text TEXT NOT NULL, tier INTEGER NOT NULL,
  tools TEXT NOT NULL, cap_micro INTEGER NOT NULL, status TEXT NOT NULL, spent_micro INTEGER NOT NULL DEFAULT 0,
  answer TEXT, sources TEXT, created INTEGER NOT NULL, updated INTEGER NOT NULL, free INTEGER NOT NULL DEFAULT 0,
  state TEXT);
CREATE INDEX IF NOT EXISTS tasks_account ON tasks(account, created);
CREATE TABLE IF NOT EXISTS events (
  task_id TEXT NOT NULL, seq INTEGER NOT NULL, type TEXT NOT NULL, data TEXT NOT NULL, ts INTEGER NOT NULL,
  PRIMARY KEY (task_id, seq));
CREATE TABLE IF NOT EXISTS records (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL, task_id TEXT NOT NULL, account TEXT NOT NULL,
  slot INTEGER NOT NULL, json TEXT NOT NULL, hash TEXT NOT NULL, paid_micro INTEGER NOT NULL, ts INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS records_slot ON records(slot);
CREATE INDEX IF NOT EXISTS records_account ON records(account, ts);
CREATE TABLE IF NOT EXISTS slots (
  slot INTEGER PRIMARY KEY, root TEXT NOT NULL, prev_root TEXT NOT NULL, count INTEGER NOT NULL,
  total_micro INTEGER NOT NULL, totals TEXT NOT NULL, status TEXT NOT NULL, tx TEXT, closed INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS holds (
  id TEXT PRIMARY KEY, account TEXT NOT NULL, task_id TEXT NOT NULL, micro INTEGER NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY, account TEXT NOT NULL, name TEXT NOT NULL, mime TEXT NOT NULL, bytes INTEGER NOT NULL,
  text TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY, task_id TEXT UNIQUE NOT NULL, created INTEGER NOT NULL, removed INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS free_use (day TEXT NOT NULL, ip_key TEXT NOT NULL, PRIMARY KEY (day, ip_key));
`);

// Columns added after the first schema; ALTER fails harmlessly when they already exist.
for (const sql of ["ALTER TABLE slots ADD COLUMN shortfall TEXT", "ALTER TABLE slots ADD COLUMN settled INTEGER"]) {
  try {
    db.exec(sql);
  } catch {}
}
db.exec("PRAGMA busy_timeout = 5000");

export const tx = (fn) => {
  db.exec("BEGIN IMMEDIATE");
  try {
    const r = fn();
    db.exec("COMMIT");
    return r;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
};
