import { Contract, formatEther, parseEther } from 'ethers';
import { assertLocalChain, confirm, localProvider } from '../../shared/local-chain.mjs';

export async function connectLab() {
  const provider = localProvider(new URL('/rpc', window.location.origin).href);
  try {
    await assertLocalChain(provider);
    const response = await fetch('/lab.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('Run npm run migrate to generate dashboard artifacts.');
    const artifacts = await response.json();
    const accounts = await provider.listAccounts();
    for (const name of ['VulnerableVault', 'SecureVault']) {
      const address = artifacts[name]?.address;
      if (!address || await provider.getCode(address) === '0x') {
        throw new Error('Vault deployment missing. Run npm run migrate after restarting Ganache.');
      }
    }
    return { provider, artifacts, accounts };
  } catch (error) { provider.destroy(); throw error; }
}

export async function readVaults(lab, accountIndex) {
  const account = await lab.accounts[accountIndex].getAddress();
  return Promise.all(['VulnerableVault', 'SecureVault'].map(async name => {
    const artifact = lab.artifacts[name];
    const contract = new Contract(artifact.address, artifact.abi, lab.provider);
    const [funds, credit, paused] = await Promise.all([
      lab.provider.getBalance(artifact.address), contract.balances(account), contract.paused()
    ]);
    return { name, address: artifact.address, funds: formatEther(funds), credit: formatEther(credit), paused };
  }));
}

export async function transact(lab, name, accountIndex, action, amount, log) {
  await assertLocalChain(lab.provider);
  const artifact = lab.artifacts[name];
  const vault = new Contract(artifact.address, artifact.abi, await lab.provider.getSigner(accountIndex));
  let transaction;
  if (action === 'deposit') {
    const value = parseEther(amount);
    if (value <= 0n) throw new Error('Enter a deposit greater than zero.');
    transaction = vault.deposit({ value });
  } else if (action === 'withdraw') transaction = vault.withdraw();
  else if (action === 'pause') transaction = vault.setPaused(true);
  else if (action === 'unpause') transaction = vault.setPaused(false);
  else throw new Error('Unknown vault action');
  await confirm(transaction, log, `${name}: ${action}`);
}
