import fs from 'node:fs';
import { localProvider } from '../shared/local-chain.mjs';
import { runReentrancy } from '../shared/scenarios/reentrancy.mjs';
import { runPauseAuthorization } from '../shared/scenarios/pause-authorization.mjs';

const artifacts = Object.fromEntries(['VulnerableVault', 'SecureVault', 'ReentrancyFixture'].map(name =>
  [name, JSON.parse(fs.readFileSync(new URL(`../build/contracts/${name}.json`, import.meta.url)))]));
const provider = localProvider();
try {
  console.log('LOCAL EDUCATIONAL LAB — simulated ETH only');
  const reentrancy = await runReentrancy(provider, artifacts, console.log);
  const authorization = await runPauseAuthorization(provider, artifacts, console.log);
  console.table(reentrancy);
  console.table(authorization);
  fs.mkdirSync(new URL('../reports/', import.meta.url), { recursive: true });
  fs.writeFileSync(new URL('../reports/latest-demo.json', import.meta.url), JSON.stringify({
    generatedAt: new Date().toISOString(), chainId: 1337, reentrancy, authorization
  }, null, 2) + '\n');
  console.log('All scenario assertions passed. Evidence: reports/latest-demo.json');
} catch (error) {
  console.error(error.shortMessage || error.message);
  process.exitCode = 1;
} finally { provider.destroy(); }
