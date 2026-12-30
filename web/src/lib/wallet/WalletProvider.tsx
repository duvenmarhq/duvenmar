"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { RPC, USDG, rpc } from "@/lib/chain";

/** Minimal EIP-1193 provider shape. */
type Eip1193 = {
  request: (a: { method: string; params?: unknown[] | object }) => Promise<unknown>;
  on?: (e: string, f: (...a: never[]) => void) => void;
  removeListener?: (e: string, f: (...a: never[]) => void) => void;
};
export type WalletInfo = { uuid: string; name: string; icon: string; rdns: string; provider: Eip1193 };

export const CHAIN_ID = 4663;
const CHAIN_HEX = "0x1237";
const LAST = "duven.wallet";

type Balances = { eth: number | null; usdg: number | null; down: boolean };
type Ctx = {
  wallets: WalletInfo[];
  address: string | null;
  chainId: number | null;
  wrongChain: boolean;
  connecting: boolean;
  error: string | null;
  balances: Balances;
  ready: boolean;
  connect: (w: WalletInfo) => Promise<boolean>;
  disconnect: () => void;
  switchChain: () => Promise<void>;
  addUsdg: () => Promise<void>;
  sign: (message: string) => Promise<string>;
  send: (tx: { to: string; data: string }) => Promise<string>;
  refresh: () => void;
};
const WalletCtx = createContext<Ctx | null>(null);
export const useWallet = () => {
  const c = useContext(WalletCtx);
  if (!c) throw new Error("useWallet outside WalletProvider");
  return c;
};

const pad = (a: string) => a.toLowerCase().replace("0x", "").padStart(64, "0");

