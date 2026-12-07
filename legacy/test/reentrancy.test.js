const { assert, eth, balance, expectRevert } = require('./helpers/assertions');
const Fixture = artifacts.require('ReentrancyFixture');

for (const name of ['VulnerableVault', 'SecureVault']) {
  const Vault = artifacts.require(name);
  contract(`${name}: identical bounded reentrancy scenario`, ([owner, victim, operator, outsider]) => {
    let vault, fixture;
    beforeEach(async () => {
      vault = await Vault.new({ from: owner });
      fixture = await Fixture.new(vault.address, { from: operator });
      await vault.deposit({ from: victim, value: eth(5) });
    });

    it('measures vault funds, fixture receipts, callback count, and victim recovery', async () => {
      await fixture.run({ from: operator, value: eth(1), gas: 2000000 });
      const secure = name === 'SecureVault';
      assert.equal(await balance(vault.address), eth(secure ? 5 : 0));
      assert.equal(await balance(fixture.address), eth(secure ? 1 : 6));
      assert.equal((await vault.balances(victim)).toString(), eth(5));
      assert.equal((await vault.balances(fixture.address)).toString(), '0');
      assert.equal((await fixture.callbacks()).toString(), secure ? '1' : '6');
      assert.equal((await fixture.blocked()).toString(), secure ? '1' : '0');
      if (secure) {
        await vault.withdraw({ from: victim });
        assert.equal(await balance(vault.address), '0');
        assert.equal((await vault.balances(victim)).toString(), '0');
      } else {
        await expectRevert(vault.withdraw({ from: victim }), 'Transfer failed');
        assert.equal((await vault.balances(victim)).toString(), eth(5));
      }
    });

    it('restricts the fixture to its operator, fixed deposit and one run', async () => {
      await expectRevert(fixture.run({ from: outsider, value: eth(1) }), 'One fixture run');
      await expectRevert(fixture.run({ from: operator, value: eth(2) }), 'Use 1 simulated ETH');
      await fixture.run({ from: operator, value: eth(1) });
      await expectRevert(fixture.run({ from: operator, value: eth(1) }), 'One fixture run');
    });

    it('rejects non-lab targets', async () => {
      await expectRevert(Fixture.new(outsider), 'Lab vault only');
    });
  });
}
