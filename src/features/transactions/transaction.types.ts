import type { ReadableError } from "../../utils/errors";

export type TransactionStatus = "pending" | "confirmed" | "failed";
export interface PendingTransaction {
  status: "pending";
  hash: string;
  receipt: null;
  events: VaultEvent[];
}

export interface TransactionReceipt {
  hash: string;
  blockNumber: number;
  blockHash: string;
  from: string;
  to: string | null;
  gasUsed: bigint;
  feeWei: bigint;
  status: "success" | "reverted";
}
export type VaultEvent =
  | { name: "Deposited" | "Withdrawn"; account: string; amountWei: bigint }
  | { name: "Paused" | "Unpaused"; account: string }
  | {
      name: "WithdrawalLimitUpdated";
      previousLimitWei: bigint;
      newLimitWei: bigint;
    };

export type TransactionResult =
  | PendingTransaction
  | {
      status: "confirmed";
      hash: string;
      receipt: TransactionReceipt;
      events: VaultEvent[];
    }
  | {
      status: "failed";
      hash: string | null;
      receipt: TransactionReceipt | null;
      events: VaultEvent[];
      error: ReadableError;
    };
