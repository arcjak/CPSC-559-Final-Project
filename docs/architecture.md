# Architecture — Phases 1–5

DeFi Security Lab is a CPSC 559 Fall 2026 project at California State University,
Fullerton, by Daniel Lee and Gabriel Villaruel. Its proposal is **Smart Contract
Security: Reproducing and Preventing a DeFi Exploit**. The final project compares
an intentionally vulnerable DeFi-style contract with a patched version by rerunning
the same local attack. Phases 1–2 established local infrastructure and equivalent vault operations with explicit
defensive controls. Phase 3 adds deployment, initialization, and blockchain services.
Phase 4 adds bounded defensive regressions and observed-result reporting.
Phase 5 adds the local React dashboard. A scripted classroom presentation and
historical incident research remain follow-up work.

## Technology decisions

| Component                  | Pinned version             | Role                                                                |
| -------------------------- | -------------------------- | ------------------------------------------------------------------- |
| Node.js / npm              | 24.16.0 / 11.13.0 verified | Runtime and package management; `.nvmrc` selects Node.              |
| TypeScript / ts-node       | 5.9.3 / 10.9.2             | Strict checking and execution of scripts/tests.                     |
| Hardhat                    | 2.28.0                     | Solidity compilation, local network configuration, and test runner. |
| Hardhat ethers plugin      | 3.1.3                      | Connects Hardhat and ethers v6.                                     |
| ethers                     | 6.14.0                     | RPC, generated local signers, deployment, and receipts.             |
| Ganache                    | 7.9.2                      | Isolated local Ethereum simulator.                                  |
| Solidity / solc-js         | 0.8.21                     | Locked compiler loaded from npm; no compiler service or download.   |
| OpenZeppelin Contracts     | 4.9.6                      | Ownable, Pausable, and ReentrancyGuard used by SecureVault.         |
| Mocha / Chai               | 10.8.2 / 4.5.0             | Test lifecycle and assertions.                                      |
| ESLint / typescript-eslint | 9.39.1 / 8.48.1            | Recommended TypeScript lint rules, including no explicit `any`.     |
| Prettier                   | 3.7.4                      | Consistent active code and documentation formatting.                |

Hardhat 2 is selected for its established CommonJS/ts-node workflow with Mocha,
Chai, and ethers v6. Plugin peer dependencies were checked before installation.
This is an intentionally pinned toolchain, not a claim to use each package's latest
release. All direct dependencies are exact and the root npm lockfile is maintained.
Truffle remains archived. Phase 5 adds React/Vite to the active project, with versions
and browser boundaries documented below.

## Local network and compiler

`src/blockchain/local-network.ts` defines the single lab endpoint:
`http://127.0.0.1:8545` (localhost), chain ID **1337**, network ID **5777**.
Hardhat defaults to this Ganache network and uses its generated unlocked accounts.
No public network or external account credentials are configured.

Both the Solidity EVM target and Ganache hardfork are **Shanghai**. Keeping these
aligned avoids unsupported compiler-generated opcodes. Hardhat's compiler subtask
uses `solc/soljson.js` from the pinned local dependency rather than fetching a compiler.
The probe deliberately has no ETH deposit or withdrawal methods.

`assertLocalGanache` checks chain ID, network ID, and client identity. It catches
accidental configuration mismatches; these values are not authentication. Loopback
binding and the fixed RPC endpoint establish the local execution boundary.

Ganache state exists only in memory. Each startup restores ten deterministic development accounts with
1,000 simulated ETH. These public development accounts are never used outside localhost.
No account secret is printed or saved. Restarting resets all chain state. The classroom
reset command instead deploys a new vault pair and leaves other chain history intact.

## Vault responsibilities and semantics

`contracts/interfaces/IVault.sol` is the common API. Both implementations expose
`deposit() payable`, `withdraw(uint256 amount)`, `balanceOf(address)`, and
`totalBalance()`, and emit `Deposited(account, amount)` and `Withdrawn(account, amount)`.
Amounts and balances are integer wei. Deposits credit only the caller; withdrawals
pay only the caller from that caller's credit. Both reject zero values and withdrawals
above the caller's credit. Partial withdrawals leave the remainder available.

There is no receive/fallback entry point: use `deposit()` to establish credit. Balance
queries remain available while paused. `totalBalance()` returns actual on-chain ETH,
not summed liabilities. Forced ETH can increase this value without creating user credit;
there is no administrative sweep or donation allocation. Tests reconcile liabilities
with the actual ETH balance for ordinary operations without forced transfers.

