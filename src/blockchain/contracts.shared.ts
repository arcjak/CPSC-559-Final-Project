import {
  Contract,
  keccak256,
  type BaseContract,
  type ConstantContractMethod,
  type ContractMethod,
  type Signer,
} from "ethers";
import { contractNames, type DeploymentMetadata } from "./deployment.schema";
import { getProvider } from "./provider";
import { verifyLocalNetwork } from "./network";
import { LabError } from "../utils/errors";

export interface VaultContract extends BaseContract {
  deposit: ContractMethod<[], void>;
  withdraw: ContractMethod<[bigint], void>;
  balanceOf: ConstantContractMethod<[string], bigint>;
  totalBalance: ConstantContractMethod<[], bigint>;
}
export interface SecureVaultContract extends VaultContract {
  owner: ConstantContractMethod<[], string>;
  paused: ConstantContractMethod<[], boolean>;
  withdrawalLimit: ConstantContractMethod<[], bigint>;
}

export async function verifyDeployment(
  metadata: DeploymentMetadata,
): Promise<void> {
  await verifyLocalNetwork();
  const provider = getProvider();
  if ((await provider.getBlock(0))?.hash !== metadata.genesisHash) {
    throw new LabError(
      "validation",
      "Ganache was restarted. Run npm run reset to deploy and seed again.",
    );
  }
  for (const name of contractNames) {
    const entry = metadata.contracts[name];
    const receipt = await provider.getTransactionReceipt(entry.transactionHash);
    const code = await provider.getCode(entry.address);
    if (
      receipt?.status !== 1 ||
      receipt.blockHash !== entry.blockHash ||
      receipt.contractAddress?.toLowerCase() !== entry.address.toLowerCase() ||
      code === "0x" ||
      keccak256(code) !== entry.runtimeCodeHash
    ) {
      throw new LabError(
        "validation",
        `Stale ${name} deployment. Run npm run reset.`,
      );
    }
  }
}

export async function loadVaultContractsFromLoader(
  load: () => Promise<DeploymentMetadata>,
) {
  const metadata = await load();
  await verifyDeployment(metadata);
  const provider = getProvider();
  // Narrow dynamic ABI instances once here; feature code uses the typed common API.
  const contracts = {
    BaselineVault: new Contract(
      metadata.contracts.BaselineVault.address,
      metadata.contracts.BaselineVault.abi,
      provider,
    ) as unknown as VaultContract,
    SecureVault: new Contract(
      metadata.contracts.SecureVault.address,
      metadata.contracts.SecureVault.abi,
      provider,
    ) as unknown as SecureVaultContract,
  };
  async function assertCurrent(): Promise<void> {
    if ((await load()).deploymentId !== metadata.deploymentId) {
      throw new LabError(
        "validation",
        "The classroom deployment changed. Reconnect the vault service.",
      );
    }
    await verifyDeployment(metadata);
  }
  return { metadata, contracts, assertCurrent };
}

export function connectVault(
  contract: VaultContract,
  signer: Signer,
): VaultContract {
  return contract.connect(signer) as VaultContract;
}
