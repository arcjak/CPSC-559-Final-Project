import { useCallback, useEffect, useRef, useState } from "react";
import type { VaultState, VaultVersion } from "@lab/features/vault/vault.types";
import { ethToWei } from "@lab/utils/currency";
import { normalizeError } from "@lab/utils/errors";
import {
  createBrowserVaultService,
  type BrowserVaultService,
} from "../../../shared/blockchain/service";
import { useTransactions } from "../../transactions/hooks/useTransactions";

export function useVault(
  version: VaultVersion,
  account: string,
  connected: boolean,
) {
  const [state, setState] = useState<VaultState | null>(null);
  const [balanceWei, setBalanceWei] = useState<bigint | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const service = useRef<BrowserVaultService | null>(null);
  const sequence = useRef(0);
  const transactions = useTransactions();
  const refresh = useCallback(async () => {
    const request = ++sequence.current;
    if (!connected || !account) {
      setState(null);
      setBalanceWei(null);
      setLoading(false);
      service.current = null;
      return;
    }
    setLoading(true);
    try {
      const next = await createBrowserVaultService();
      const [state, balance] = await Promise.all([
        next.getState(version),
        next.getAccountBalance(version, account),
      ]);
      if (request !== sequence.current) return;
      service.current = next;
      setState(state);
      setBalanceWei(balance.balanceWei);
      setError(null);
    } catch (error: unknown) {
      if (request !== sequence.current) return;
      service.current = null;
      setState(null);
      setBalanceWei(null);
      setError(normalizeError(error).message);
    } finally {
      if (request === sequence.current) setLoading(false);
    }
  }, [version, account, connected]);
  useEffect(() => {
    setState(null);
    setBalanceWei(null);
    service.current = null;
    void refresh();
    const timer = window.setInterval(() => {
      void refresh();
    }, 2000);
    return () => {
      sequence.current++;
      window.clearInterval(timer);
    };
  }, [refresh, transactions.revision]);
  async function submit(
    operation: "deposit" | "withdraw",
    amountEth: string,
  ): Promise<boolean> {
    const current = service.current;
    if (!current || !connected || !account) return false;
    const amountWei = ethToWei(amountEth);
    const request = { version, account, amountWei };
    const result = await transactions.execute(
      { ...request, operation, recipient: state?.address },
      (notify) =>
        operation === "deposit"
          ? current.deposit(request, notify)
          : current.withdraw({ ...request, submitReverting: true }, notify),
    );
    return result?.status === "confirmed";
  }
  return {
    state,
    balanceWei,
    loading,
    error,
    refresh,
    submit,
    pending: transactions.pending,
  };
}
