const { assert, eth, balance, expectRevert } = require('./helpers/assertions');
const RejectingReceiver = artifacts.require('RejectingReceiver');

for (const name of ['VulnerableVault', 'SecureVault']) {
  const Vault = artifacts.require(name);
  contract(`${name}: ordinary vault behavior`, ([owner, alice, bob]) => {
    let vault;
    beforeEach(async () => { vault = await Vault.new({ from: owner }); });

    it('tracks repeated deposits separately for each depositor and emits events', async () => {
      const receipt = await vault.deposit({ from: alice, value: eth(2) });
      assert.equal(receipt.logs[0].event, 'Deposited');
      await vault.deposit({ from: alice, value: eth(1) });
      await vault.deposit({ from: bob, value: eth(4) });
      assert.equal((await vault.balances(alice)).toString(), eth(3));
      assert.equal((await vault.balances(bob)).toString(), eth(4));
      assert.equal(await balance(vault.address), eth(7));
    });

    it('withdraws only the caller credit and prevents a second withdrawal', async () => {
      await vault.deposit({ from: alice, value: eth(2) });
      await vault.deposit({ from: bob, value: eth(3) });
      const receipt = await vault.withdraw({ from: alice });
      assert.equal(receipt.logs[0].event, 'Withdrawn');
      assert.equal((await vault.balances(alice)).toString(), '0');
      assert.equal((await vault.balances(bob)).toString(), eth(3));
      assert.equal(await balance(vault.address), eth(3));
      await expectRevert(vault.withdraw({ from: alice }), 'No balance');
      await vault.withdraw({ from: bob });
      assert.equal(await balance(vault.address), '0');
    });

    it('rejects zero deposits and withdrawals without credit', async () => {
      await expectRevert(vault.deposit({ from: alice, value: 0 }), 'Zero deposit');
      await expectRevert(vault.withdraw({ from: alice }), 'No balance');
    });

    it('restores credit when a recipient rejects ETH', async () => {
      const receiver = await RejectingReceiver.new();
      await receiver.depositInto(vault.address, { value: eth(1) });
      await expectRevert(receiver.withdrawFrom(vault.address), 'Transfer failed');
      assert.equal((await vault.balances(receiver.address)).toString(), eth(1));
      assert.equal(await balance(vault.address), eth(1));
    });

    it('blocks deposits and withdrawals during an owner pause, then resumes', async () => {
      await vault.deposit({ from: alice, value: eth(1) });
      await vault.setPaused(true, { from: owner });
      await expectRevert(vault.deposit({ from: alice, value: eth(1) }));
      await expectRevert(vault.withdraw({ from: alice }));
      await vault.setPaused(false, { from: owner });
      await vault.withdraw({ from: alice });
      assert.equal(await balance(vault.address), '0');
    });
  });
}
