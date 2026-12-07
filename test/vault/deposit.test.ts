import { expect } from "chai";
import { ethers } from "hardhat";
import {
  confirmed,
  expectRevert,
  vaultFixture,
  vaultNames,
} from "../fixtures/vaultFixture";

for (const name of vaultNames) {
  describe(`${name}: deposits`, () => {
    let fixture: Awaited<ReturnType<typeof vaultFixture>>;
    beforeEach(async () => {
      fixture = await vaultFixture(name);
    });

    it("credits a valid deposit and emits the account and exact wei amount", async () => {
      const { alice, vaultFor, account, expectVaultEvent } = fixture;
      const amount = ethers.parseEther("1.25");
      await expectVaultEvent(
        await vaultFor(alice).deposit.send({ value: amount }),
        "Deposited",
        [alice.address, amount],
      );
      expect(await account.balanceOf(alice.address)).to.equal(amount);
      expect(await account.totalBalance()).to.equal(amount);
    });

    it("accumulates repeated deposits without rounding small amounts", async () => {
      const { alice, vaultFor, account } = fixture;
      await confirmed(await vaultFor(alice).deposit.send({ value: 1n }));
      await confirmed(await vaultFor(alice).deposit.send({ value: 2n }));
      expect(await account.balanceOf(alice.address)).to.equal(3n);
      expect(await account.totalBalance()).to.equal(3n);
    });

    it("keeps multiple users' deposits separate", async () => {
      const { alice, bob, vaultFor, account } = fixture;
      await confirmed(
        await vaultFor(alice).deposit.send({ value: ethers.parseEther("2") }),
      );
      await confirmed(
        await vaultFor(bob).deposit.send({ value: ethers.parseEther("3") }),
      );
      expect(await account.balanceOf(alice.address)).to.equal(
        ethers.parseEther("2"),
      );
      expect(await account.balanceOf(bob.address)).to.equal(
        ethers.parseEther("3"),
      );
      expect(await account.totalBalance()).to.equal(ethers.parseEther("5"));
    });

    it("rejects a zero deposit without changing balances", async () => {
      const { alice, vaultFor, account } = fixture;
      await expectRevert(
        vaultFor(alice).deposit.staticCall({ value: 0n }),
        "Zero deposit",
      );
      expect(await account.balanceOf(alice.address)).to.equal(0n);
      expect(await account.totalBalance()).to.equal(0n);
    });
  });
}
