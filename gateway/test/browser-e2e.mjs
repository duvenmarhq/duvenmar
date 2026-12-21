// Manual browser check: real SIWE signature from a throwaway key, live task over SSE, records + proof panel.
// Usage: node test/browser-e2e.mjs <outDir>  — uses installed Google Chrome  (needs web on :3011 and gateway on :8787 in mock mode)
import { chromium } from "playwright"; // npm i -D playwright (not installed by default)
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const out = process.argv[2];
const acct = privateKeyToAccount(generatePrivateKey());
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));
p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
await p.exposeFunction("__sign", (msg) => acct.signMessage({ message: msg }));
await p.addInitScript((addr) => {
  const provider = {
    request: async ({ method, params }) => {
      if (method === "eth_requestAccounts" || method === "eth_accounts") return [addr];
      if (method === "eth_chainId") return "0x1237";
      if (method === "personal_sign") return window.__sign(params[0]);
      return null;
    },
    on() {}, removeListener() {},
  };
  const announce = () => window.dispatchEvent(new CustomEvent("eip6963:announceProvider", { detail: Object.freeze({ info: { uuid: "t", name: "Test Wallet", icon: "", rdns: "test.wallet" }, provider }) }));
  window.addEventListener("eip6963:requestProvider", announce);
  announce();
}, acct.address);

const B = "http://localhost:3011";
await p.goto(B + "/en/app", { waitUntil: "networkidle" });
await p.getByRole("button", { name: "Connect wallet" }).click();
await p.getByText("Test Wallet").click();
await p.getByRole("button", { name: "Sign in" }).first().click();
await p.waitForTimeout(1500);
await p.screenshot({ path: `${out}/e2e-1-signed.jpg`, type: "jpeg", quality: 70 });
await p.fill("textarea", "What is the USDG token contract on Robinhood Chain?");
await p.getByRole("button", { name: /Run task/ }).click();
await p.getByText("Done", { exact: true }).first().waitFor({ timeout: 20000 }).catch(async (e) => { await p.screenshot({ path: `${out}/e2e-fail.jpg`, type: "jpeg", quality: 70, fullPage: true }); console.log("errors:", errs); throw e; });
await p.waitForTimeout(500);
await p.screenshot({ path: `${out}/e2e-2-done.jpg`, type: "jpeg", quality: 70, fullPage: true });
await p.goto(B + "/en/app/balance", { waitUntil: "networkidle" });
await p.waitForTimeout(1200);
await p.screenshot({ path: `${out}/e2e-3-balance.jpg`, type: "jpeg", quality: 70 });
await p.goto(B + "/en/app/records", { waitUntil: "networkidle" });
await p.waitForTimeout(1200);
await p.locator("table button").first().click();
await p.waitForTimeout(600);
await p.screenshot({ path: `${out}/e2e-4-records.jpg`, type: "jpeg", quality: 70 });
console.log("errors:", errs);
await b.close();
