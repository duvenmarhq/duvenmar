import { isAddress, parseAbi, getAddress, formatUnits } from "viem";
import { client } from "../chain.mjs";
import { db } from "../db.mjs";
import { config } from "../config.mjs";
import { fetchPage } from "./fetcher.mjs";
import { webSearch } from "./search.mjs";

const ERC20 = parseAbi([
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
  "function owner() view returns (address)",
]);
const tryRead = (address, functionName, args = []) => client.readContract({ address, abi: ERC20, functionName, args }).catch(() => null);

/** Tool definitions, by the user's tool switches: [chain, web, file]. */
export function toolDefs(enabled, { search }) {
  const d = [];
  if (enabled.chain)
    d.push({
      type: "function",
      function: {
        name: "chain_read",
        description: "Read public data on Robinhood Chain (chain id 4663): whether an address is a contract, ERC-20 token facts, an owner() if exposed, or a holder's token balance.",
        parameters: {
          type: "object",
          properties: {
            address: { type: "string", description: "0x address of the contract or token" },
            what: { type: "string", enum: ["contract", "token", "balance"] },
            holder: { type: "string", description: "holder address, for what=balance" },
          },
          required: ["address", "what"],
        },
      },
    });
  if (enabled.web) {
    d.push({
      type: "function",
      function: {
        name: "web_read",
        description: "Read the text of one public web page. Returns title and text only.",
        parameters: { type: "object", properties: { url: { type: "string" } }, required: ["url"] },
      },
    });
    if (search)
      d.push({
        type: "function",
        function: {
          name: "web_search",
          description: "Search the web. Returns up to 8 results (title, url, snippet, date). Paid per query, so write one precise query and read the best pages with web_read.",
          parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
        },
      });
  }
  if (enabled.file)
    d.push({
      type: "function",
      function: {
        name: "read_file",
        description: "Read one of the files the user attached to this task.",
        parameters: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
      },
    });
  return d;
}

/** Runs a tool. Returns { result, usd, source } — usd is upstream cost (0 for our own tools). Search also returns `sources` (result URLs). */
export async function runTool(name, args, ctx) {
  if (name === "chain_read") {
    if (!isAddress(args.address || "")) return { result: { error: "invalid_address" }, usd: 0 };
    const address = getAddress(args.address);
    const [code, block] = await Promise.all([client.getCode({ address }), client.getBlockNumber()]);
    const out = { address, block: Number(block), isContract: !!code && code !== "0x", codeBytes: code ? (code.length - 2) / 2 : 0 };
    if (out.isContract && (args.what === "token" || args.what === "contract")) {
      const [n, s, dec, ts, owner] = await Promise.all([tryRead(address, "name"), tryRead(address, "symbol"), tryRead(address, "decimals"), tryRead(address, "totalSupply"), tryRead(address, "owner")]);
      Object.assign(out, { name: n, symbol: s, decimals: dec, totalSupply: ts !== null && dec !== null ? formatUnits(ts, dec) : null, owner });
    }
    if (args.what === "balance" && isAddress(args.holder || "")) {
      const [bal, dec] = await Promise.all([tryRead(address, "balanceOf", [getAddress(args.holder)]), tryRead(address, "decimals")]);
      out.holder = getAddress(args.holder);
      out.balance = bal !== null && dec !== null ? formatUnits(bal, dec) : null;
    }
    return { result: out, usd: 0, source: `https://robinhoodchain.blockscout.com/address/${address}` };
  }
  if (name === "web_read") {
    try {
      const p = await fetchPage(String(args.url || ""), { signal: ctx.signal });
      return { result: p, usd: 0, source: p.url };
    } catch (e) {
      return { result: { error: e.message }, usd: 0 };
    }
  }
  if (name === "web_search") {
    if (ctx.free) return { result: { error: "search_unavailable" }, usd: 0 };
    try {
      const { results, usd } = await webSearch(String(args.query || ""), { signal: ctx.signal });
      return { result: { query: String(args.query || "").slice(0, 400), results }, usd, sources: results.map((r) => r.url), search: true };
    } catch (e) {
      return { result: { error: e.message }, usd: 0 };
    }
  }
  if (name === "read_file") {
    const f =
      args.id === "first"
        ? db.prepare("SELECT * FROM files WHERE account = ? AND expires > ? ORDER BY created DESC LIMIT 1").get(ctx.account || "", Date.now())
        : db.prepare("SELECT * FROM files WHERE id = ? AND account = ? AND expires > ?").get(String(args.id), ctx.account || "", Date.now());
    if (!f || !ctx.fileIds.includes(f.id)) return { result: { error: "file_not_found" }, usd: 0 };
    return { result: { name: f.name, text: f.text.slice(0, 30_000), truncated: f.text.length > 30_000 }, usd: 0, source: `file:${f.name}` };
  }
  return { result: { error: "unknown_tool" }, usd: 0 };
}
