import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const envFile = path.join(root, ".env");
if (existsSync(envFile) && !process.env.GATEWAY_NO_ENV) process.loadEnvFile(envFile);

// One OpenRouter key for all projects lives outside every repo; gateway/.env can still override it.
const sharedKeyFile = process.env.OPENROUTER_KEY_FILE || path.join(os.homedir(), ".config", "secrets", "openrouter.env");
if (!process.env.OPENROUTER_API_KEY && !process.env.GATEWAY_NO_ENV && existsSync(sharedKeyFile)) {
  const line = readFileSync(sharedKeyFile, "utf8").split("\n").find((l) => l.startsWith("OPENROUTER_API_KEY="));
  const v = line?.slice("OPENROUTER_API_KEY=".length).trim();
  if (v) process.env.OPENROUTER_API_KEY = v;
}

const e = process.env;
const num = (v, d) => (v === undefined || v === "" ? d : Number(v));

export const PROD = e.NODE_ENV === "production";
export const config = {
  root,
  dataDir: e.DATA_DIR || path.join(root, "data"),
  port: num(e.PORT, 8787),
  appOrigin: (e.APP_ORIGIN || "http://localhost:3000").replace(/\/$/, ""),
  chainId: 4663,
  rpcUrl: e.RPC_URL || "https://robinhood-rpc.publicnode.com",
  vault: e.VAULT_ADDRESS || "",
  modelMode: e.MODEL_MODE || "mock",
  openrouterKey: e.OPENROUTER_API_KEY || "",
  marginBps: num(e.MARGIN_BPS, 800),
  freeTry: e.FREE_TRY !== "0",
  freeDailyMicro: Math.round(num(e.FREE_DAILY_USD, 2) * 1e6),
  freeTaskCapMicro: Math.round(num(e.FREE_TASK_CAP_USD, 0.02) * 1e6),
  devBalanceMicro: PROD ? 0 : Math.round(num(e.DEV_BALANCE_USD, 0) * 1e6),
  searchProvider: e.SEARCH_PROVIDER || "none",
  searchKey: e.SEARCH_API_KEY || "",
  searchUsd: e.SEARCH_USD_PER_QUERY ? Number(e.SEARCH_USD_PER_QUERY) : undefined,
  fileTtlDays: num(e.FILE_TTL_DAYS, 7),
  // Must match the Vault's immutable caps, so the gateway never runs work the chain cannot charge.
  capPerAccountMicro: Math.round(num(e.CAP_PER_ACCOUNT_USD, 20) * 1e6),
  capPerHourMicro: Math.round(num(e.CAP_PER_HOUR_USD, 100) * 1e6),
  sessionDays: 7,
  maxFileBytes: 10 * 1024 * 1024,
  // Wallets are free to make, so stored files are capped per wallet and for everyone.
  maxAccountFileBytes: 30 * 1024 * 1024,
  maxAllFileBytes: num(e.MAX_ALL_FILES_MB, 2048) * 1024 * 1024,
};

if (!["none", "brave", "exa", "tavily"].includes(config.searchProvider)) {
  throw new Error("SEARCH_PROVIDER must be none, brave, exa or tavily");
}
if (config.searchProvider !== "none" && !config.searchKey) {
  throw new Error(`SEARCH_PROVIDER=${config.searchProvider} needs SEARCH_API_KEY in gateway/.env`);
}
if (config.modelMode === "openrouter" && !config.openrouterKey) {
  throw new Error("MODEL_MODE=openrouter needs OPENROUTER_API_KEY in gateway/.env");
}
