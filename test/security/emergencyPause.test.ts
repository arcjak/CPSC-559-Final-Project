import assert from "node:assert/strict";
import { securityTest, assertBacking } from "../fixtures/securityFixture";
import {
  confirmed,
  expectMinedRevert,
  expectRevert,
  vaultFixture,
} from "../fixtures/vaultFixture";

describe("Emergency pause lifecycle", () => {
  securityTest("PA-ENFORCE", async () => {
    const f = await vaultFixture("SecureVault");
    const user = f.vaultFor(f.alice);
    await confirmed(await user.deposit.send({ value: 100n }));
    await f.expectVaultEvent(
      await f.vault.getFunction("pause").send(),
      "Paused",
      [f.owner.address],
    );
    await expectRevert(
      user.deposit.staticCall({ value: 1n }),
      "Pausable: paused",
    );
    await expectMinedRevert(
      user.deposit.send({ value: 1n, gasLimit: 300_000 }),
    );
    await expectRevert(user.withdraw.staticCall(100n), "Pausable: paused");
    await expectMinedRevert(user.withdraw.send(100n, { gasLimit: 300_000 }));
    const backing = await assertBacking(f, [f.alice.address]);
    assert.equal(backing, 100n);
    return {
      observedBehavior:
        "Both paused money-changing transactions reverted; read access and 100 wei backing remained available.",
      evidence: {
        paused: String(await f.vault.getFunction("paused").staticCall()),
        backingWei: String(backing),
      },
    };
  });
  securityTest("PA-RESUME", async () => {
    const f = await vaultFixture("SecureVault");
    await confirmed(await f.vaultFor(f.alice).deposit.send({ value: 100n }));
    await confirmed(await f.vault.getFunction("pause").send());
    await f.expectVaultEvent(
      await f.vault.getFunction("unpause").send(),
      "Unpaused",
      [f.owner.address],
    );
    await f.expectVaultEvent(
      await f.vaultFor(f.alice).deposit.send({ value: 50n }),
      "Deposited",
      [f.alice.address, 50n],
    );
    await f.expectVaultEvent(
      await f.vaultFor(f.alice).withdraw.send(150n),
      "Withdrawn",
      [f.alice.address, 150n],
    );
    const backing = await assertBacking(f, [f.alice.address]);
    assert.equal(backing, 0n);
    return {
      observedBehavior:
        "After unpause, a 50 wei deposit and full 150 wei withdrawal succeeded with matching events and zero final credit.",
      evidence: {
        paused: String(await f.vault.getFunction("paused").staticCall()),
        finalBackingWei: String(backing),
      },
    };
  });
  securityTest("PA-STATE", async () => {
    const f = await vaultFixture("SecureVault");
    await expectRevert(
      f.vault.getFunction("unpause").staticCall(),
      "Pausable: not paused",
    );
    await confirmed(await f.vault.getFunction("pause").send());
    await expectRevert(
      f.vault.getFunction("pause").staticCall(),
      "Pausable: paused",
    );
    assert.equal(await f.vault.getFunction("paused").staticCall(), true);
    await confirmed(await f.vault.getFunction("unpause").send());
    assert.equal(await f.vault.getFunction("paused").staticCall(), false);
    return {
      observedBehavior:
        "Invalid repeated transitions reverted; authorized pause/unpause returned the vault to active state.",
      evidence: {
        finalPaused: String(await f.vault.getFunction("paused").staticCall()),
      },
    };
  });
});
