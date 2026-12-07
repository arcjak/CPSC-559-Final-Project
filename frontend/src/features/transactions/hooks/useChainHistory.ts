import { useEffect, useState } from "react";
import {
  createChainHistoryReader,
  type ChainHistory,
} from "@lab/features/transactions/chain-history.service";
import { loadBrowserDeployment } from "../../../shared/blockchain/service";

export function useChainHistory() {
  const [history, setHistory] = useState<ChainHistory | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    let busy = false;
    const read = createChainHistoryReader(loadBrowserDeployment);
    const refresh = async () => {
      if (busy) return;
      busy = true;
      try {
        const result = await read();
        if (active) {
          setHistory(result);
          setError(null);
        }
      } catch (error: unknown) {
        if (active) {
          setHistory(null);
          setError(
            error instanceof Error
              ? error.message
              : "Chain history unavailable.",
          );
        }
      } finally {
        busy = false;
      }
    };
    void refresh();
    const timer = window.setInterval(() => {
      void refresh();
    }, 2000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);
  return { history, error };
}
