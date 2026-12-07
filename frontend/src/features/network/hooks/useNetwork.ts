import { useCallback, useEffect, useRef, useState } from "react";
import { getDevelopmentAccounts } from "@lab/blockchain/network";
import { normalizeError } from "@lab/utils/errors";
import { getProvider } from "@lab/blockchain/provider";

export function useNetwork() {
  const [status, setStatus] = useState<
    "connecting" | "connected" | "disconnected"
  >("connecting");
  const [accounts, setAccounts] = useState<readonly string[]>([]);
  const [account, setAccount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [walletBalances, setWalletBalances] = useState<
    Readonly<Record<string, bigint>>
  >({});
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++sequence.current;
    try {
      const next = await getDevelopmentAccounts();
      const block = await getProvider().getBlockNumber();
      const balances = await Promise.all(
        next.map(
          async (address) =>
            [address, await getProvider().getBalance(address, block)] as const,
        ),
      );
      if (request !== sequence.current) return;
      setAccounts(next);
      setWalletBalances(Object.fromEntries(balances));
      setAccount((current) =>
        next.includes(current) ? current : (next[1] ?? next[0] ?? ""),
      );
      setStatus("connected");
      setError(null);
    } catch (error: unknown) {
      if (request !== sequence.current) return;
      setStatus("disconnected");
      setAccounts([]);
      setWalletBalances({});
      setAccount("");
      setError(normalizeError(error).message);
    }
  }, []);
  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => {
      void refresh();
    }, 2000);
    return () => {
      sequence.current++;
      window.clearInterval(timer);
    };
  }, [refresh]);
  return {
    status,
    accounts,
    account,
    setAccount,
    error,
    refresh,
    walletBalances,
  };
}
