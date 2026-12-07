import { randomUUID } from "node:crypto";
import { ContractFactory, Interface, keccak256 } from "ethers";
import { artifacts } from "hardhat";
import {
  contractNames,
  deploymentPath,
  type ContractDeployment,
  type DeploymentMetadata,
} from "../../src/blockchain/deployment";
import {
  LOCAL_CHAIN_ID,
  LOCAL_NETWORK_ID,
} from "../../src/blockchain/local-network";
import {
  getDevelopmentAccounts,
  getDevelopmentSigner,
} from "../../src/blockchain/network";
import { closeProvider, getProvider } from "../../src/blockchain/provider";
import { ethToWei } from "../../src/utils/currency";
import { normalizeError } from "../../src/utils/errors";
import { exportArtifacts } from "./exportArtifacts";

export const initialWithdrawalLimitWei = ethToWei("10");

export async function deployVaults(
  path = deploymentPath,
): Promise<DeploymentMetadata> {
  const accounts = await getDevelopmentAccounts();
  const ownerAddress = accounts[0];
  if (!ownerAddress) throw new Error("A local deployer account is required.");
  const owner = await getDevelopmentSigner(ownerAddress);
  const provider = getProvider();
  const genesis = await provider.getBlock(0);
  if (!genesis?.hash) throw new Error("Cannot read Ganache genesis block.");
  async function deploy(
    name: (typeof contractNames)[number],
  ): Promise<ContractDeployment> {
    const artifact = await artifacts.readArtifact(name);
    const factory = new ContractFactory(artifact.abi, artifact.bytecode, owner);
    const vault = await factory.deploy(
      ...(name === "SecureVault" ? [initialWithdrawalLimitWei] : []),
    );
    await vault.waitForDeployment();
    const receipt = await vault.deploymentTransaction()?.wait(1, 30_000);
    if (!receipt || receipt.status !== 1)
      throw new Error(`${name} deployment was not confirmed.`);
    const address = await vault.getAddress();
    return {
      name,
      address,
      abi: new Interface(artifact.abi).format(),
      transactionHash: receipt.hash,
      blockHash: receipt.blockHash,
      runtimeCodeHash: keccak256(await provider.getCode(address)),
    };
  }
  const baseline = await deploy("BaselineVault");
  const secure = await deploy("SecureVault");
  const block = await provider.getBlock(secure.blockHash);
  if (!block) throw new Error("Cannot read the deployment timestamp.");
  const metadata: DeploymentMetadata = {
    schemaVersion: 1,
    deploymentId: randomUUID(),
    chainId: LOCAL_CHAIN_ID,
    networkId: LOCAL_NETWORK_ID,
    genesisHash: genesis.hash,
    deployedAt: new Date(block.timestamp * 1000).toISOString(),
    contracts: { BaselineVault: baseline, SecureVault: secure },
  };
  await exportArtifacts(metadata, path);
  return metadata;
}

if (require.main === module) {
  void deployVaults()
    .then((metadata) => {
      console.log(
        `Deployed both vaults on chain ${metadata.chainId}. Metadata: ${deploymentPath}`,
      );
      for (const contract of Object.values(metadata.contracts))
        console.log(`${contract.name}: ${contract.address}`);
    })
    .catch((error: unknown) => {
      console.error(normalizeError(error).message);
      process.exitCode = 1;
    })
    .finally(closeProvider);
}
