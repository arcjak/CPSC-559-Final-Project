const { assert, eth, expectRevert } = require('./helpers/assertions');
const Vulnerable = artifacts.require('VulnerableVault');
const Secure = artifacts.require('SecureVault');

contract('Pause authorization comparison', ([owner, victim, outsider]) => {
  it('baseline allows an outsider to freeze victim withdrawals', async () => {
    const vault = await Vulnerable.new({ from: owner });
    await vault.deposit({ from: victim, value: eth(5) });
    await vault.setPaused(true, { from: outsider });
    assert.equal(await vault.paused(), true);
    await expectRevert(vault.withdraw({ from: victim }), 'Paused');
  });

  it('patch rejects outsider pause and unpause, preserving victim access', async () => {
    const vault = await Secure.new({ from: owner });
    await vault.deposit({ from: victim, value: eth(5) });
    await expectRevert(vault.setPaused(true, { from: outsider }), 'Ownable: caller is not the owner');
    assert.equal(await vault.paused(), false);
    await vault.setPaused(true, { from: owner });
    await expectRevert(vault.setPaused(false, { from: outsider }), 'Ownable: caller is not the owner');
    assert.equal(await vault.paused(), true);
    await vault.setPaused(false, { from: owner });
    await vault.withdraw({ from: victim });
    assert.equal((await vault.balances(victim)).toString(), '0');
  });
});
