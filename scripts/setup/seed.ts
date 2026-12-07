import { deploymentPath } from "../../src/blockchain/deployment";
import { getDevelopmentAccounts } from "../../src/blockchain/network";
import { closeProvider } from "../../src/blockchain/provider";
import { createVaultService } from "../../src/features/vault/vault.service";
import type { VaultVersion } from "../../src/features/vault/vault.types";
import { ethToWei } from "../../src/utils/currency";
import { LabError, normalizeError } from "../../src/utils/errors";
import { initialWithdrawalLimitWei } from "../deployment/deploy";

export const seedAmountsWei = [ethToWei("5"), ethToWei("3")] as const;

/** Retry-safe top-up of known demo users; refuse to silently overwrite a used demo. */
export async function seedVaults(path = deploymentPath): Promise<void> {
  const accounts = await getDevelopmentAccounts();
  const alice = accounts[1];
  const bob = accounts[2];
  if (!alice || !bob)
    throw new Error("Three local accounts required for seeding.");
  const plan = [
    { account: alice, amountWei: seedAmountsWei[0] },
    { account: bob, amountWei: seedAmountsWei[1] },
  ];
  const service = await createVaultService(path);
  const versions: VaultVersion[] = ["baseline", "secure"];
  // Validate BOTH vaults before sending any deposits.
  for (const version of versions) {
    const state = await service.getState(version);
    let credited = 0n;
    for (const user of plan) {
      const current = await service.getAccountBalance(version, user.account);
      if (current.balanceWei > user.amountWei)
        throw new LabError(
          "validation",
          "Demo balances exceed seed targets. Run npm run reset.",
        );
      credited += current.balanceWei;
    }
    if (
      state.totalBalanceWei !== credited ||
      (state.version === "secure" &&
        (state.paused ||
          state.withdrawalLimitWei !== initialWithdrawalLimitWei))
    ) {
      throw new LabError(
        "validation",
        "Demo state is not suitable for seeding. Run npm run reset.",
      );
    }
  }
  for (const version of versions) {
    for (const user of plan) {
      const current = await service.getAccountBalance(version, user.account);
      const amountWei = user.amountWei - current.balanceWei;
      if (amountWei === 0n) continue;
      const result = await service.deposit({
        version,
        account: user.account,
        amountWei,
      });
      if (result.status === "failed")
        throw new LabError(result.error.code, result.error.message);
      if (result.status === "pending")
        throw new Error(
          `Seed transaction ${result.hash} is still pending. Check it before retrying.`,
        );
    }
  }
}

if (require.main === module) {
  void seedVaults()
    .then(() =>
      console.log(
        "Seeded both vaults: account 1 = 5 ETH; account 2 = 3 ETH; total = 8 ETH each.",
      ),
    )
    .catch((error: unknown) => {
      console.error(normalizeError(error).message);
      process.exitCode = 1;
    })
    .finally(closeProvider);
}
