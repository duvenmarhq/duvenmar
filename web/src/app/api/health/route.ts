import { forward } from "@/lib/server/gateway-proxy";

export function GET(req: Request) {
  return forward(req, "/api/health", { ok: false, offline: true, mode: "mock", vault: false, search: false });
}
