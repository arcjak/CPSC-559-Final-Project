import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { VaultVersion } from "@lab/features/vault/vault.types";
import type {
  TransactionResult,
  TransactionStatus,
} from "@lab/features/transactions/transaction.types";
import { getTransactionReceipt } from "@lab/features/transactions/transaction.service";
import { normalizeError } from "@lab/utils/errors";

export interface TransactionEntry {
  id: string;
  operation: "deposit" | "withdraw";
  version: VaultVersion;
  account: string;
  amountWei: bigint;
  status: TransactionStatus;
  hash: string | null;
  error: string | null;
  createdAt: string;
  awaitingReceipt: boolean;
  recipient?: string;
}
interface TransactionStore {
  entries: TransactionEntry[];
  pending: boolean;
  revision: number;
  execute: (
    request: Pick<
      TransactionEntry,
      "operation" | "version" | "account" | "amountWei" | "recipient"
    >,
    action: (onSubmitted: (hash: string) => void) => Promise<TransactionResult>,
  ) => Promise<TransactionResult | null>;
}
const Context = createContext<TransactionStore | null>(null);

export function TransactionProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<TransactionEntry[]>([]);
  const [revision, setRevision] = useState(0);
  const locked = useRef(false);
  const execute: TransactionStore["execute"] = useCallback(
    async (request, action) => {
      if (locked.current) return null;
      locked.current = true;
      const id = crypto.randomUUID();
      const entry: TransactionEntry = {
        ...request,
        id,
        status: "pending",
        hash: null,
        error: null,
        createdAt: new Date().toISOString(),
        awaitingReceipt: false,
      };
      setEntries((previous) => [entry, ...previous]);
      function update(patch: Partial<TransactionEntry>) {
        setEntries((previous) =>
          previous.map((item) =>
            item.id === id ? { ...item, ...patch } : item,
          ),
        );
      }
      try {
        const result = await action((hash) => update({ hash }));
        update({
          status: result.status,
          hash: result.hash,
          error: result.status === "failed" ? result.error.message : null,
          awaitingReceipt: result.status === "pending",
        });
        if (result.status !== "pending") locked.current = false;
        if (result.status === "confirmed") setRevision((value) => value + 1);
        return result;
      } catch (error: unknown) {
        update({ status: "failed", error: normalizeError(error).message });
        locked.current = false;
        return null;
      }
    },
    [],
  );
  useEffect(() => {
    const pending = entries.filter(
      (entry) =>
        entry.awaitingReceipt && entry.status === "pending" && entry.hash,
    );
    if (!pending.length) return;
    let active = true;
    const timer = window.setInterval(() => {
      void Promise.all(
        pending.map(async (entry) => {
          try {
            const receipt = await getTransactionReceipt(entry.hash!);
            if (!active || !receipt) return;
            setEntries((previous) =>
              previous.map((item) =>
                item.id === entry.id
                  ? {
                      ...item,
                      status:
                        receipt.status === "success" ? "confirmed" : "failed",
                      awaitingReceipt: false,
                      error:
                        receipt.status === "success"
                          ? null
                          : "Transaction reverted on the local chain.",
                    }
                  : item,
              ),
            );
            locked.current = false;
            if (receipt.status === "success") setRevision((value) => value + 1);
          } catch {
            /* Keep an unconfirmed transaction pending during a disconnection. */
          }
        }),
      );
    }, 2000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [entries]);
  return (
    <Context.Provider
      value={{
        entries,
        pending: entries.some((entry) => entry.status === "pending"),
        revision,
        execute,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useTransactions(): TransactionStore {
  const context = useContext(Context);
  if (!context) throw new Error("TransactionProvider is required.");
  return context;
}
