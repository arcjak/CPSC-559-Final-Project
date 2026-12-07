import assert from "node:assert/strict";
import { ethers } from "hardhat";
import { securityTest, assertBacking } from "../fixtures/securityFixture";
import {
  confirmed,
  expectRevert,
  vaultFixture,
  vaultNames,
} from "../fixtures/vaultFixture";

describe("Controlled baseline/secured comparison", () => {
  securityTest("CO-NORMAL", async () => {
    const evidence: Record<string, string> = {};
    for (const name of vaultNames) {
      const f = await vaultFixture(name);
      for (const user of [f.alice, f.bob])
        await confirmed(
          await f
            .vaultFor(user)
            .deposit.send({ value: ethers.parseEther("2") }),
        );
      await confirmed(
        await f.vaultFor(f.alice).withdraw.send(ethers.parseEther("0.5")),
      );
      assert.equal(
        await f.account.balanceOf(f.alice.address),
        ethers.parseEther("1.5"),
      );
      assert.equal(
        await f.account.balanceOf(f.bob.address),
        ethers.parseEther("2"),
      );
      evidence[name] = String(
        await assertBacking(f, [f.alice.address, f.bob.address]),
      );
      await confirmed(
        await f.vaultFor(f.alice).withdraw.send(ethers.parseEther("1.5")),
      );
      await confirmed(
        await f.vaultFor(f.bob).withdraw.send(ethers.parseEther("2")),
      );
      assert.equal(
        await assertBacking(f, [f.alice.address, f.bob.address]),
        0n,
      );
    }
    assert.equal(evidence.BaselineVault, evidence.SecureVault);
    return {
      observedBehavior:
        "Identical flows gave 3.5 ETH backing after partial withdrawal and zero credit/backing after complete withdrawals for both vaults.",
      evidence,
    };
  });
  securityTest("CO-CONTROLS", async () => {
    const baseline = await vaultFixture("BaselineVault");
    const secure = await vaultFixture("SecureVault");
    for (const method of [
      "pause()",
      "unpause()",
      "setWithdrawalLimit(uint256)",
      "owner()",
    ])
      assert.equal(baseline.vault.interface.getFunction(method), null);
    for (const f of [baseline, secure])
      await confirmed(await f.vaultFor(f.alice).deposit.send({ value: 100n }));
    await confirmed(await secure.vault.getFunction("pause").send());
    await confirmed(
      await baseline.vaultFor(baseline.alice).withdraw.send(100n),
    );
    await expectRevert(
      secure.vaultFor(secure.alice).withdraw.staticCall(100n),
      "Pausable: paused",
    );
    assert.equal(await assertBacking(baseline, [baseline.alice.address]), 0n);
    assert.equal(await assertBacking(secure, [secure.alice.address]), 100n);
    return {
      observedBehavior:
        "Baseline ABI had no admin controls; its user withdrew 100 wei while the paused secure user's 100 wei credit stayed locked.",
      evidence: {
        baselineBackingWei: String(await baseline.account.totalBalance()),
        secureBackingWei: String(await secure.account.totalBalance()),
      },
    };
  });
});