### BaselineVault source review

`contracts/vault/BaselineVault.sol` provides basic functionality and is deliberately
unsuitable for production. Its withdrawal calls the recipient before storing the
remaining balance. A callback can observe stale credit and reenter; the final cached
balance assignment can overwrite changes made during the callback. Solidity checked
arithmetic alone does not fix this ordering problem. It has no callback guard, pause,
administrator, or withdrawal cap. Ordinary account-based tests do not demonstrate
safety against callbacks. This weakness is preserved for a later controlled comparison;
Phase 2 does not add an attack harness or claim exploit-test coverage.

### SecureVault controls and tradeoffs

`contracts/vault/SecureVault.sol` implements IVault without inheriting BaselineVault:

- Checks-effects-interactions debits credit before the external call; a failed ETH
  transfer reverts all accounting changes.
- OpenZeppelin 4.9.6 ReentrancyGuard protects both deposit and withdrawal entry points.
- Positive-value and sufficient-credit checks reject invalid operations. A positive
  constructor parameter sets `withdrawalLimit` in wei.
- Withdrawals above this per-transaction cap revert. Amounts equal to the cap are
  allowed. The owner can change it through `setWithdrawalLimit`, including while paused;
  zero is rejected. `WithdrawalLimitUpdated(previousLimit, newLimit)` records changes.
- OpenZeppelin Ownable initially assigns the deployer as owner. Only the owner can
  call `pause`, `unpause`, and `setWithdrawalLimit`. There is no owner withdrawal bypass
  or authority to debit another account.
- OpenZeppelin Pausable blocks both deposits and withdrawals while paused and emits
  `Paused(account)` / `Unpaused(account)`. Users retain credit but temporarily lose access.

Administrative controls require trusting owner availability and judgment. A lost or
malicious owner can leave withdrawals paused or lower the cap, increasing the number
and cost of transactions needed to exit. The cap is not a daily budget or rate limit:
a user can submit multiple capped withdrawals. It is an extra transaction bound, not
a substitute for reentrancy protection. Ownable's inherited `transferOwnership` and
`renounceOwnership` remain available and emit `OwnershipTransferred`. Renouncing while
paused makes unpausing impossible; ownership recovery, timelocks, and multisig governance
are outside this educational implementation. The secured example is not audited or
production-ready.

