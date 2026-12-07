const ganache = require('ganache');
let testProvider;
module.exports = {
  networks: {
    development: { host: '127.0.0.1', port: Number(process.env.GANACHE_PORT || 7545), network_id: 5777 },
    test: {
      provider: () => testProvider ||= ganache.provider({
        chain: { chainId: 1337, networkId: 5777, hardfork: 'shanghai' },
        wallet: { deterministic: true, totalAccounts: 10, defaultBalance: 1000 },
        logging: { quiet: true }
      }),
      network_id: 5777
    }
  },
  compilers: { solc: { version: require.resolve('solc/soljson.js'), settings: {
    optimizer: { enabled: true, runs: 200 }, evmVersion: 'shanghai'
  } } },
  mocha: { timeout: 30000 }
};
