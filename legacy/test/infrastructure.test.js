const assert = require('node:assert/strict');

contract('Local infrastructure', accounts => {
  it('uses funded Ganache accounts with the expected chain and network IDs', async () => {
    assert.equal(Number(await web3.eth.getChainId()), 1337);
    assert.equal(Number(await web3.eth.net.getId()), 5777);
    assert.match(await web3.eth.getNodeInfo(), /ganache/i);
    assert.equal(accounts.length, 10);
    for (const account of accounts) assert.ok(BigInt(await web3.eth.getBalance(account)) > 0n);
  });

  it('deploys both vaults through the migrations', async () => {
    for (const name of ['VulnerableVault', 'SecureVault']) {
      const vault = await artifacts.require(name).deployed();
      assert.notEqual(await web3.eth.getCode(vault.address), '0x');
    }
  });
});
