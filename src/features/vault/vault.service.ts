import {
  deploymentPath,
  loadDeploymentMetadata,
} from "../../blockchain/deployment";
import { createVaultServiceFromLoader } from "./vault.core";
export async function createVaultService(path = deploymentPath) {
  return createVaultServiceFromLoader(() => loadDeploymentMetadata(path));
}
