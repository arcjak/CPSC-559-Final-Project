import assert from "node:assert/strict";
import { ethers } from "hardhat";
import { securityTest, assertBacking } from "../fixtures/securityFixture";
import {
  confirmed,
  expectMinedRevert,
  expectRevert,
  vaultFixture,
  vaultNames,
} from "../fixtures/vaultFixture";

describe("Input and transfer validation", () => {
  securityTest("VA-DEPOSIT", async () => {
    const evidence: Record<string, string> = {};
    for (const name of vaultNames) {
      const f = await vaultFixture(name);
      await expectRevert(
        f.vaultFor(f.alice).deposit.staticCall({ value: 0n }),
        "Zero deposit",
      );
      await expectMinedRevert(
        f.vaultFor(f.alice).deposit.send({ value: 0n, gasLimit: 300_000 }),
      );
      evidence[name] = String(await assertBacking(f, [f.alice.address]));
    }
    return {
      observedBehavior:
        "Both zero deposits mined with reverted status; no credit or ETH was added.",
      evidence,
    };
  });
  securityTest("VA-WITHDRAW", async () => {
    const evidence: Record<string, string> = {};
    for (const name of vaultNames) {
      const f = await vaultFixture(name);
      await confirmed(await f.vaultFor(f.alice).deposit.send({ value: 100n }));
      await expectRevert(
        f.vaultFor(f.alice).withdraw.staticCall(0n),
        "Zero withdrawal",
      );
      await expectMinedRevert(
        f.vaultFor(f.alice).withdraw.send(0n, { gasLimit: 300_000 }),
      );
      evidence[name] = String(await assertBacking(f, [f.alice.address]));
    }
    return {
      observedBehavior:
        "Both zero withdrawals reverted; each user retained 100 wei credit/backing.",
      evidence,
    };
  });
  securityTest("VA-CREDIT", async () => {
    const evidence: Record<string, string> = {};
    for (const name of vaultNames) {
      const f = await vaultFixture(name);
      await confirmed(await f.vaultFor(f.alice).deposit.send({ value: 1n }));
      await confirmed(await f.vaultFor(f.bob).deposit.send({ value: 100n }));
      await expectRevert(
        f.vaultFor(f.alice).withdraw.staticCall(2n),
        "Insufficient balance",
      );
      await expectMinedRevert(
        f.vaultFor(f.alice).withdraw.send(2n, { gasLimit: 300_000 }),
      );
      assert.equal(await f.account.balanceOf(f.alice.address), 1n);
      assert.equal(await f.account.balanceOf(f.bob.address), 100n);
      evidence[name] = String(
        await assertBacking(f, [f.alice.address, f.bob.address]),
      );
    }
    return {
      observedBehavior:
        "Both vaults rejected a 2-wei request against 1 wei credit despite holding 101 wei overall.",
      evidence,
    };
  });
  securityTest("VA-DELIVERY", async () => {
    const evidence: Record<string, string> = {};
    for (const name of vaultNames) {
      const f = await vaultFixture(name);
      const receiver = await (
        await ethers.getContractFactory("RejectingVaultReceiver")
      ).deploy();
      await receiver.waitForDeployment();
      await confirmed(
        await receiver
          .getFunction("depositInto")
          .send(f.address, { value: 100n }),
      );
      await expectRevert(
        receiver.getFunction("withdrawFrom").staticCall(f.address, 100n),
        "Transfer failed",
      );
      await expectMinedRevert(
        receiver
          .getFunction("withdrawFrom")
          .send(f.address, 100n, { gasLimit: 300_000 }),
      );
      evidence[name] = String(
        await assertBacking(f, [await receiver.getAddress()]),
      );
    }
    return {
      observedBehavior:
        "Rejected delivery reverted both transactions; each receiver retained 100 wei credit and backing.",
      evidence,
    };
  });
});
