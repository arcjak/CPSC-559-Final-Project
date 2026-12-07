import assert from "node:assert/strict";
import { ethers } from "hardhat";
import { securityTest, assertBacking } from "../fixtures/securityFixture";
import {
  confirmed,
  expectMinedRevert,
  expectRevert,
  vaultFixture,
} from "../fixtures/vaultFixture";

describe("Withdrawal cap policy", () => {
  securityTest("LI-BOUND", async () => {
    const f = await vaultFixture("SecureVault", 100n);
    await confirmed(await f.vaultFor(f.alice).deposit.send({ value: 201n }));
    await expectRevert(
      f.vaultFor(f.alice).withdraw.staticCall(101n),
      "Withdrawal limit exceeded",
    );
    await expectMinedRevert(
      f.vaultFor(f.alice).withdraw.send(101n, { gasLimit: 300_000 }),
    );
    assert.equal(await assertBacking(f, [f.alice.address]), 201n);
    await f.expectVaultEvent(
      await f.vaultFor(f.alice).withdraw.send(100n),
      "Withdrawn",
      [f.alice.address, 100n],
    );
    const backing = await assertBacking(f, [f.alice.address]);
    assert.equal(backing, 101n);
    return {
      observedBehavior:
        "101 wei was rejected against a 100 wei cap; exactly 100 wei succeeded, leaving 101 wei credit.",
      evidence: {
        capWei: String(
          await f.vault.getFunction("withdrawalLimit").staticCall(),
        ),
        remainingBackingWei: String(backing),
      },
    };
  });
  securityTest("LI-CONFIG", async () => {
    const f = await vaultFixture("SecureVault", 100n);
    const deployment = await (
      await ethers.getContractFactory("SecureVault")
    ).getDeployTransaction(0n);
    await expectRevert(
      ethers.provider.call({ ...deployment, from: f.owner.address }),
      "Zero withdrawal limit",
    );
    await expectRevert(
      f.vault.getFunction("setWithdrawalLimit").staticCall(0n),
      "Zero withdrawal limit",
    );
    await expectMinedRevert(
      f.vault.getFunction("setWithdrawalLimit").send(0n, { gasLimit: 300_000 }),
    );
    await confirmed(await f.vault.getFunction("pause").send());
    await f.expectVaultEvent(
      await f.vault.getFunction("setWithdrawalLimit").send(200n),
      "WithdrawalLimitUpdated",
      [100n, 200n],
    );
    assert.equal(
      await f.vault.getFunction("withdrawalLimit").staticCall(),
      200n,
    );
    return {
      observedBehavior:
        "Zero initial/update caps reverted; owner changed 100 to 200 wei while paused with the expected event.",
      evidence: {
        finalCapWei: String(
          await f.vault.getFunction("withdrawalLimit").staticCall(),
        ),
        paused: String(await f.vault.getFunction("paused").staticCall()),
      },
    };
  });
  securityTest("LI-SPLIT", async () => {
    const f = await vaultFixture("SecureVault", 100n);
    await confirmed(await f.vaultFor(f.alice).deposit.send({ value: 200n }));
    await confirmed(await f.vaultFor(f.alice).withdraw.send(100n));
    await confirmed(await f.vaultFor(f.alice).withdraw.send(100n));
    assert.equal(await assertBacking(f, [f.alice.address]), 0n);
    return {
      observedBehavior:
        "Two 100 wei withdrawals succeeded against a 100 wei cap; aggregate 200 wei was allowed by design.",
      evidence: {
        capWei: String(
          await f.vault.getFunction("withdrawalLimit").staticCall(),
        ),
        aggregateWithdrawnWei: "200",
        finalCreditWei: String(await f.account.balanceOf(f.alice.address)),
      },
    };
  });
});
