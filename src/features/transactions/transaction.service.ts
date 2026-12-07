import {
  isError,
  type BaseContract,
  type ContractTransactionResponse,
  type TransactionReceipt as EthersReceipt,
} from "ethers";
import { getProvider } from "../../blockchain/provider";
import { verifyLocalNetwork } from "../../blockchain/network";
import { normalizeError } from "../../utils/errors";
import type {
  TransactionReceipt,
  TransactionResult,
  VaultEvent,
} from "./transaction.types";

function normalizeReceipt(receipt: EthersReceipt): TransactionReceipt {
  return {
    hash: receipt.hash,
    blockNumber: receipt.blockNumber,
    blockHash: receipt.blockHash,
    from: receipt.from,
    to: receipt.to,
    gasUsed: receipt.gasUsed,
    feeWei: receipt.fee,
    status: receipt.status === 1 ? "success" : "reverted",
  };
}

export async function getTransactionReceipt(
  hash: string,
): Promise<TransactionReceipt | null> {
  await verifyLocalNetwork();
  const receipt = await getProvider().getTransactionReceipt(hash);
  return receipt ? normalizeReceipt(receipt) : null;
}

async function interpretEvents(
  receipt: EthersReceipt,
  contract: BaseContract,
): Promise<VaultEvent[]> {
  const address = (await contract.getAddress()).toLowerCase();
  const events: VaultEvent[] = [];
  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== address) continue;
    const event = contract.interface.parseLog(log);
    if (!event) continue;
    const first: unknown = event.args[0];
    const second: unknown = event.args[1];
    if (
      (event.name === "Deposited" || event.name === "Withdrawn") &&
      typeof first === "string" &&
      typeof second === "bigint"
    ) {
      events.push({ name: event.name, account: first, amountWei: second });
    } else if (
      (event.name === "Paused" || event.name === "Unpaused") &&
      typeof first === "string"
    ) {
      events.push({ name: event.name, account: first });
    } else if (
      event.name === "WithdrawalLimitUpdated" &&
      typeof first === "bigint" &&
      typeof second === "bigint"
    ) {
      events.push({
        name: event.name,
        previousLimitWei: first,
        newLimitWei: second,
      });
    }
  }
  return events;
}

export async function waitForConfirmation(
  transaction: ContractTransactionResponse,
  contract: BaseContract,
): Promise<TransactionResult> {
  try {
    const receipt = await transaction.wait(1, 30_000);
    if (!receipt)
      return {
        status: "pending",
        hash: transaction.hash,
        receipt: null,
        events: [],
      };
    if (receipt.status !== 1)
      throw new Error("No successful transaction receipt received.");
    return {
      status: "confirmed",
      hash: receipt.hash,
      receipt: normalizeReceipt(receipt),
      events: await interpretEvents(receipt, contract),
    };
  } catch (error: unknown) {
    // A timeout does not prove failure; the hash can be queried again later.
    if (isError(error, "TIMEOUT"))
      return {
        status: "pending",
        hash: transaction.hash,
        receipt: null,
        events: [],
      };
    const receipt = isError(error, "CALL_EXCEPTION") ? error.receipt : null;
    return {
      status: "failed",
      hash: transaction.hash,
      receipt: receipt ? normalizeReceipt(receipt) : null,
      events: [],
      error: normalizeError(error),
    };
  }
}

export async function submitTransaction(
  action: () => Promise<ContractTransactionResponse>,
  contract: BaseContract,
  onSubmitted?: (hash: string) => void,
): Promise<TransactionResult> {
  try {
    const transaction = await action();
    // An observer failure must not hide a transaction that was already broadcast.
    try {
      onSubmitted?.(transaction.hash);
    } catch {
      /* Confirmation is authoritative. */
    }
    return await waitForConfirmation(transaction, contract);
  } catch (error: unknown) {
    return {
      status: "failed",
      hash: null,
      receipt: null,
      events: [],
      error: normalizeError(error),
    };
  }
}
