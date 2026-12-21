import { createPublicClient, defineChain, http } from "viem";
import { config } from "./config.mjs";

export const robinhood = defineChain({
  id: config.chainId,
  name: "Robinhood Chain",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: [config.rpcUrl] } },
  blockExplorers: { default: { name: "Blockscout", url: "https://robinhoodchain.blockscout.com" } },
});
export const client = createPublicClient({ chain: robinhood, transport: http(config.rpcUrl, { timeout: 10_000, retryCount: 1 }) });
