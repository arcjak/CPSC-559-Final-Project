import { createVaultServiceFromLoader } from "@lab/features/vault/vault.core";
import { parseDeploymentMetadata } from "@lab/blockchain/deployment.schema";

export async function loadBrowserDeployment() {
  const response = await fetch("/deployment.json", { cache: "no-store" });
  if (!response.ok)
    throw new Error(
      "Deployment unavailable. Start Ganache and run npm run reset, then refresh.",
    );
  const data: unknown = await response.json();
  return parseDeploymentMetadata(data);
}
export async function createBrowserVaultService() {
  return createVaultServiceFromLoader(loadBrowserDeployment);
}
export type BrowserVaultService = Awaited<
  ReturnType<typeof createBrowserVaultService>
>;
