const { spawn } = require('node:child_process');
const ganache = require('ganache');
const path = require('node:path');

process.chdir(path.resolve(__dirname, '..'));

function truffle(port, ...args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [require.resolve('truffle/build/cli.bundled.js'), ...args], {
      stdio: 'inherit', env: { ...process.env, GANACHE_PORT: String(port), TRUFFLE_DISABLE_ANALYTICS: 'true' }
    });
    child.once('error', reject);
    child.once('exit', (code, signal) => code === 0 ? resolve() :
      reject(new Error(`truffle ${args.join(' ')} failed (${signal || code})`)));
  });
}

async function main() {
  // Own the RPC server so a successful run proves deployment to this local chain.
  const server = ganache.server({
    chain: { chainId: 1337, networkId: 5777, hardfork: 'shanghai' },
    wallet: { deterministic: true, totalAccounts: 10, defaultBalance: 1000 },
    logging: { quiet: true }
  });
  await server.listen(0, '127.0.0.1');
  const port = server.address().port;
  try {
    await truffle(port, 'compile', '--all');
    await truffle(port, 'test', '--network', 'test', '--compile-none');
    await truffle(port, 'migrate', '--reset', '--network', 'development', '--compile-none');
    const { default: assert } = await import('node:assert/strict');
    const { localProvider, assertLocalChain } = await import('../shared/local-chain.mjs');
    const provider = localProvider(`http://127.0.0.1:${port}`);
    try {
      await assertLocalChain(provider);
      const owner = (await provider.listAccounts())[0];
      for (const name of ['VulnerableVault', 'SecureVault']) {
        const artifact = JSON.parse(require('node:fs').readFileSync(`build/contracts/${name}.json`));
        const address = artifact.networks['5777']?.address;
        assert.ok(address, `${name} deployment address is missing`);
        assert.notEqual(await provider.getCode(address), '0x', `${name} has no deployed bytecode`);
        const { Contract } = await import('ethers');
        const vault = new Contract(address, artifact.abi, owner);
        await (await vault.deposit({ value: 1n })).wait();
        assert.equal(await vault.balances(await owner.getAddress()), 1n);
        await (await vault.withdraw()).wait();
        assert.equal(await vault.balances(await owner.getAddress()), 0n);
      }
      console.log('Verified both migrations, deployed bytecode, and deposit/withdraw transactions on local Ganache.');
    } finally { provider.destroy(); }
  } finally { await server.close(); }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