These controls follow the installed OpenZeppelin 4.9.6 implementation and its
[security component documentation](https://docs.openzeppelin.com/contracts/4.x/api/security).
The transaction ordering follows Solidity's
[checks-effects-interactions guidance](https://docs.soliditylang.org/en/latest/security-considerations.html#use-the-checks-effects-interactions-pattern).

## Current feature boundaries

| Location                                    | Responsibility                                                                                   |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `contracts/test/InfrastructureProbe.sol`    | Minimal compiler/deployment/read/transaction verification.                                       |
| `src/blockchain/local-network.ts`           | Shared local RPC constants and chain identity validation.                                        |
| `scripts/setup/ganache-server.ts`           | Ganache initialization shared by the interactive launcher and tests.                             |
| `scripts/setup/start-chain.ts`              | Interactive server lifecycle and signal cleanup.                                                 |
| `scripts/setup/check-network.ts`            | Read-only Hardhat-to-Ganache connection check.                                                   |
| `scripts/setup/run-tests.ts`                | Own a temporary Ganache server, launch Hardhat tests, close the server.                          |
| `test/integration/infrastructure.test.ts`   | Funded accounts and compiled probe deployment/read/transaction checks.                           |
| `contracts/interfaces/IVault.sol`           | Shared deposit/withdraw/balance API and transaction events.                                      |
| `contracts/vault/BaselineVault.sol`         | Basic ETH accounting with a documented intentional callback weakness.                            |
| `contracts/vault/SecureVault.sol`           | Equivalent normal operations plus defensive and administrative controls.                         |
| `contracts/test/RejectingVaultReceiver.sol` | Test recipient that rejects delivery to exercise transaction rollback.                           |
| `test/fixtures/vaultFixture.ts`             | Fresh local deployments, typed IVault access, receipt/event and revert assertions.               |
| `test/vault/`                               | Shared deposit/withdraw/accounting cases for both vaults, plus secure administration tests.      |
| `legacy/`                                   | Preserved earlier Truffle/Solidity/JavaScript/frontend work, excluded from the active toolchain. |

Tests bind port 8545 themselves. If it is occupied, they fail without resetting or
transacting on another session. Test failure and normal completion both close the
owned server. The interactive server stops on Ctrl+C or SIGTERM. No processes are
left running after verification.

Strict mode and unchecked-index checking apply to all active application TypeScript,
including Hardhat configuration, scripts, and tests. Third-party declaration checking
is skipped to avoid library declaration conflicts; application strictness remains enabled.
ESLint's JavaScript configuration is tooling only. Archived JavaScript is intentionally
preserved rather than silently rewritten or represented as migrated code.

## Boundaries introduced in later phases

Create these locations only when they contain useful implementation:

- `scripts/demo/`: a final classroom presentation workflow when required.

Later work should review and migrate useful legacy paired attack scenarios into these boundaries. Preserve
the same attack inputs across the vulnerable/patched comparison. Select and cite real
incident reports before claiming fidelity to a recent DeFi exploit. Static analysis is optional in the proposal; Slither was executed in Phase 4. Legacy METoken's accounting
problem is documented in `legacy/PROJECT_STATUS.md`; a token is not required by the proposal.

## Test organization

Each normal-behavior suite runs identical cases against both implementations through
IVault's ABI. Every test receives a fresh deployment, avoiding cross-test balance or
admin-state dependencies. The fixture uses a 10 ETH secure withdrawal cap so ordinary
shared operations fall within it; dedicated admin tests exercise the cap boundaries.
No additional dependencies or type-generation tools were needed.

`deposit.test.ts` checks deposits, fractional ETH and one-wei precision, repeated/multiple
users, events, and zero rejection. `withdrawal.test.ts` checks full/partial withdrawals,
caller ETH receipts net of gas, isolation, insufficient/zero/empty balances, events, and
rejected-recipient rollback. `accounting.test.ts` checks zero initial balances and
reconciles per-user liabilities with both contract and RPC balances after interleaved
operations. `administration.test.ts` checks initial ownership/configuration, permission
checks, pause/resume, limit changes, boundary amounts, and invalid initial limits.

Revert assertions decode standard Solidity Error(string) return data from either
ethers or Hardhat/Ganache errors. Connection errors do not satisfy these assertions.
Insufficient-credit and failed-delivery cases additionally send mined reverting
transactions and assert unchanged balances. Phase 4 adds bounded callback tests and ownership transfer/renunciation checks as
described in security-analysis.md; arbitrary callbacks are still outside verified scope.

## Phase 3 deployment and service boundaries

| Location                                | Responsibility                                                                                                                 |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `scripts/deployment/deploy.ts`          | Read compiled artifacts, deploy both vaults through the managed local provider, confirm deployments, and assemble metadata.    |
| `scripts/deployment/exportArtifacts.ts` | Atomically export the complete metadata document after both deployments succeed.                                               |
| `scripts/setup/seed.ts`                 | Preflight both vaults and retry-safe top-up of fixed classroom credits through the vault service.                              |
| `scripts/setup/reset.ts`                | Redeploy and seed a new classroom vault pair.                                                                                  |
| `src/blockchain/provider.ts`            | Single shared ethers JsonRpcProvider with a fixed loopback endpoint, disabled read caching, RPC timeout, and explicit cleanup. |
| `src/blockchain/network.ts`             | Validate local chain/client identity, list development accounts, and select available local signers.                           |
| `src/blockchain/deployment.ts`          | Deployment schema, default file location, and JSON/ABI validation.                                                             |
| `src/blockchain/contracts.ts`           | Validate deployment receipts and runtime code, create typed ABI instances, and reject stale service contexts.                  |
| `src/features/vault/`                   | Domain request/state/balance types and the deposit/withdraw/read API.                                                          |
| `src/features/transactions/`            | Confirmation lifecycle, normalized receipts/events, and readable failure results.                                              |
| `src/utils/`                            | Exact ETH/wei conversion and common error normalization.                                                                       |

Application feature modules never initialize their own provider. Hardhat retains its
own tool-runner provider for existing tests; application/deployment operations share
`getProvider()`. The RPC URL is fixed to 127.0.0.1:8545 and cannot be overridden by caller
input or deployment metadata. Scripts validate Ganache, chain 1337, and network 5777
before using its unlocked accounts. `closeProvider()` ends polling for CLI scripts;
long-lived callers share the same provider until explicitly closed.

### Metadata lifecycle

`deployments/local.json` is generated and ignored by Git/Prettier. It includes schema
version, deployment generation ID, chain ID, network ID, genesis hash, timestamp from
the secure deployment block, and a named record for each vault. Each record has name,
address, required human-readable ABI fragments, deployment transaction and block hashes,
and the deployed runtime bytecode hash. ABIs come directly from the compiled artifacts.
Metadata contains no private key or seed phrase.

Export writes a temporary sibling file and renames it, so readers observe either the
previous complete document or the new complete document. A failed second deployment
does not publish a partial pair; the prior deployment remains current. Partial on-chain
deployments can remain unreferenced. No automatic public-chain lookup is performed.

The loader validates schema, identity, addresses, hashes, ABI methods, and shared events.
It then checks genesis identity, successful deployment receipts, contract addresses,
block hashes, and runtime bytecode against the connected chain. Restarted/reverted
chains and stale artifacts therefore fail with actionable errors. Each vault service
operation checks its deployment generation and on-chain deployment again. Services
created before a reset must reconnect; they cannot silently send to the old pair.
These checks prevent configuration mistakes; a user-writable metadata file is not an
independent trust anchor or proof of source-code security.

### Seeding and reset semantics

Ganache uses deterministic development accounts with 1,000 simulated ETH each on startup.
Account 0 deploys; account 1 receives 5 ETH of credit and account 2 receives 3 ETH of
credit in **each** vault. Seed funds these deposits from those users' existing simulated
wallet balances. Wallet ETH after seeding also reflects gas and is not set to an exact
number. SecureVault starts with a 10 ETH cap and is unpaused.

Before sending any seed deposits, both vaults must have only the expected users' credit,
no over-target credit or unexplained ETH, and unchanged secure configuration. A partial
seed is resumable by topping up missing credit; a completed seed is a no-op. Over-target
or otherwise incompatible demo state is rejected with reset instructions. Do not run
seed/reset concurrently with other commands or user transactions. Seeding is multiple
transactions, not an atomic state update; failure can leave a resumable partial seed.

`reset` creates a fresh pair and seeds it, publishing new metadata automatically. It
resets classroom vault state, **not** wallet gas expenditure, existing vault balances,
or global chain history. Previous simulated deposits remain in old contracts. A full
reset requires stop/start of the in-memory Ganache process followed by `npm run reset`.
This avoids destructive node-wide reset RPCs on a possibly shared local session.

### Service and transaction semantics

`createVaultService()` loads metadata and exposes `getState`, `getAccountBalance`,
`deposit`, and `withdraw`. Callers select `baseline` or `secure`; Solidity names, ABI
calls, and signer handling remain within the infrastructure/service boundary. State
reads pin total balance and secure control fields to one block, reporting that block
number. Account reads report current credit. Deposit and withdrawal requests carry
an account and positive bigint wei amount; only available local accounts can submit.

Transactions wait for one confirmation with a 30-second wait timeout. Confirmed results
contain a hash, receipt (block, sender/recipient, gas, fee, status), and typed relevant
vault events. Reverts before submission return failed results without a hash; mined
reverts retain their hash and status-0 receipt. Timeouts after a known submission are
reported as pending, since they do not prove failure. `getTransactionReceipt(hash)` can
recheck the chain later; null means no mined receipt is currently available. No automatic
retry sends additional transactions. Replacement/cancellation recovery and durable
pending-transaction storage are outside this local automining workflow.

Errors are classified as connection, validation, reverted, or unknown. Encoded Solidity
revert reasons are decoded from ethers/Hardhat errors, including Ganache's nested gas
estimation data. RPC failures are never interpreted as a successful defense or transaction.

All amounts, gas usage, and fees remain bigint; decimal ETH input/output uses ethers
utilities. Conversion rejects negatives, exponent notation, and excessive decimal places.
Formatting returns the full exact decimal string. Reporting code must explicitly
serialize bigint to strings when JSON is needed.

Phase 3 originally loaded metadata from the filesystem. Phase 5 extracts a shared
browser-safe core and preserves those Node-facing entry points; see the boundary below.

### Phase 3 verification scope

Integration tests deploy to the test-owned Ganache server using temporary metadata
paths, keeping interactive deployment files untouched. They exercise generated metadata,
state reads, service deposits/partial withdrawals, exact events/receipts, validation
errors, mined reverts, retry-safe seed, fresh reset, stale service generations, malformed
metadata, wrong chain metadata, bytecode mismatch, and reverted deployment transactions.
Currency tests check one wei, values larger than safe JavaScript integers, and invalid
input. Existing vault and infrastructure tests remain active. CLI workflows are also
executed against a temporary interactive Ganache instance; actual results are recorded
in PROJECT_STATUS.md. Tests do not claim coverage of delayed mining, replacement recovery,
arbitrary callbacks, or final historical exploit reproduction.

## Phase 4 security validation and reporting

`test/security/` separates callback safety, access control, validation, pause lifecycle,
and cap policy. `test/integration/vaultComparison.test.ts` applies identical normal
flows and compares deliberately different administrative capabilities. Shared fixtures
reuse existing deployments/assertions. `LocalCallbackProbe` is limited to exact lab
bytecode, chain 1337, a fixed one-ETH run, the deploying operator, and six callbacks;
no external-target runner or endpoint input is provided.

`src/features/security/security.types.ts` defines scenario/result/improvement/report
interfaces and PASS/FAIL/NOT_VERIFIED. The scenario registry declares expectations and
source files, never passing outcomes. Tests record measured observations only after
assertions succeed. A Mocha reporter collects actual test/failure/pending/hook events;
the reporting service derives classifications, improvement statuses, and totals.
Results distinguish reproduced baseline weaknesses, verified controls/shared behavior,
verified administrative tradeoffs, unexpected failures, and unverified properties.

The test launcher writes an incomplete report before compiling or binding the chain,
then runs the complete suite with a captured real Ganache identity and fresh run ID.
It preserves failure results and nonzero exits; failed initialization cannot reuse an
old PASS. Test-process/bootstrap errors are recorded as runnerError. Each JSON report
is atomically published to `reports/latest-security.json` and
`frontend/public/security-report.json`. These files are generated and ignored by Git.
Phase 5 consumes these generated documents in a local dashboard. No public publishing
action or application backend is implemented. Reports are run snapshots, not a source-freshness guarantee for later edits.

`npm test`, `npm run verify`, and `npm run security:report` use the same complete test
launcher. Compilation moved inside it so compile failures also invalidate old results.
Report-aggregation unit checks and actual temporary deliberate assertion/hook failures
verify that failures remain FAIL and absent observations remain NOT_VERIFIED. Temporary
failure probes are removed before regenerating the final successful report.

Optional `security:static` runs an installed Slither against this repository using
Hardhat build info, retains raw findings, and records tool version, time, exit code,
and a contract/config/lockfile fingerprint. A completed source-matched analysis is
included in the report; unavailable/stale analysis stays NOT_VERIFIED. Analysis
completion does not imply no findings or impose a zero-alert policy on the deliberately
vulnerable baseline. See security-analysis.md for the actual 15-record review.

## Phase 5 browser dashboard

React 18.3.1 / react-dom 18.3.1, Vite 6.4.1, React types 18.3.27 / DOM types 18.3.7,
and Playwright 1.56.1 are exactly pinned in the root manifest and lockfile. The existing
Node 24.16.0, TypeScript 5.9.3, compiler, contracts, and security scenarios are preserved.
One npm install at the repository root supplies both projects; no second dependency
manifest or competing lockfile is introduced. The frontend has its own strict TS config
with DOM types, JSX, and bundler resolution. Root typecheck checks both projects.

### Node/browser boundary without duplicate business logic

- `deployment.schema.ts` contains pure metadata types and JSON/ABI validation.
  `deployment.ts` retains filesystem loading/default paths and reexports those types.
- `contracts.shared.ts` contains typed instances and all on-chain deployment checks,
  taking a metadata loader function. `contracts.ts` preserves the Node facade.
- `vault.core.ts` contains shared state/balance/deposit/withdraw logic. The existing
  `vault.service.ts` injects Node loading; the frontend's shared blockchain adapter
  injects a no-cache HTTP loader for `/deployment.json`.
- Provider/network checks, transaction confirmation/error/event processing, and exact
  currency utilities are browser-safe and directly reused. Node reporting/crypto/fs
  modules never enter the browser dependency graph. Vite aliases `@lab` to shared src.
- `security.report.ts` validates display fields, exact statuses, safe integer totals,
  unique scenario IDs, and aggregate consistency before the UI consumes JSON.
  The reporter/service that executes tests stays Node-only.

Default deployment export atomically publishes metadata to both deployments/local.json
and frontend/public/deployment.json. When a build exists it also refreshes the local
frontend/dist copy. Temporary integration-test metadata paths do not publish to the UI.
Security reporting similarly refreshes public and built report copies. This is local
filesystem publication, not a backend server or remote deployment. Node and browser
services keep the same generation, chain/client/genesis, receipt, and bytecode checks.

### Feature responsibilities

| Location                               | Responsibility                                                                                                                        |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `frontend/src/app/App.tsx`             | Compose network, vault, design review, recorded results, and history features.                                                        |
| `features/network/`                    | Validate Ganache, list/select simulated accounts, reconnect, and expose disconnections.                                               |
| `features/vault/`                      | One parameterized VaultPanel and focused hook; shared amount form with deposit/withdraw wrappers.                                     |
| `features/transactions/`               | One React context/store for session history, global pending lock, submission hashes, results, and receipt rechecks.                   |
| `features/security/`                   | Source-derived design table and fetched historical report with statuses, expectations/observations, evidence, totals, and timestamps. |
| `shared/blockchain/`                   | HTTP metadata adapter for the existing shared vault core.                                                                             |
| `shared/components/`, `shared/styles/` | Reusable button/status badge and responsive plain CSS.                                                                                |

Network status polls every 10 seconds; vault reads every 12 seconds and after confirmed
transactions/account changes. Manual refresh/reconnect remains available. Request sequence
guards prevent stale asynchronous account/metadata/report responses from replacing current
state. Missing balances display an em dash, never a made-up zero. Both vaults share one
component and service API. Positive decimal inputs use the exact existing currency helper;
Solidity policy/accounting remains in the shared service/contracts, not in App.

A global transaction lock disables both vaults and account changes during pending work.
The store captures the submitting account/version/amount independently of later selection,
adds hashes as soon as broadcast, and records failed/confirmed outcomes centrally.
Confirmation timeouts with known hashes stay pending and poll receipts every two seconds;
there is no auto-resubmission. History is memory-only and is cleared on page reload.
Cross-reload durability, replaced transactions, and recovery of hashes from a reset chain
remain outside scope. No private keys or real wallet integrations are loaded.

### Live state versus recorded evidence

The design table is explicitly a source-code comparison, not a fabricated execution.
`/security-report.json` supplies every displayed test result/count and improvement status.
The view labels it historical, shows generation time/run identity, and distinguishes
expected baseline limitations from verified controls/tradeoffs and unverified properties.
Missing/malformed data becomes unavailable; it never creates passing rows. Static analysis
that is NOT_VERIFIED is shown as such rather than as a clean zero-finding analysis.
Report tests may use a different in-memory chain instance from the live classroom session.

Vite dev uses 127.0.0.1:5173 and preview uses 127.0.0.1:4173; Ganache remains
127.0.0.1:8545. RPC requests go straight to that fixed loopback provider with Ganache's
local HTTP support. No proxy/backend, auth service, database, external font, large UI
library, or public-chain integration is added. Public hosting is not part of this work.

### Actual verification and scope

A clean npm ci installed 721 packages. Production build and both strict TypeScript
projects pass. The full Mocha suite passes 68 tests: the existing 65 plus three browser
report-boundary tests. Security scenarios remain 19 PASS / 0 FAIL / 3 NOT_VERIFIED.

`test:dashboard` is real Playwright verification in installed Chrome 158.0.8127.108,
not a build-only check. Its owned localhost chain and dev/preview servers verify both
build modes, seeded balances, deposits/withdrawals on both contracts, cross-panel pending
locks, account switching, readable failure/history/hash handling, historical report
loading/filtering/expected-and-observed details, malformed/missing report and metadata,
Ganache disconnection, and actual mobile deposit/withdraw use. Node service reads also
confirm the state changed. Screenshots were inspected at desktop and 390px mobile width;
no page-wide mobile overflow or uncaught page errors was observed. Processes close afterward.

The browser test delays submission responses to exercise pending controls; it does not
claim delayed-mining timeout/replacement coverage. This is focused regression verification,
not a full accessibility audit or cross-browser matrix. Chrome's full-page mobile capture
was replaced with viewport captures after a stitching artifact; viewport/DOM checks and
actual mobile interactions passed. See PROJECT_STATUS.md for commands/results.
