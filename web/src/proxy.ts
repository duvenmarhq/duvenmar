import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, hasLocale, locales, type Locale } from "@/i18n/config";
import { noncePolicy, staticPolicy } from "@/lib/server/csp";

function pickLocale(req: NextRequest): Locale {
  const saved = req.cookies.get("lang")?.value;
  if (saved && hasLocale(saved)) return saved;
  const header = req.headers.get("accept-language") ?? "";
  for (const part of header.split(",")) {
    const base = part.split(";")[0].trim().toLowerCase().split("-")[0];
    if (hasLocale(base)) return base;
  }
  return defaultLocale;
}

// First path segment after the locale that has a page. Anything else gets the server-rendered 404.
const ROUTES = new Set(["", "app", "proof", "analytics", "status", "docs", "roadmap", "brand", "security", "terms", "privacy", "links"]);
const GATEWAY = process.env.GATEWAY_URL ?? "http://127.0.0.1:8787";

/** A shared report exists unless the gateway says it does not; when the gateway is down the page explains it. */
async function reportExists(id: string, req: NextRequest) {
  if (!/^[0-9a-f]{32}$/.test(id)) return false;
  const ip = req.headers.get("x-real-ip");
  const r = await fetch(`${GATEWAY}/api/reports/${id}`, { headers: ip ? { "x-real-ip": ip } : {}, cache: "no-store", signal: AbortSignal.timeout(4000) }).catch(() => null);
  return r?.status !== 404;
}

const CSP = "content-security-policy";
const secure = process.env.NODE_ENV === "production"; // next dev needs eval and inline scripts

const APP = new Set(["", "balance", "records", "credits", "settings"]);

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const lang = locales.find((l) => pathname === `/${l}` || pathname.startsWith(`/${l}/`));
  if (lang && req.headers.get("x-duven-lost") === "1") return;
  if (lang) {
    const [first = "", second = "", ...more] = pathname.slice(lang.length + 2).replace(/\/$/, "").split("/");
    const known =
      first === "report"
        ? !more.length && (await reportExists(second, req))
        : ROUTES.has(first) && (first === "app" ? APP.has(second) && !more.length : !second);
    if (known) {
      if (!secure) return;
      if (first === "report") {
        // Next reads the nonce from the request header, the browser from the response header.
        const csp = await noncePolicy(`${lang}/report/[id]`);
        const headers = new Headers(req.headers);
        headers.set(CSP, csp);
        return NextResponse.next({ request: { headers }, headers: { [CSP]: csp } });
      }
      return NextResponse.next({ headers: { [CSP]: await staticPolicy([lang, first, second].filter(Boolean).join("/")) } });
    }
    // A rewrite keeps status 200, so fetch the prerendered 404 page from this server and send it as a real 404.
    const self = `http://127.0.0.1:${process.env.PORT ?? 3000}/${lang}/lost`;
    const page = await fetch(self, { headers: { "x-duven-lost": "1" } }).catch(() => null);
    if (!page?.ok) return NextResponse.rewrite(new URL(`/${lang}/lost`, req.url), { status: 404 });
    return new NextResponse(await page.text(), {
      status: 404,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", ...(secure && { [CSP]: await staticPolicy(`${lang}/lost`) }) },
    });
  }
  const url = req.nextUrl.clone();
  url.pathname = `/${pickLocale(req)}${pathname === "/" ? "" : pathname}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Skip Next internals, API, and any file with an extension (icons, robots, llms.txt, .well-known).
  matcher: ["/((?!_next|api|\\.well-known|.*\\..*).*)"],
};
