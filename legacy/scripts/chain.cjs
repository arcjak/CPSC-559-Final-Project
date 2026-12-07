const ganache = require('ganache');
const server = ganache.server({
  chain: { chainId: 1337, networkId: 5777, hardfork: 'shanghai' },
  wallet: { deterministic: true, totalAccounts: 10, defaultBalance: 1000 },
  logging: { quiet: true }
});
server.listen(7545, '127.0.0.1').then(() => {
  console.log('DeFi Security Lab: simulated ETH at http://127.0.0.1:7545 (chain 1337).');
  console.log('Deterministic unlocked test accounts. Do not use with real funds.');
}).catch(error => { console.error(error.message); process.exitCode = 1; });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, async () => { await server.close(); process.exit(0); });
