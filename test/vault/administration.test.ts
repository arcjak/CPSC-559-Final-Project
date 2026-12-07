import { expect } from "chai";
import { ethers } from "hardhat";
import {
  confirmed,
  defaultWithdrawalLimit,
  expectRevert,
  vaultFixture,
} from "../fixtures/vaultFixture";

describe("SecureVault: explicit administration", () => {
  let fixture: Awaited<ReturnType<typeof vaultFixture>>;
  beforeEach(async () => {
    fixture = await vaultFixture("SecureVault");
  });

  it("initializes the deployer as owner, unpaused, with the specified limit", async () => {
    expect(await fixture.vault.getFunction("owner").staticCall()).to.equal(
      fixture.owner.address,
    );
    expect(await fixture.vault.getFunction("paused").staticCall()).to.equal(
      false,
    );
    expect(
      await fixture.vault.getFunction("withdrawalLimit").staticCall(),
    ).to.equal(defaultWithdrawalLimit);
  });

  it("restricts pause, unpause, and limit configuration to the owner", async () => {
    const outsider = fixture.vault.connect(fixture.bob);
    for (const method of ["pause", "unpause"]) {
      await expectRevert(
        outsider.getFunction(method).staticCall(),
        "Ownable: caller is not the owner",
      );
    }
    await expectRevert(
      outsider.getFunction("setWithdrawalLimit").staticCall(1n),
      "Ownable: caller is not the owner",
    );
  });

  it("pauses both operations without changing credit, and resumes withdrawals", async () => {
    const { vault, alice, owner, vaultFor, account, expectVaultEvent } =
      fixture;
    const userVault = vaultFor(alice);
    await confirmed(await userVault.deposit.send({ value: 100n }));
    await expectVaultEvent(await vault.getFunction("pause").send(), "Paused", [
      owner.address,
    ]);
    await expectRevert(
      userVault.deposit.staticCall({ value: 1n }),
      "Pausable: paused",
    );
    await expectRevert(userVault.withdraw.staticCall(100n), "Pausable: paused");
    expect(await account.balanceOf(alice.address)).to.equal(100n);
    expect(await account.totalBalance()).to.equal(100n);
    await expectVaultEvent(
      await vault.getFunction("unpause").send(),
      "Unpaused",
      [owner.address],
    );
    await confirmed(await userVault.withdraw.send(100n));
    expect(await account.totalBalance()).to.equal(0n);
  });

  it("changes the cap explicitly, rejects above it, and allows repeated capped withdrawals", async () => {
    const { vault, alice, vaultFor, account, expectVaultEvent } = fixture;
    const userVault = vaultFor(alice);
    await confirmed(await userVault.deposit.send({ value: 200n }));
    await expectVaultEvent(
      await vault.getFunction("setWithdrawalLimit").send(100n),
      "WithdrawalLimitUpdated",
      [defaultWithdrawalLimit, 100n],
    );
    await expectRevert(
      userVault.withdraw.staticCall(101n),
      "Withdrawal limit exceeded",
    );
    await confirmed(await userVault.withdraw.send(100n));
    await confirmed(await userVault.withdraw.send(100n));
    expect(await account.balanceOf(alice.address)).to.equal(0n);
  });

  it("rejects zero configuration and can update the limit during a pause", async () => {
    const { vault } = fixture;
    await expectRevert(
      vault.getFunction("setWithdrawalLimit").staticCall(0n),
      "Zero withdrawal limit",
    );
    expect(await vault.getFunction("withdrawalLimit").staticCall()).to.equal(
      defaultWithdrawalLimit,
    );
    await confirmed(await vault.getFunction("pause").send());
    await confirmed(await vault.getFunction("setWithdrawalLimit").send(1n));
    expect(await vault.getFunction("withdrawalLimit").staticCall()).to.equal(
      1n,
    );
  });

  it("rejects a zero initial withdrawal limit", async () => {
    const factory = await ethers.getContractFactory("SecureVault");
    const deployment = await factory.getDeployTransaction(0n);
    await expectRevert(
      ethers.provider.call({ ...deployment, from: fixture.owner.address }),
      "Zero withdrawal limit",
    );
  });
});