export function WalletProvider({ children }: { children: ReactNode }) {
  const [wallets, setWallets] = useState<WalletInfo[]>([]);
  const [active, setActive] = useState<WalletInfo | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [balances, setBalances] = useState<Balances>({ eth: null, usdg: null, down: false });
  const [ready, setReady] = useState(false);
  const [tick, setTick] = useState(0);
  const tried = useRef(false);

  // EIP-6963 discovery: every installed wallet announces itself; no window.ethereum race.
  useEffect(() => {
    const onAnnounce = (e: Event) => {
      const { info, provider } = (e as CustomEvent).detail as { info: Omit<WalletInfo, "provider">; provider: Eip1193 };
      setWallets((ws) => (ws.some((w) => w.uuid === info.uuid) ? ws : [...ws, { ...info, provider }]));
    };
    window.addEventListener("eip6963:announceProvider", onAnnounce);
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    // Legacy injected wallet that does not speak 6963.
    const legacy = setTimeout(() => {
      const eth = (window as unknown as { ethereum?: Eip1193 }).ethereum;
      setWallets((ws) => (ws.length || !eth ? ws : [{ uuid: "injected", name: "Browser wallet", icon: "", rdns: "injected", provider: eth }]));
    }, 400);
    return () => {
      window.removeEventListener("eip6963:announceProvider", onAnnounce);
      clearTimeout(legacy);
    };
  }, []);

  // Silent reconnect to the last wallet (eth_accounts never prompts), so "Connect" does not flash.
  useEffect(() => {
    if (tried.current) return;
    const last = localStorage.getItem(LAST);
    const finish = setTimeout(() => setReady(true), 700);
    if (!last) return () => clearTimeout(finish);
    const w = wallets.find((x) => x.rdns === last);
    if (!w) return () => clearTimeout(finish);
    tried.current = true;
    (async () => {
      try {
        const acc = (await w.provider.request({ method: "eth_accounts" })) as string[];
        if (acc[0]) {
          setActive(w);
          setAddress(acc[0]);
          setChainId(parseInt((await w.provider.request({ method: "eth_chainId" })) as string, 16));
        }
      } catch {}
      setReady(true);
    })();
    return () => clearTimeout(finish);
  }, [wallets]);

  // Account or chain changes reset what we show.
  useEffect(() => {
    const p = active?.provider;
    if (!p?.on) return;
    const onAcc = (acc: string[]) => {
      setAddress(acc[0] ?? null);
      if (!acc[0]) {
        setActive(null);
        localStorage.removeItem(LAST);
      }
    };
    const onChain = (id: string) => setChainId(parseInt(id, 16));
    p.on("accountsChanged", onAcc as never);
    p.on("chainChanged", onChain as never);
    return () => {
      p.removeListener?.("accountsChanged", onAcc as never);
      p.removeListener?.("chainChanged", onChain as never);
    };
  }, [active]);

  // Balances are read from our public RPC, not the wallet, so a wrong wallet network never shows 0.
  useEffect(() => {
    if (!address) return;
    let alive = true;
    const read = async () => {
      try {
        const [eth, usdg] = await Promise.all([
          rpc("eth_getBalance", [address, "latest"]),
          rpc("eth_call", [{ to: USDG, data: "0x70a08231" + pad(address) }, "latest"]),
        ]);
        if (!alive) return;
        setBalances({ eth: Number(BigInt(eth)) / 1e18, usdg: Number(BigInt(usdg)) / 1e6, down: false });
      } catch {
        if (alive) setBalances((b) => ({ ...b, down: true }));
      }
    };
    read();
    const id = setInterval(read, 15000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [address, tick]);

  const connect = useCallback(async (w: WalletInfo) => {
    setConnecting(true);
    setError(null);
    try {
      const acc = (await w.provider.request({ method: "eth_requestAccounts" })) as string[];
      setActive(w);
      setAddress(acc[0] ?? null);
      setChainId(parseInt((await w.provider.request({ method: "eth_chainId" })) as string, 16));
      localStorage.setItem(LAST, w.rdns);
      return true;
    } catch (e) {
      setError((e as { code?: number }).code === 4001 ? "rejected" : "failed");
      return false;
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(() => {
    active?.provider.request({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] }).catch(() => {});
    setActive(null);
    setAddress(null);
    setChainId(null);
    setBalances({ eth: null, usdg: null, down: false });
    localStorage.removeItem(LAST);
  }, [active]);

  const switchChain = useCallback(async () => {
    const p = active?.provider;
    if (!p) return;
    try {
      await p.request({ method: "wallet_switchEthereumChain", params: [{ chainId: CHAIN_HEX }] });
    } catch (e) {
      if ((e as { code?: number }).code !== 4902) return;
      await p
        .request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: CHAIN_HEX,
              chainName: "Robinhood Chain",
              nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
              rpcUrls: [RPC],
              blockExplorerUrls: ["https://robinhoodchain.blockscout.com"],
            },
          ],
        })
        .catch(() => {});
    }
  }, [active]);

  const addUsdg = useCallback(async () => {
    await active?.provider
      .request({ method: "wallet_watchAsset", params: { type: "ERC20", options: { address: USDG, symbol: "USDG", decimals: 6 } } })
      .catch(() => {});
  }, [active]);

  const sign = useCallback(
    async (message: string) => {
      if (!active || !address) throw new Error("no_wallet");
      return (await active.provider.request({ method: "personal_sign", params: [message, address] })) as string;
    },
    [active, address],
  );

  /** Sends from the address on screen, on Robinhood Chain only: both are asked of the wallet again right before. */
  const send = useCallback(
    async (tx: { to: string; data: string }) => {
      if (!active || !address) throw new Error("no_wallet");
      const p = active.provider;
      const [acc, id] = (await Promise.all([p.request({ method: "eth_accounts" }), p.request({ method: "eth_chainId" })])) as [string[], string];
      if (parseInt(id, 16) !== CHAIN_ID) throw new Error("wrong_chain");
      if (!acc.some((a) => a.toLowerCase() === address.toLowerCase())) throw new Error("account_changed");
      return (await p.request({ method: "eth_sendTransaction", params: [{ from: address, to: tx.to, data: tx.data, value: "0x0" }] })) as string;
    },
    [active, address],
  );

  const value = useMemo<Ctx>(
    () => ({
      wallets,
      address,
      chainId,
      wrongChain: !!address && chainId !== null && chainId !== CHAIN_ID,
      connecting,
      error,
      balances,
      ready,
      connect,
      disconnect,
      switchChain,
      addUsdg,
      sign,
      send,
      refresh: () => setTick((x) => x + 1),
    }),
    [wallets, address, chainId, connecting, error, balances, ready, connect, disconnect, switchChain, addUsdg, sign, send],
  );
  return <WalletCtx.Provider value={value}>{children}</WalletCtx.Provider>;
}

export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
