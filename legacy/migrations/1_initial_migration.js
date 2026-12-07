const VulnerableVault = artifacts.require('VulnerableVault');
const SecureVault = artifacts.require('SecureVault');
module.exports = async function (deployer, network) {
  if (!['development', 'test'].includes(network)) throw new Error('Local development or test network required');
  if (Number(await web3.eth.getChainId()) !== 1337) throw new Error('Local lab chain 1337 required');
  if (Number(await web3.eth.net.getId()) !== 5777) throw new Error('Local network ID 5777 required');
  if (!(await web3.eth.getNodeInfo()).toLowerCase().includes('ganache')) throw new Error('Local Ganache required');
  await deployer.deploy(VulnerableVault);
  await deployer.deploy(SecureVault);
};
