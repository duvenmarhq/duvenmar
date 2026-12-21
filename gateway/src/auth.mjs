import { createHash, randomBytes } from "node:crypto";
import { generateSiweNonce, parseSiweMessage, verifySiweMessage } from "viem/siwe";
import { getAddress } from "viem";
import { db } from "./db.mjs";
import { config, PROD } from "./config.mjs";
import { client } from "./chain.mjs";
import { HttpError, cookies } from "./http.mjs";

const COOKIE = PROD ? "__Host-duven" : "duven";
const NONCE_TTL = 10 * 60 * 1000;
const sha = (s) => createHash("sha256").update(s).digest("hex");

export function newNonce() {
  const nonce = generateSiweNonce();
  db.prepare("DELETE FROM nonces WHERE created < ?").run(Date.now() - NONCE_TTL);
  db.prepare("INSERT INTO nonces (nonce, created) VALUES (?, ?)").run(nonce, Date.now());
  return nonce;
}

/** Verifies an EIP-4361 message for our domain and chain, burns its nonce, opens a session. */
export async function signIn(message, signature) {
  if (typeof message !== "string" || typeof signature !== "string" || message.length > 4000) throw new HttpError(400, "bad_siwe");
  const m = parseSiweMessage(message);
  const host = new URL(config.appOrigin).host;
  if (!m.address || !m.nonce) throw new HttpError(400, "bad_siwe");
  if (m.domain !== host) throw new HttpError(401, "wrong_domain");
  if (m.chainId !== config.chainId) throw new HttpError(401, "wrong_chain");
  if (m.uri && new URL(m.uri).origin !== config.appOrigin) throw new HttpError(401, "wrong_uri");
  const row = db.prepare("DELETE FROM nonces WHERE nonce = ? AND created > ? RETURNING nonce").get(m.nonce, Date.now() - NONCE_TTL);
  if (!row) throw new HttpError(401, "nonce_used_or_expired");
  // verifySiweMessage also checks expiry/notBefore and supports smart-contract wallets (ERC-1271/6492) via RPC.
  const ok = await verifySiweMessage(client, { message, signature, domain: host, nonce: m.nonce }).catch(() => false);
  if (!ok) throw new HttpError(401, "bad_signature");
  const address = getAddress(m.address);
  const token = randomBytes(32).toString("base64url");
  const expires = Date.now() + config.sessionDays * 864e5;
  db.prepare("INSERT INTO sessions (token_hash, address, created, expires) VALUES (?, ?, ?, ?)").run(sha(token), address, Date.now(), expires);
  const cookie = `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${config.sessionDays * 86400}${PROD ? "; Secure" : ""}`;
  return { address, cookie };
}

export function sessionOf(req) {
  const token = cookies(req)[COOKIE];
  if (!token) return null;
  const row = db.prepare("SELECT address FROM sessions WHERE token_hash = ? AND expires > ?").get(sha(token), Date.now());
  return row ? row.address : null;
}

export function signOut(req) {
  const token = cookies(req)[COOKIE];
  if (token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha(token));
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${PROD ? "; Secure" : ""}`;
}

export function requireSession(req) {
  const a = sessionOf(req);
  if (!a) throw new HttpError(401, "sign_in");
  return a;
}
