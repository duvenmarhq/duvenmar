"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { gw, GwError, type Health, type Me } from "@/lib/gateway";
import { useWallet } from "./WalletProvider";

type S = {
  health: Health | null; // null = gateway not reachable
  me: Me | null;
  signedIn: boolean; // session matches the connected wallet
  signing: boolean;
  signError: string | null;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};
const Ctx = createContext<S | null>(null);
export const useSession = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useSession outside SessionProvider");
  return c;
};

export function SessionProvider({ children }: { children: ReactNode }) {
  const w = useWallet();
  const [health, setHealth] = useState<Health | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [signing, setSigning] = useState(false);
  const [signError, setSignError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [h, m] = await Promise.all([gw.health(), gw.me()]);
      // The site answers for the gateway when it is down: treat that as unreachable.
      setHealth(h.offline ? null : h);
      setMe(m.offline ? null : m);
    } catch {
      setHealth(null);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    const tick = () => alive && refresh();
    tick();
    const id = setInterval(tick, 20_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [refresh, w.address]);

  const signIn = useCallback(async () => {
    if (!w.address) return;
    setSigning(true);
    setSignError(null);
    try {
      const { message } = await gw.message(w.address);
      const sig = await w.sign(message);
      await gw.verify(message, sig);
      await refresh();
    } catch (e) {
      setSignError(e instanceof GwError ? e.code : (e as { code?: number }).code === 4001 ? "rejected" : "failed");
    } finally {
      setSigning(false);
    }
  }, [w, refresh]);

  const signOut = useCallback(async () => {
    await gw.logout().catch(() => {});
    await refresh();
  }, [refresh]);

  const signedIn = !!me?.address && !!w.address && me.address.toLowerCase() === w.address.toLowerCase();
  const value = useMemo(() => ({ health, me, signedIn, signing, signError, signIn, signOut, refresh }), [health, me, signedIn, signing, signError, signIn, signOut, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
