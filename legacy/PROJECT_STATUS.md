# Project status

Updated: December 6, 2026 (America/Los_Angeles).

## Scope

Initial infrastructure for a CPSC 559 graduate-level blockchain security comparison
at California State University, Fullerton. All blockchain activity uses isolated
local Ganache and simulated ETH. Existing contracts, security scenarios, and frontend
files were present when this work began. No frontend implementation was added.

## Proposal alignment

Reviewed the one-page `Team 3 Final Project Proposal.pdf` supplied at
`/Users/arcjak/Downloads/Team 3 Final Project Proposal.pdf`.
Topic: **Smart Contract Security: Reproducing and Preventing a DeFi Exploit**.
Team members: **Daniel Lee and Gabriel Villaruel**.

The proposal supplies project context and final-project deliverables. The current
implementation request remains initial infrastructure, with frontend development deferred
and every blockchain interaction confined to local Ganache with simulated ETH.

| Proposal item | Current evidence and status |
| --- | --- |
| Small DeFi-style Solidity contract with intentional flaws | Existing `contracts/VulnerableVault.sol` models an ETH deposit/withdraw vault with reentrancy and unrestricted pause weaknesses. |
| Deploy locally on Ganache | Development network and migration deploy both vaults locally; `npm run verify` successfully exercised migrations and deployed instances. |
| Demonstrate the exploit through a test or script | Existing `test/reentrancy.test.js` runs the same bounded callback fixture against each vault; `test/access-control.test.js` compares outsider pause behavior. These tests passed in the 20-test infrastructure verification run. |
| Patch the contract and rerun the same attack | Existing `contracts/SecureVault.sol` uses checks-effects-interactions, OpenZeppelin ReentrancyGuard, Pausable, and Ownable. Paired tests verify blocked callbacks, unauthorized pause reverts, and victim withdrawal recovery. |
| Optionally use automated tests or Solidity security analysis | Automated Truffle tests are available and verified. Static analysis is optional in the proposal and has not been configured or run. |
| Relate vulnerabilities to recent real DeFi exploits | Pending: select and cite relevant incident reports and explain how the simplified local scenarios correspond to them. Existing tests establish local behavior, not fidelity to a particular historical exploit. |
| Final comparison explaining cause, fix, and prevention | Comparison tests and existing CLI scenarios provide a foundation. A final narrative, incident references, and presentation/demo evidence remain follow-up deliverables. No frontend work is required for this infrastructure milestone. |

The proposal does not require an ERC20 token, a public testnet, or a particular frontend.
The existing ETH vault pair is therefore the current comparison baseline; legacy METoken
behavior is not a prerequisite for verifying this infrastructure.

## Completed

- Inspected the workspace; no AGENTS.md was found. Subsequently reviewed the proposal
  supplied from Downloads and mapped its scope above. This directory has no Git metadata.
- Retained exact dependencies and the existing lockfile: solc 0.8.21,
  Truffle 5.11.5, Ganache 7.9.2, OpenZeppelin Contracts 4.9.6. Existing frontend
  dependencies remain untouched. Added `.npmrc` to default future additions to exact pins.
- Pinned the verified Node runtime in `.nvmrc` (24.16.0); npm used was 11.13.0.
- Configured Shanghai consistently for Ganache and the local solc-js compiler.
- Retained loopback-only development RPC at 127.0.0.1:7545 (chain 1337, network 5777)
  and isolated Ganache providers for tests. `GANACHE_PORT` can change only the local port.
- Added migration checks for allowed network names, chain ID, network ID, and Ganache.
- Added `deploy` and separate `export` scripts. Infrastructure migration and verification
  no longer require a frontend export or frontend build.
- Added an end-to-end `verify` command with an owned temporary loopback server, cleanup,
  compilation, automated tests, migrations, deployed-code checks, and real local
  deposit/withdraw transactions against each migrated vault.
- Added infrastructure tests for local chain identity, funded accounts, and migrations.
- Added a Solidity pragma and license header to the legacy METoken without changing its logic.
- Extended `.gitignore` for generated reports and local chain data; retained ignores
  for dependencies, build artifacts, frontend output, environment files, logs, and coverage.
- Added README setup and execution instructions.

## Actual verification

- Clean `npm ci --cache /tmp/metoken-npm-cache --no-audit --no-fund --fetch-retries=0 --fetch-timeout=20000`:
  passed, 1,541 packages installed with lifecycle scripts enabled.
  An earlier offline attempt failed because Ganache was not cached; sandboxed registry
  access also failed. Installation succeeded after granting registry access.
- `npm ls --depth=0`: passed, all eight top-level dependency versions match the manifest.
- Manifest/lockfile comparison: dependency pins match.
- `npm run verify`: passed with exit code 0. Compilation used
  `0.8.21+commit.d9974bed.Emscripten.clang`, without Solidity warnings.
- Truffle tests: 20 passed, covering infrastructure, ordinary vault behavior,
  revert accounting, pause authorization, and bounded reentrancy comparison.
- Truffle migration: both VulnerableVault and SecureVault deployed successfully.
  The verifier checked nonempty bytecode, deposits, credited balances, withdrawals,
  and cleared balances on the deployed instances.
- The temporary RPC server closed after verification. No public blockchain was used.
- JavaScript syntax checks passed for the verifier, chain script, configuration,
  and new infrastructure tests.

## Remaining issues and deferred work

- Proposal reviewed and incorporated. Real-exploit sourcing and the final explanatory
  comparison remain final-project work, as distinguished from this infrastructure milestone.
- Ganache's native µWS binary does not support this Node/macOS ARM64 combination.
  Its JavaScript fallback works and passed verification; reduced performance is possible.
- Truffle/Ganache are sunset tools with deprecated transitive dependencies. Preserved
  because the assignment explicitly requires them. No dependency vulnerability audit
  was performed; passing these checks is not a security audit or a claim of no advisories.
- Legacy METoken has a separate balance mapping and emits a mint-like event without
  calling ERC20 `_mint`; its inherited supply/balances remain zero. Its two-decimal
  constant also does not override ERC20 `decimals()`. It is compiled, but not migrated.
  Token behavior needs an explicit follow-up if it belongs in the final proposal.
- Frontend development and frontend validation are deferred as requested.
- `npm run verify` writes migration artifacts for its temporary chain. Run
  `npm run deploy` against your interactive Ganache session before consuming addresses
  or exporting artifacts. Restarting Ganache discards its in-memory deployments.
- Initialize version control separately if desired; no Git repository was created.
