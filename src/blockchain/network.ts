import { getAddress, type JsonRpcSigner } from "ethers";
import { assertLocalGanache, LOCAL_RPC_URL } from "./local-network";
import { getProvider } from "./provider";
import { LabError, normalizeError } from "../utils/errors";

export async function verifyLocalNetwork(): Promise<void> {
  try {
    await assertLocalGanache(getProvider());
  } catch (error: unknown) {
    throw new LabError(
      "connection",
      `Local Ganache check failed at ${LOCAL_RPC_URL}: ${normalizeError(error).message}`,
    );
  }
}

export async function getDevelopmentAccounts(): Promise<readonly string[]> {
  await verifyLocalNetwork();
  return (await getProvider().listAccounts()).map((signer) => signer.address);
}

export async function getDevelopmentSigner(
  account: string,
): Promise<JsonRpcSigner> {
  const address = getAddress(account);
  const accounts = await getDevelopmentAccounts();
  if (!accounts.includes(address))
    throw new LabError(
      "validation",
      "Select an unlocked local development account.",
    );
  return getProvider().getSigner(address);
}
