import assert from "node:assert/strict";
import { ethers } from "hardhat";
import {
  callbackFixture,
  securityTest,
  assertBacking,
} from "../fixtures/securityFixture";
import {
  confirmed,
  expectMinedRevert,
  expectRevert,
} from "../fixtures/vaultFixture";

describe("Callback execution and accounting", () => {
  securityTest("RE-BASE", async () => {
    const f = await callbackFixture("BaselineVault");
    await confirmed(
      await f.probe
        .getFunction("run")
        .send({ value: ethers.parseEther("1"), gasLimit: 2_000_000 }),
    );
    const callbacks: bigint = await f.probe
      .getFunction("callbacks")
      .staticCall();
    const credit: bigint = await f.probe
      .getFunction("creditDuringCallback")
      .staticCall();
    const funds: bigint = await f.probe
      .getFunction("fundsDuringCallback")
      .staticCall();
    const receipts = await ethers.provider.getBalance(f.probeAddress);
    assert.equal(callbacks, 6n);
    assert.equal(credit, ethers.parseEther("1"));
    assert.equal(funds, ethers.parseEther("5")); // 6 ETH credit exceeds 5 ETH backing at callback.
    assert.equal(receipts, ethers.parseEther("6"));
    assert.equal(await f.account.totalBalance(), 0n);
    assert.equal(
      await f.account.balanceOf(f.alice.address),
      ethers.parseEther("5"),
    );
    assert.equal(await f.account.balanceOf(f.probeAddress), 0n);
    await expectRevert(
      f.vaultFor(f.alice).withdraw.staticCall(ethers.parseEther("5")),
      "Transfer failed",
    );
    await expectMinedRevert(
      f
        .vaultFor(f.alice)
        .withdraw.send(ethers.parseEther("5"), { gasLimit: 300_000 }),
    );
    return {
      observedBehavior: `Baseline reproduced ${callbacks} callbacks; probe received ${receipts} wei and victim recovery reverted.`,
      evidence: {
        callbacks: String(callbacks),
        callbackCreditWei: String(credit),
        callbackBackingWei: String(funds),
        probeReceiptsWei: String(receipts),
        victimCreditWei: String(await f.account.balanceOf(f.alice.address)),
        vaultWei: String(await f.account.totalBalance()),
      },
    };
  });

  securityTest("RE-SECURE", async () => {
    const f = await callbackFixture("SecureVault");
    await confirmed(
      await f.probe
        .getFunction("run")
        .send({ value: ethers.parseEther("1"), gasLimit: 2_000_000 }),
    );
    const callbacks: bigint = await f.probe
      .getFunction("callbacks")
      .staticCall();
    const blocked: bigint = await f.probe.getFunction("blocked").staticCall();
    const credit: bigint = await f.probe
      .getFunction("creditDuringCallback")
      .staticCall();
    const funds: bigint = await f.probe
      .getFunction("fundsDuringCallback")
      .staticCall();
    assert.equal(callbacks, 1n);
    assert.equal(blocked, 1n);
    assert.equal(credit, 0n);
    assert.equal(funds, ethers.parseEther("5"));
    assert.equal(
      await ethers.provider.getBalance(f.probeAddress),
      ethers.parseEther("1"),
    );
    await assertBacking(f, [f.alice.address, f.probeAddress]);
    await confirmed(
      await f.vaultFor(f.alice).withdraw.send(ethers.parseEther("5")),
    );
    assert.equal(await assertBacking(f, [f.alice.address, f.probeAddress]), 0n);
    return {
      observedBehavior: `Secure callback saw ${credit} wei credit; ${blocked} nested call was blocked and victim recovered 5 ETH.`,
      evidence: {
        callbacks: String(callbacks),
        blocked: String(blocked),
        callbackCreditWei: String(credit),
        callbackBackingWei: String(funds),
        finalVaultWei: String(await f.account.totalBalance()),
      },
    };
  });

  securityTest("RE-DEPOSIT", async () => {
    const f = await callbackFixture("SecureVault", true);
    await confirmed(
      await f.probe
        .getFunction("run")
        .send({ value: ethers.parseEther("1"), gasLimit: 2_000_000 }),
    );
    const blocked: bigint = await f.probe.getFunction("blocked").staticCall();
    assert.equal(blocked, 1n);
    assert.equal(await f.account.balanceOf(f.probeAddress), 0n);
    assert.equal(
      await ethers.provider.getBalance(f.probeAddress),
      ethers.parseEther("1"),
    );
    const backing = await assertBacking(f, [f.alice.address, f.probeAddress]);
    return {
      observedBehavior: `Nested one-wei deposit was blocked ${blocked} time; remaining user credit reconciled to ${backing} wei.`,
      evidence: {
        blocked: String(blocked),
        backingWei: String(backing),
        probeCreditWei: String(await f.account.balanceOf(f.probeAddress)),
      },
    };
  });

  it("keeps the fixture restricted to lab bytecode, a fixed amount, its operator, and one execution", async () => {
    const f = await callbackFixture("SecureVault");
    const factory = await ethers.getContractFactory("LocalCallbackProbe");
    const invalid = await factory.getDeployTransaction(f.bob.address, false);
    await expectRevert(
      ethers.provider.call({ ...invalid, from: f.owner.address }),
      "Exact lab vault only",
    );
    await expectRevert(
      f.probe
        .connect(f.bob)
        .getFunction("run")
        .staticCall({ value: ethers.parseEther("1") }),
      "One operator run only",
    );
    await expectRevert(
      f.probe.getFunction("run").staticCall({ value: 1n }),
      "Use 1 simulated ETH",
    );
    await confirmed(
      await f.probe
        .getFunction("run")
        .send({ value: ethers.parseEther("1"), gasLimit: 2_000_000 }),
    );
    await expectRevert(
      f.probe.getFunction("run").staticCall({ value: ethers.parseEther("1") }),
      "One operator run only",
    );
  });
});
