import { expect } from "chai";
import { ethers } from "hardhat";
import { confirmed, vaultFixture, vaultNames } from "../fixtures/vaultFixture";

for (const name of vaultNames) {
  describe(`${name}: accounting`, () => {
    let fixture: Awaited<ReturnType<typeof vaultFixture>>;
    beforeEach(async () => {
      fixture = await vaultFixture(name);
    });

    it("starts with no account credit or contract ETH", async () => {
      const { alice, bob, account } = fixture;
      expect(await account.balanceOf(alice.address)).to.equal(0n);
      expect(await account.balanceOf(bob.address)).to.equal(0n);
      expect(await account.totalBalance()).to.equal(0n);
    });

    it("reconciles account liabilities and RPC balance after interleaved operations", async () => {
      const { alice, bob, vaultFor, account, address } = fixture;
      const expected = new Map([
        [alice.address, 0n],
        [bob.address, 0n],
      ]);
      const operations = [
        { user: alice, deposit: true, amount: 700n },
        { user: bob, deposit: true, amount: 500n },
        { user: alice, deposit: false, amount: 200n },
        { user: bob, deposit: false, amount: 500n },
        { user: alice, deposit: true, amount: 100n },
        { user: alice, deposit: false, amount: 600n },
      ];
      for (const operation of operations) {
        const userVault = vaultFor(operation.user);
        await confirmed(
          operation.deposit
            ? await userVault.deposit.send({ value: operation.amount })
            : await userVault.withdraw.send(operation.amount),
        );
        const prior = expected.get(operation.user.address)!;
        expected.set(
          operation.user.address,
          prior + (operation.deposit ? operation.amount : -operation.amount),
        );
        for (const [address, credit] of expected) {
          expect(await account.balanceOf(address)).to.equal(credit);
        }
        const total = [...expected.values()].reduce(
          (sum, credit) => sum + credit,
          0n,
        );
        expect(await account.totalBalance()).to.equal(total);
        expect(await ethers.provider.getBalance(address)).to.equal(total);
      }
    });
  });
}
