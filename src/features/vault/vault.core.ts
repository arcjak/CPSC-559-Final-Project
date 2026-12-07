import { getAddress } from "ethers";
import {
  loadVaultContractsFromLoader,
  connectVault,
} from "../../blockchain/contracts.shared";
import type { DeploymentMetadata } from "../../blockchain/deployment.schema";
import { getDevelopmentSigner } from "../../blockchain/network";
import { getProvider } from "../../blockchain/provider";
import { LabError } from "../../utils/errors";
import { submitTransaction } from "../transactions/transaction.service";
import type {
  AccountBalance,
  DepositRequest,
  VaultState,
  VaultVersion,
  WithdrawalRequest,
} from "./vault.types";

export async function createVaultServiceFromLoader(
  load: () => Promise<DeploymentMetadata>,
) {
  const context = await loadVaultContractsFromLoader(load);
  function select(version: VaultVersion) {
    switch (version) {
      case "baseline":
        return context.contracts.BaselineVault;
      case "secure":
        return context.contracts.SecureVault;
      default:
        throw new LabError("validation", "Unknown vault version.");
    }
  }
  async function getState(version: VaultVersion): Promise<VaultState> {
    await context.assertCurrent();
    const contract = select(version);
    const blockNumber = await getProvider().getBlockNumber();
    const options = { blockTag: blockNumber };
    const common = {
      address: await contract.getAddress(),
      totalBalanceWei: await contract.totalBalance(options),
      blockNumber,
    };
    if (version === "baseline") return { ...common, version };
    const secure = context.contracts.SecureVault;
    return {
      ...common,
      version,
      owner: await secure.owner(options),
      paused: await secure.paused(options),
      withdrawalLimitWei: await secure.withdrawalLimit(options),
    };
  }
  async function getAccountBalance(
    version: VaultVersion,
    account: string,
  ): Promise<AccountBalance> {
    await context.assertCurrent();
    const address = getAddress(account);
    return {
      version,
      account: address,
      balanceWei: await select(version).balanceOf(address),
    };
  }
  async function transact(
    request: DepositRequest | WithdrawalRequest,
    operation: "deposit" | "withdraw",
    onSubmitted?: (hash: string) => void,
  ) {
    const contract = select(request.version);
    return submitTransaction(
      async () => {
        await context.assertCurrent();
        if (typeof request.amountWei !== "bigint" || request.amountWei <= 0n)
          throw new LabError(
            "validation",
            "Amount must be a positive bigint in wei.",
          );
        const signer = await getDevelopmentSigner(request.account);
        const connected = connectVault(contract, signer);
        return operation === "deposit"
          ? connected.deposit.send({ value: request.amountWei })
          : connected.withdraw.send(
              request.amountWei,
              "submitReverting" in request && request.submitReverting
                ? { gasLimit: 300_000 }
                : {},
            );
      },
      contract,
      onSubmitted,
    );
  }
  return {
    getState,
    getAccountBalance,
    deposit: (request: DepositRequest, onSubmitted?: (hash: string) => void) =>
      transact(request, "deposit", onSubmitted),
    withdraw: (
      request: WithdrawalRequest,
      onSubmitted?: (hash: string) => void,
    ) => transact(request, "withdraw", onSubmitted),
  };
}
