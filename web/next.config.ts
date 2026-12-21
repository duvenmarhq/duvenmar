import type { NextConfig } from "next";

const GATEWAY = process.env.GATEWAY_URL ?? "http://127.0.0.1:8787";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // The agent gateway is a separate process; the browser only ever talks to our own origin.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${GATEWAY}/api/:path*` }];
  },
};

export default nextConfig;
