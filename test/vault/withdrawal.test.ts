import { expect } from "chai";
import { ethers } from "hardhat";
import {
  confirmed,
  expectMinedRevert,
  expectRevert,
  vaultFixture,
  vaultNames,
} from "../fixtures/vaultFixture";

for (const name of vaultNames) {
  describe(`${name}: withdrawals`, () => {
    let fixture: Awaited<ReturnType<typeof vaultFixture>>;
    const deposit = ethers.parseEther("3");
    beforeEach(async () => {
      fixture = await vaultFixture(name);
      await confirmed(
        await fixture.vaultFor(fixture.alice).deposit.send({ value: deposit }),
      );
    });

    it("returns the full deposit to the caller, accounting for transaction gas", async () => {
      const { alice, vaultFor, account } = fixture;
      const balanceBefore = await ethers.provider.getBalance(alice.address);
      const receipt = await confirmed(
        await vaultFor(alice).withdraw.send(deposit),
      );
      expect(await ethers.provider.getBalance(alice.address)).to.equal(
        balanceBefore + deposit - receipt.fee,
      );
      expect(await account.balanceOf(alice.address)).to.equal(0n);
      expect(await account.totalBalance()).to.equal(0n);
    });

    it("supports partial withdrawal and emits the exact amount", async () => {
      const { alice, vaultFor, account, expectVaultEvent } = fixture;
      const amount = ethers.parseEther("1");
      await expectVaultEvent(
        await vaultFor(alice).withdraw.send(amount),
        "Withdrawn",
        [alice.address, amount],
      );
      expect(await account.balanceOf(alice.address)).to.equal(deposit - amount);
      expect(await account.totalBalance()).to.equal(deposit - amount);
      await confirmed(await vaultFor(alice).withdraw.send(deposit - amount));
      expect(await account.balanceOf(alice.address)).to.equal(0n);
    });

    it("rejects insufficient credit even when the vault has other users' ETH", async () => {
      const { alice, bob, vaultFor, account } = fixture;
      await confirmed(await vaultFor(bob).deposit.send({ value: deposit }));
      await expectRevert(
        vaultFor(alice).withdraw.staticCall(deposit + 1n),
        "Insufficient balance",
      );
      await expectMinedRevert(
        vaultFor(alice).withdraw.send(deposit + 1n, { gasLimit: 300_000 }),
      );
      expect(await account.balanceOf(alice.address)).to.equal(deposit);
      expect(await account.balanceOf(bob.address)).to.equal(deposit);
      expect(await account.totalBalance()).to.equal(2n * deposit);
    });

    it("rejects withdrawals by an account with no credit", async () => {
      await expectRevert(
        fixture.vaultFor(fixture.bob).withdraw.staticCall(1n),
        "Insufficient balance",
      );
    });

    it("rejects zero withdrawals and repeated withdrawals after draining credit", async () => {
      const aliceVault = fixture.vaultFor(fixture.alice);
      await expectRevert(aliceVault.withdraw.staticCall(0n), "Zero withdrawal");
      await confirmed(await aliceVault.withdraw.send(deposit));
      await expectRevert(
        aliceVault.withdraw.staticCall(1n),
        "Insufficient balance",
      );
    });

    it("preserves credit and ETH when a recipient rejects delivery", async () => {
      const receiver = await (
        await ethers.getContractFactory("RejectingVaultReceiver")
      ).deploy();
      await receiver.waitForDeployment();
      await confirmed(
        await receiver
          .getFunction("depositInto")
          .send(fixture.address, { value: deposit }),
      );
      await expectRevert(
        receiver
          .getFunction("withdrawFrom")
          .staticCall(fixture.address, deposit),
        "Transfer failed",
      );
      await expectMinedRevert(
        receiver
          .getFunction("withdrawFrom")
          .send(fixture.address, deposit, { gasLimit: 300_000 }),
      );
      expect(
        await fixture.account.balanceOf(await receiver.getAddress()),
      ).to.equal(deposit);
      expect(await fixture.account.totalBalance()).to.equal(2n * deposit);
    });
  });
}
