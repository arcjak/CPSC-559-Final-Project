const assert = require('node:assert/strict');
const eth = value => web3.utils.toWei(String(value), 'ether');
const balance = address => web3.eth.getBalance(address);
async function expectRevert(action, reason) {
  try { await action; } catch (error) {
    assert.match(error.message, /revert/i);
    if (reason) assert.ok(error.message.includes(reason), error.message);
    return;
  }
  assert.fail('Expected transaction to revert');
}
module.exports = { assert, eth, balance, expectRevert };
