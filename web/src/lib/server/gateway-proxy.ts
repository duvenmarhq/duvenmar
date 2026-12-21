const GATEWAY = process.env.GATEWAY_URL ?? "http://127.0.0.1:8787";

/**
 * Forwards a GET to the gateway. When the gateway is down (pre-launch, restart), answers with a calm
 * offline body instead of a 500, so the site and app show "offline" without errors in the console.
 */
export async function forward(req: Request, path: string, offline: unknown): Promise<Response> {
  const headers = new Headers();
  for (const h of ["cookie", "origin", "x-real-ip", "x-forwarded-for", "user-agent"]) {
    const v = req.headers.get(h);
    if (v) headers.set(h, v);
  }
  try {
    const r = await fetch(`${GATEWAY}${path}`, { headers, cache: "no-store", signal: AbortSignal.timeout(4000) });
    const out = new Headers({ "content-type": r.headers.get("content-type") ?? "application/json", "cache-control": "no-store" });
    const cookie = r.headers.get("set-cookie");
    if (cookie) out.set("set-cookie", cookie);
    return new Response(r.body, { status: r.status, headers: out });
  } catch {
    return Response.json(offline, { status: 200, headers: { "cache-control": "no-store", "x-gateway": "offline" } });
  }
}
