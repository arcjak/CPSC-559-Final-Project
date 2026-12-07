import { Interface } from "ethers";
import { verifyDeployment } from "../../blockchain/contracts.shared";
import type { DeploymentMetadata } from "../../blockchain/deployment.schema";
import { getProvider } from "../../blockchain/provider";
import type { VaultVersion } from "../vault/vault.types";

export interface ChainTransaction {
  hash: string;
  version: VaultVersion;
  operation: string;
  from: string;
  to: string | null;
  valueWei: bigint;
  transferredValueWei: bigint;
  amountWei: bigint | null;
  status: "confirmed" | "reverted";
  blockNumber: number;
  createdAt: string;
  events: {
    name: "Deposited" | "Withdrawn";
    account: string;
    amountWei: bigint;
  }[];
}
export interface ChainHistory {
  deploymentId: string;
  addresses: string[];
  entries: ChainTransaction[];
  scannedThrough: number;
  latestBlock: number;
}

/** Observe receipts and logs, including terminal transactions and mined reverts.
 * No simulated transactions or inferred internal transfer trace is generated.
 */
export function createChainHistoryReader(
  load: () => Promise<DeploymentMetadata>,
) {
  let deploymentId = "";
  let scannedThrough = -1;
  let scannedHash: string | null = null;
  let entries: ChainTransaction[] = [];
  return async (): Promise<ChainHistory> => {
    const metadata = await load();
    await verifyDeployment(metadata);
    const provider = getProvider();
    const latest = await provider.getBlock("latest");
    if (!latest) throw new Error("Latest Ganache block unavailable.");
    const contracts = [
      metadata.contracts.BaselineVault,
      metadata.contracts.SecureVault,
    ];
    const addresses = contracts.map((contract) =>
      contract.address.toLowerCase(),
    );
    const receipts = await Promise.all(
      contracts.map((contract) =>
        provider.getTransactionReceipt(contract.transactionHash),
      ),
    );
    if (receipts.some((receipt) => !receipt))
      throw new Error("Deployment receipts unavailable.");
    const firstBlock = Math.min(
      ...receipts.map((receipt) => receipt!.blockNumber),
    );
    if (
      deploymentId !== metadata.deploymentId ||
      scannedThrough > latest.number ||
      (scannedHash &&
        (await provider.getBlock(scannedThrough))?.hash !== scannedHash)
    ) {
      deploymentId = metadata.deploymentId;
      scannedThrough = firstBlock - 1;
      scannedHash = null;
      entries = [];
    }
    // Bound each read; subsequent polls continue until caught up.
    const end = Math.min(latest.number, scannedThrough + 200);
    if (end > scannedThrough) {
      const logs = await provider.getLogs({
        address: contracts.map((contract) => contract.address),
        fromBlock: scannedThrough + 1,
        toBlock: end,
      });
      const touching = new Set(logs.map((log) => log.transactionHash));
      const additions: ChainTransaction[] = [];
      let endHash: string | null = null;
      for (let number = scannedThrough + 1; number <= end; number++) {
        const block = await provider.getBlock(number, true);
        if (!block?.hash) throw new Error(`Block ${number} unavailable.`);
        endHash = block.hash;
        for (const tx of block.prefetchedTransactions) {
          let index = tx.to ? addresses.indexOf(tx.to.toLowerCase()) : -1;
          const deploymentIndex = contracts.findIndex(
            (contract) => contract.transactionHash === tx.hash,
          );
          const txLogs = logs.filter((log) => log.transactionHash === tx.hash);
          if (index < 0 && touching.has(tx.hash))
            index = addresses.indexOf(txLogs[0]!.address.toLowerCase());
          if (index < 0) index = deploymentIndex;
          if (index < 0) continue;
          const receipt = await provider.getTransactionReceipt(tx.hash);
          if (!receipt || receipt.blockHash !== block.hash)
            throw new Error("Chain changed while reading history; retrying.");
          const contract = contracts[index]!;
          const abi = new Interface(contract.abi);
          let operation =
            deploymentIndex >= 0 ? "Deploy vault" : "Contract interaction";
          let amountWei: bigint | null = null;
          try {
            if (tx.to?.toLowerCase() === contract.address.toLowerCase()) {
              const parsed = abi.parseTransaction({
                data: tx.data,
                value: tx.value,
              });
              if (parsed?.name === "deposit") {
                operation = "Deposit";
                amountWei = tx.value;
              } else if (parsed?.name === "withdraw") {
                operation = "Withdrawal";
                amountWei = parsed.args[0] as bigint;
              } else if (parsed) operation = parsed.name;
            }
          } catch {
            /* Unknown calldata stays a contract interaction. */
          }
          const events: ChainTransaction["events"] = [];
          for (const log of txLogs) {
            const parsed = abi.parseLog(log);
            if (parsed?.name === "Deposited" || parsed?.name === "Withdrawn")
              events.push({
                name: parsed.name,
                account: parsed.args[0] as string,
                amountWei: parsed.args[1] as bigint,
              });
          }
          additions.push({
            hash: tx.hash,
            version: index === 0 ? "baseline" : "secure",
            operation,
            from: tx.from,
            to: tx.to,
            valueWei: tx.value,
            transferredValueWei: receipt.status === 1 ? tx.value : 0n,
            amountWei,
            status: receipt.status === 1 ? "confirmed" : "reverted",
            blockNumber: number,
            createdAt: new Date(block.timestamp * 1000).toISOString(),
            events,
          });
        }
      }
      entries.push(...additions);
      scannedThrough = end;
      scannedHash = endHash;
    }
    return {
      deploymentId,
      addresses,
      entries: [...entries].reverse(),
      scannedThrough,
      latestBlock: latest.number,
    };
  };
}
