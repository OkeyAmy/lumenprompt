"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  DEMO_STELLAR_ADDRESS,
  connectFreighterWallet,
  fetchXlmBalance,
  getActiveNetwork,
  getExistingFreighterAddress,
  isFreighterInstalled,
  type StellarNetworkConfig,
} from "@/lib/stellar";

interface StellarWalletContextValue {
  address: string | null;
  isConnected: boolean;
  isDemoMode: boolean;
  isConnecting: boolean;
  hasFreighter: boolean;
  balanceXlm: string;
  network: StellarNetworkConfig;
  error: string | null;
  connect: () => Promise<void>;
  connectDemo: () => Promise<void>;
  disconnect: () => void;
  refreshBalance: () => Promise<void>;
  clearError: () => void;
}

const StellarWalletContext = createContext<
  StellarWalletContextValue | undefined
>(undefined);

const STORAGE_KEY = "lumenprompt_stellar_wallet";

export function StellarProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  const [address, setAddress] = useState<string | null>(null);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [hasFreighter, setHasFreighter] = useState(false);
  const [balanceXlm, setBalanceXlm] = useState("0.00");
  const [error, setError] = useState<string | null>(null);

  const network = useMemo(() => getActiveNetwork(), []);

  const registerUser = useCallback(async (walletAddress: string) => {
    try {
      await fetch("/api/user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ walletAddress }),
      });
    } catch {
      // Optional backend registration when MongoDB is not configured locally
    }
  }, []);

  const refreshBalance = useCallback(async () => {
    if (!address) {
      setBalanceXlm("0.00");
      return;
    }
    if (isDemoMode) {
      setBalanceXlm("10000.00");
      return;
    }
    const bal = await fetchXlmBalance(address, network);
    setBalanceXlm(bal);
  }, [address, isDemoMode, network]);

  useEffect(() => {
    let active = true;
    const init = async () => {
      const installed = await isFreighterInstalled();
      if (!active) return;
      setHasFreighter(installed);

      if (installed) {
        const existing = await getExistingFreighterAddress();
        if (existing && active) {
          setAddress(existing);
          setIsDemoMode(false);
          return;
        }
      }

      if (typeof window !== "undefined") {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved === "demo" && active) {
          setAddress(DEMO_STELLAR_ADDRESS);
          setIsDemoMode(true);
        }
      }
    };
    init();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    refreshBalance();
  }, [refreshBalance]);

  const connectDemo = useCallback(async () => {
    setError(null);
    setAddress(DEMO_STELLAR_ADDRESS);
    setIsDemoMode(true);
    setBalanceXlm("10000.00");
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, "demo");
    }
    await registerUser(DEMO_STELLAR_ADDRESS);
  }, [registerUser]);

  const connect = useCallback(async () => {
    setIsConnecting(true);
    setError(null);
    try {
      const installed = await isFreighterInstalled();
      setHasFreighter(installed);

      if (!installed) {
        await connectDemo();
        return;
      }

      const connection = await connectFreighterWallet();
      setAddress(connection.address);
      setIsDemoMode(false);
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(STORAGE_KEY);
      }
      await registerUser(connection.address);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to connect Freighter";
      setError(msg);
    } finally {
      setIsConnecting(false);
    }
  }, [connectDemo, registerUser]);

  const disconnect = useCallback(() => {
    setAddress(null);
    setIsDemoMode(false);
    setBalanceXlm("0.00");
    setError(null);
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const value = useMemo<StellarWalletContextValue>(
    () => ({
      address,
      isConnected: Boolean(address),
      isDemoMode,
      isConnecting,
      hasFreighter,
      balanceXlm,
      network,
      error,
      connect,
      connectDemo,
      disconnect,
      refreshBalance,
      clearError,
    }),
    [
      address,
      isDemoMode,
      isConnecting,
      hasFreighter,
      balanceXlm,
      network,
      error,
      connect,
      connectDemo,
      disconnect,
      refreshBalance,
      clearError,
    ]
  );

  return (
    <QueryClientProvider client={queryClient}>
      <StellarWalletContext.Provider value={value}>
        {children}
      </StellarWalletContext.Provider>
    </QueryClientProvider>
  );
}

export function useStellarWallet() {
  const ctx = useContext(StellarWalletContext);
  if (!ctx) {
    throw new Error("useStellarWallet must be used inside StellarProvider");
  }
  return ctx;
}
