import { forward } from "@/lib/server/gateway-proxy";

export function GET(req: Request) {
  return forward(req, "/api/me", { address: null, freeLeft: 0, vault: false, dev: false, offline: true });
}
