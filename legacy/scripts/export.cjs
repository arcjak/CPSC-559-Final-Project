const fs = require('node:fs');
const names = ['VulnerableVault', 'SecureVault', 'ReentrancyFixture'];
const bundle = Object.fromEntries(names.map(name => {
  const artifact = JSON.parse(fs.readFileSync(`build/contracts/${name}.json`));
  return [name, { abi: artifact.abi, bytecode: artifact.bytecode, address: artifact.networks['5777']?.address }];
}));
fs.mkdirSync('public', { recursive: true });
fs.writeFileSync('public/lab.json', JSON.stringify(bundle));
console.log('Exported local vault addresses and fixture artifacts to public/lab.json');
