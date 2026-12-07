# CPSC 559 local blockchain security lab

Graduate blockchain security project, California State University, Fullerton.
Use simulated ETH on isolated Ganache only. The vulnerable vault is intentionally insecure.

The Team 3 proposal is **Smart Contract Security: Reproducing and Preventing a DeFi Exploit**,
by **Daniel Lee and Gabriel Villaruel**. It calls for a vulnerable DeFi-style contract,
a local exploit demonstration, a patched version, and the same attack rerun against
the patch. This workspace uses the existing ETH vault pair as that comparison baseline.
The current milestone covers infrastructure; final incident sourcing and the explanatory
demo remain follow-up work. See the proposal alignment table in `PROJECT_STATUS.md`.

## Setup and commands

Install Node.js and npm, then run `npm ci`. Direct dependencies and the compiler are pinned
in `package.json`; commit `package-lock.json` to preserve the dependency tree.
The initial verification environment is Node 24.16.0 with npm 11.13.0 on macOS ARM64.
Ganache may use its JavaScript fallback when a native µWS binary is unavailable.

Run `npm run verify` for compilation, isolated in-process Ganache tests, migrations to
a temporary loopback Ganache server, and deposit/withdraw checks against deployed contracts.
Verification selects a free loopback port. The server is closed afterward and its chain is discarded.
Verification does not build the frontend.

For an interactive local session:

```sh
npm run chain
```

In a second terminal:

```sh
npm run compile
npm run deploy
npm test
```

`npm run migrate` is an alias for the deployment workflow. It resets migrations on the
running local chain. Ganache stores its state in memory; restarting it resets accounts
and deployments. Each run of `npm test` uses a separate in-memory chain and needs no server.

## Configuration and scope

- Solidity / solc-js 0.8.21, optimizer 200 runs, Shanghai EVM.
- Truffle 5.11.5, Ganache 7.9.2, OpenZeppelin Contracts 4.9.6.
- Development RPC: `http://127.0.0.1:7545`, chain ID 1337, network ID 5777.
- Ten deterministic, unlocked accounts, initially 1,000 simulated ETH each.
- Compiler loaded from installed `solc`; no compiler download or remote RPC needed.
- Migrations check the network name, chain ID, network ID, and Ganache client before deployment.

Migrations deploy the existing `VulnerableVault` and `SecureVault`. Test fixtures are
deployed by tests. The legacy `METoken` is compiled but is not deployed: it writes to a
separate balance mapping instead of minting through ERC20, so its inherited supply and
balance queries do not reflect the intended allocation. Resolving token economics is
outside the initial infrastructure scope.

Existing frontend files are preserved. Frontend work is deferred. The existing optional
artifact export is available separately through `npm run export` after migration.
See `PROJECT_STATUS.md` for verification results and outstanding work.
