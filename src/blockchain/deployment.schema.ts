import { Interface, isAddress } from "ethers";
import { LOCAL_CHAIN_ID, LOCAL_NETWORK_ID } from "./local-network";
import { LabError } from "../utils/errors";

export const contractNames = ["BaselineVault", "SecureVault"] as const;
export type VaultContractName = (typeof contractNames)[number];

export interface ContractDeployment {
  name: VaultContractName;
  address: string;
  abi: string[];
  transactionHash: string;
  blockHash: string;
  runtimeCodeHash: string;
}

export interface DeploymentMetadata {
  schemaVersion: 1;
  deploymentId: string;
  chainId: number;
  networkId: number;
  genesisHash: string;
  deployedAt: string;
  contracts: Record<VaultContractName, ContractDeployment>;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
const hash = (value: unknown): value is string =>
  typeof value === "string" && /^0x[0-9a-fA-F]{64}$/.test(value);

export function parseDeploymentMetadata(value: unknown): DeploymentMetadata {
  const invalid = (): never => {
    throw new LabError(
      "validation",
      "Invalid deployment metadata. Run npm run deploy.",
    );
  };
  if (
    !record(value) ||
    value.schemaVersion !== 1 ||
    value.chainId !== LOCAL_CHAIN_ID ||
    value.networkId !== LOCAL_NETWORK_ID ||
    typeof value.deploymentId !== "string" ||
    !value.deploymentId ||
    !hash(value.genesisHash) ||
    typeof value.deployedAt !== "string" ||
    !Number.isFinite(Date.parse(value.deployedAt)) ||
    !record(value.contracts)
  )
    return invalid();
  for (const name of contractNames) {
    const entry = value.contracts[name];
    if (
      !record(entry) ||
      entry.name !== name ||
      typeof entry.address !== "string" ||
      !isAddress(entry.address) ||
      !hash(entry.transactionHash) ||
      !hash(entry.blockHash) ||
      !hash(entry.runtimeCodeHash) ||
      !Array.isArray(entry.abi) ||
      !entry.abi.every((fragment: unknown) => typeof fragment === "string")
    )
      return invalid();
    try {
      const abi = new Interface(entry.abi);
      for (const method of [
        "deposit()",
        "withdraw(uint256)",
        "balanceOf(address)",
        "totalBalance()",
      ])
        if (!abi.getFunction(method)) return invalid();
      for (const event of [
        "Deposited(address,uint256)",
        "Withdrawn(address,uint256)",
      ])
        if (!abi.getEvent(event)) return invalid();
      if (name === "SecureVault") {
        for (const method of ["owner()", "paused()", "withdrawalLimit()"])
          if (!abi.getFunction(method)) return invalid();
      }
    } catch {
      return invalid();
    }
  }
  // The runtime checks above validate the JSON boundary, including each named record.
  return value as unknown as DeploymentMetadata;
}
