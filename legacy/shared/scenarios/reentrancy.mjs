import { parseEther, formatEther } from 'ethers';
import { assertLocalChain, deploy, confirm, check, requireRevert } from '../local-chain.mjs';

/** Fresh contracts on each run make this scenario repeatable without resetting Ganache. */
export async function runReentrancy(provider, artifacts, log = () => {}) {
  await assertLocalChain(provider);
  const owner = await provider.getSigner(0);
  const victim = await provider.getSigner(1);
  const operator = await provider.getSigner(2);
  const results = [];
  for (const name of ['VulnerableVault', 'SecureVault']) {
    const secure = name === 'SecureVault';
    log(`Deploying fresh ${name} and bounded callback fixture…`);
    const vault = await deploy(artifacts[name], owner);
    const fixture = await deploy(artifacts.ReentrancyFixture, operator, [await vault.getAddress()]);
    await confirm(vault.connect(victim).deposit({ value: parseEther('5') }), log, 'Victim deposited 5 ETH');
    await confirm(fixture.run({ value: parseEther('1'), gasLimit: 2000000 }), log, 'Fixture deposited 1 ETH and withdrew');
    const vaultBalance = await provider.getBalance(await vault.getAddress());
    const received = await provider.getBalance(await fixture.getAddress());
    const credit = await vault.balances(await victim.getAddress());
    check(vaultBalance === parseEther(secure ? '5' : '0'), 'unexpected vault balance');
    check(received === parseEther(secure ? '1' : '6'), 'unexpected fixture receipts');
    check(credit === parseEther('5'), 'victim ledger credit changed');
    check(await fixture.callbacks() === (secure ? 1n : 6n), 'unexpected callback count');
    check(await fixture.blocked() === (secure ? 1n : 0n), 'unexpected rejected callback count');
    if (secure) {
      await confirm(vault.connect(victim).withdraw(), log, 'Victim recovered all 5 ETH');
      check(await vault.balances(await victim.getAddress()) === 0n, 'victim credit not cleared');
    } else {
      await requireRevert(vault.connect(victim).withdraw({ gasLimit: 200000 }), log, 'Victim recovery');
    }
    results.push({
      contract: name, vault: await vault.getAddress(),
      vaultAfterAttempt: formatEther(vaultBalance), fixtureReceived: formatEther(received),
      victimCreditAfterAttempt: formatEther(credit), callbacks: Number(await fixture.callbacks()),
      blockedCallbacks: Number(await fixture.blocked()), victimRecovered: secure,
      outcome: secure ? 'Blocked — victim recovered 5 ETH' : 'Reproduced — 5 ETH shortfall'
    });
  }
  return results;
}
