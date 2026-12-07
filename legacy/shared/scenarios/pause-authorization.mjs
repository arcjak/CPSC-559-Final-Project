import { parseEther } from 'ethers';
import { assertLocalChain, deploy, confirm, check, requireRevert } from '../local-chain.mjs';

export async function runPauseAuthorization(provider, artifacts, log = () => {}) {
  await assertLocalChain(provider);
  const owner = await provider.getSigner(0);
  const victim = await provider.getSigner(1);
  const outsider = await provider.getSigner(3);
  const results = [];
  for (const name of ['VulnerableVault', 'SecureVault']) {
    const secure = name === 'SecureVault';
    log(`Deploying fresh ${name} for pause authorization…`);
    const vault = await deploy(artifacts[name], owner);
    await confirm(vault.connect(victim).deposit({ value: parseEther('5') }), log, 'Victim deposited 5 ETH');
    const pauseAttempt = vault.connect(outsider).setPaused(true, { gasLimit: 200000 });
    if (secure) await requireRevert(pauseAttempt, log, 'Outsider pause');
    else await confirm(pauseAttempt, log, 'Outsider froze the baseline');
    const paused = await vault.paused();
    check(paused === !secure, 'unexpected pause state');
    if (secure) await confirm(vault.connect(victim).withdraw(), log, 'Victim recovered all 5 ETH');
    else await requireRevert(vault.connect(victim).withdraw({ gasLimit: 200000 }), log, 'Victim recovery');
    results.push({ contract: name, vault: await vault.getAddress(), paused,
      victimRecovered: secure, outcome: secure ? 'Blocked — withdrawal available' : 'Reproduced — withdrawals frozen' });
  }
  return results;
}
