import assert from "node:assert/strict";
import { ethers } from "hardhat";
import { securityTest, assertBacking } from "../fixtures/securityFixture";
import {
  confirmed,
  expectMinedRevert,
  expectRevert,
  vaultFixture,
  defaultWithdrawalLimit,
} from "../fixtures/vaultFixture";

describe("Administrative authority", () => {
  securityTest("AC-DENY", async () => {
    const f = await vaultFixture("SecureVault");
    await confirmed(await f.vaultFor(f.alice).deposit.send({ value: 100n }));
    const outsider = f.vault.connect(f.bob);
    for (const method of ["pause", "unpause", "setWithdrawalLimit"]) {
      const args = method === "setWithdrawalLimit" ? [1n] : [];
      await expectRevert(
        outsider.getFunction(method).staticCall(...args),
        "Ownable: caller is not the owner",
      );
      await expectMinedRevert(
        outsider.getFunction(method).send(...args, { gasLimit: 300_000 }),
      );
    }
    assert.equal(await f.vault.getFunction("paused").staticCall(), false);
    assert.equal(
      await f.vault.getFunction("withdrawalLimit").staticCall(),
      defaultWithdrawalLimit,
    );
    const backing = await assertBacking(f, [f.alice.address]);
    return {
      observedBehavior:
        "All three unauthorized admin operations reverted as mined transactions; control settings and credit remained unchanged.",
      evidence: {
        rejectedOperations: "3",
        remainingBackingWei: String(backing),
        paused: String(await f.vault.getFunction("paused").staticCall()),
      },
    };
  });

  securityTest("AC-TRANSFER", async () => {
    const f = await vaultFixture("SecureVault");
    const receipt = await confirmed(
      await f.vault.getFunction("transferOwnership").send(f.bob.address),
    );
    const event = receipt.logs
      .map((log) => f.vault.interface.parseLog(log))
      .find((log) => log?.name === "OwnershipTransferred");
    assert.equal(event?.args[0], f.owner.address);
    assert.equal(event?.args[1], f.bob.address);
    await expectRevert(
      f.vault.getFunction("pause").staticCall(),
      "Ownable: caller is not the owner",
    );
    const newOwner = f.vault.connect(f.bob);
    await f.expectVaultEvent(
      await newOwner.getFunction("pause").send(),
      "Paused",
      [f.bob.address],
    );
    await f.expectVaultEvent(
      await newOwner.getFunction("setWithdrawalLimit").send(100n),
      "WithdrawalLimitUpdated",
      [defaultWithdrawalLimit, 100n],
    );
    await f.expectVaultEvent(
      await newOwner.getFunction("unpause").send(),
      "Unpaused",
      [f.bob.address],
    );
    assert.equal(
      await f.vault.getFunction("owner").staticCall(),
      f.bob.address,
    );
    return {
      observedBehavior:
        "Ownership transfer emitted the old/new addresses; old-owner pause reverted and new-owner controls succeeded.",
      evidence: {
        owner: String(await f.vault.getFunction("owner").staticCall()),
        withdrawalLimitWei: String(
          await f.vault.getFunction("withdrawalLimit").staticCall(),
        ),
      },
    };
  });

  securityTest("AC-CREDIT", async () => {
    const f = await vaultFixture("SecureVault");
    await confirmed(await f.vaultFor(f.alice).deposit.send({ value: 100n }));
    await expectRevert(
      f.account.withdraw.staticCall(1n),
      "Insufficient balance",
    );
    await expectMinedRevert(f.account.withdraw.send(1n, { gasLimit: 300_000 }));
    assert.equal(await f.account.balanceOf(f.owner.address), 0n);
    const backing = await assertBacking(f, [f.alice.address]);
    return {
      observedBehavior: `Owner withdrawal reverted despite ${backing} wei held for the user.`,
      evidence: {
        userCreditWei: String(await f.account.balanceOf(f.alice.address)),
        ownerCreditWei: String(await f.account.balanceOf(f.owner.address)),
      },
    };
  });

  securityTest("AC-RENOUNCE", async () => {
    const f = await vaultFixture("SecureVault");
    await confirmed(await f.vaultFor(f.alice).deposit.send({ value: 100n }));
    await confirmed(await f.vault.getFunction("pause").send());
    await confirmed(await f.vault.getFunction("renounceOwnership").send());
    assert.equal(
      await f.vault.getFunction("owner").staticCall(),
      ethers.ZeroAddress,
    );
    for (const signer of [f.owner, f.alice])
      await expectRevert(
        f.vault.connect(signer).getFunction("unpause").staticCall(),
        "Ownable: caller is not the owner",
      );
    await expectRevert(
      f.vaultFor(f.alice).withdraw.staticCall(100n),
      "Pausable: paused",
    );
    return {
      observedBehavior:
        "Renouncing while paused left owner zero and unpause unavailable to former owner/user; 100 wei credit remained locked.",
      evidence: {
        owner: String(await f.vault.getFunction("owner").staticCall()),
        paused: String(await f.vault.getFunction("paused").staticCall()),
        userCreditWei: String(await f.account.balanceOf(f.alice.address)),
      },
    };
  });
});
