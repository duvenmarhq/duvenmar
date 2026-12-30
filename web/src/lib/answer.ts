/**
 * Splits the agent's raw answer for display: its opening plan and its closing "Sources:" list are shown
 * elsewhere on the page. Anything that does not clearly look like one of the two stays in the text.
 */
export type Cited = { url: string; state: "read" | "found" | "cited" };

const PLAN_WORD = "plan|计划|計劃|計画|계획|rencana";
const PLAN = new RegExp(`^[#*\\s]*(?:${PLAN_WORD})[*\\s]*[:：][*\\s]*`, "i");
const ASKS_PLAN = new RegExp(PLAN_WORD, "i");
const SOURCES = /^[#*\s]*(?:sources?|references|来源|來源|参考来源|资料来源|출처|참고|出典|情報源|ソース|参考|sumber)[*\s]*[:：][*\s]*$/i;
const URL_RE = /https?:\/\/[^\s<>"'`\]（），。、；]+/;
const ADDRESS_RE = /0x[0-9a-fA-F]{40}(?![0-9a-fA-F])/;

/** Drops punctuation around a link, but keeps a closing bracket that belongs to it. */
function trimUrl(raw: string) {
  let x = raw;
  for (;;) {
    const c = x.at(-1);
    if (!c) return x;
    if (".,;:!*".includes(c) || (c === ")" && x.split(")").length > x.split("(").length)) x = x.slice(0, -1);
    else return x;
  }
}
const same = (x: string) => x.replace(/#.*$/, "").replace(/\/$/, "").toLowerCase();

export function splitAnswer(answer: string, question: string, read: string[], found: string[] = []): { body: string; sources: Cited[] } {
  let lines = answer.trim().split("\n");
  const cited: string[] = [];

  // Every line under the heading must hold a link or an address; otherwise the list may say something we would lose.
  const at = lines.findLastIndex((x) => SOURCES.test(x));
  if (at > 0) {
    const items = lines.slice(at + 1).filter((x) => x.trim());
    const urls = items.map((x) => {
      const m = x.match(URL_RE);
      return m ? trimUrl(m[0]) : (x.match(ADDRESS_RE)?.[0] ?? null);
    });
    if (items.length && urls.every((x) => x !== null)) {
      cited.push(...urls);
      lines = lines.slice(0, at);
    }
  }

  // A question about a plan keeps its plan.
  if (PLAN.test(lines[0] ?? "") && !ASKS_PLAN.test(question)) {
    const end = lines.findIndex((x) => !x.trim());
    if (end > 0 && lines.slice(end).some((x) => x.trim())) lines = lines.slice(end);
  }

  const sources: Cited[] = read.map((url) => ({ url, state: "read" }));
  const have = new Set(read.map(same));
  const ok = new Set(found.map(same));
  for (const url of cited) {
    const key = same(url);
    if (have.has(key) || (!url.startsWith("http") && [...have].some((x) => x.includes(key)))) continue;
    have.add(key);
    sources.push({ url, state: ok.has(key) ? "found" : "cited" });
  }
  return { body: lines.join("\n").trim(), sources };
}
