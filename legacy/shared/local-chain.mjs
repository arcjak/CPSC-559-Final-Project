import { ContractFactory, JsonRpcProvider } from 'ethers';

export function localProvider(url = 'http://127.0.0.1:7545') {
  const parsed = new URL(url);
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname)) {
    throw new Error('Only loopback RPC connections are allowed.');
  }
  const provider = new JsonRpcProvider(url, undefined, { cacheTimeout: -1 });
  provider.pollingInterval = 100;
  return provider;
}

export async function assertLocalChain(provider) {
  const chainId = await provider.send('eth_chainId', []);
  const client = await provider.send('web3_clientVersion', []);
  if (BigInt(chainId) !== 1337n || !client.toLowerCase().includes('ganache')) {
    throw new Error('Start this lab’s Ganache chain (chain ID 1337).');
  }
  if ((await provider.listAccounts()).length < 4) throw new Error('Four local test accounts are required.');
}

export async function deploy(artifact, signer, args = []) {
  const contract = await new ContractFactory(artifact.abi, artifact.bytecode, signer).deploy(...args);
  await contract.waitForDeployment();
  return contract;
}

export async function confirm(transaction, log = () => {}, label = 'Transaction confirmed') {
  const receipt = await (await transaction).wait();
  log(`${label} · ${receipt.hash}`);
  return receipt;
}

export function check(condition, message) {
  if (!condition) throw new Error(`Scenario assertion failed: ${message}`);
}

// Require a mined EVM revert: a connection failure must never count as a defense.
export async function requireRevert(transaction, log, label) {
  try {
    await confirm(transaction, log, label);
  } catch (error) {
    if (error.code === 'CALL_EXCEPTION' && error.receipt?.status === 0) {
      log(`${label}: reverted as expected · ${error.receipt.hash}`);
      return;
    }
    throw error;
  }
  throw new Error(`${label}: expected a revert, but transaction succeeded`);
}
