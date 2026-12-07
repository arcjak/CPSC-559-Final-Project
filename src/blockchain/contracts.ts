import { loadDeploymentMetadata, deploymentPath } from "./deployment";
import { loadVaultContractsFromLoader } from "./contracts.shared";
export * from "./contracts.shared";
export async function loadVaultContracts(path = deploymentPath) {
  return loadVaultContractsFromLoader(() => loadDeploymentMetadata(path));
}
