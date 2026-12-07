# DeFi Security Lab

CPSC 559, Fall 2026 — California State University, Fullerton.
Team 3: Daniel Lee and Gabriel Villaruel.

Phases 1–5 provide strict TypeScript, Hardhat, ethers v6, isolated Ganache
infrastructure, educational vaults, local deployment, reusable blockchain services, and
defensive regression reports, and a feature-based React dashboard. All blockchain interactions stay on localhost with simulated ETH.

## Setup

Use Node **24.16.0** (`nvm use` if you use nvm) and npm **11.13.0**, then:

```sh
npm ci
npm run verify
```

`verify` runs type checking, linting, formatting checks, compilation, and integration
tests. Tests start their own temporary Ganache server at **127.0.0.1:8545**, connect
Hardhat to it, and close it afterward. Port 8545 must be free. Tests fail if the port
is occupied; they never reset or reuse an existing chain.

## Commands

| Command                   | Purpose                                                                             |
| ------------------------- | ----------------------------------------------------------------------------------- |
| `npm run dev`             | Start the local React dashboard at http://127.0.0.1:5173.                           |
| `npm run build`           | Strict-check both TypeScript projects and build frontend/dist.                      |
| `npm run preview`         | Serve the production build at http://127.0.0.1:4173.                                |
| `npm run test:dashboard`  | Alias for the current live Chrome workflow verification.                            |
| `npm run test:live`       | Build and verify the terminal/browser workflow on owned ports 8546 and 4189.        |
| `npm run demo:prepare`    | Publish a fresh shared live vault pair with 5 ETH backing and victim credit each.   |
| `npm run demo:run`        | Run the existing bounded callback scenario against the displayed vault pair.        |
| `npm run demo:reset`      | Prepare a fresh funded pair for another live presentation.                          |
| `npm run chain:start`     | Start an interactive in-memory Ganache blockchain on localhost:8545.                |
| `npm run chain:check`     | Connect Hardhat to the running chain and verify chain/client/account identity.      |
| `npm run deploy`          | Deploy both vaults and export addresses/ABIs/metadata automatically.                |
| `npm run seed`            | Top up demo accounts to 5 ETH and 3 ETH credit in each vault.                       |
| `npm run reset`           | Deploy and seed a fresh classroom vault pair.                                       |
| `npm run compile`         | Compile the vaults and test contracts with locally installed solc 0.8.21.           |
| `npm test`                | Compile, start a fresh local chain, run Mocha/Chai integration tests, and close it. |
| `npm run typecheck`       | Check all active TypeScript with strict mode and no emitted files.                  |
| `npm run lint`            | Run ESLint on active code.                                                          |
| `npm run format`          | Format active TypeScript, configuration, and documentation with Prettier.           |
| `npm run format:check`    | Check formatting without edits.                                                     |
| `npm run security:report` | Run the complete local suite and publish actual security JSON results.              |
| `npm run security:static` | Run optional installed Slither against this local repository and retain findings.   |
| `npm run verify`          | Run the current acceptance checks together.                                         |

To inspect an interactive chain, run `npm run chain:start` in one terminal and
`npm run chain:check` in another. Stop it with Ctrl+C before running `npm test`.
Restarting the server resets the chain and restores the same deterministic development
accounts with 1,000 simulated ETH each. These publicly reproducible accounts are for this
isolated local lab only. No account secret is saved or printed.
No seed phrase, private key, API key, or wallet configuration is required.

## Launch the live demonstration

The dashboard reads **live Ganache state and receipts**. It no longer displays
recorded regression playback. Both the terminal scenario and frontend operate
on the same published vault addresses and development accounts.

With dependencies installed, keep an existing interactive chain running or start
Terminal 1:

```sh
npm run chain:start
```

Terminal 2:

```sh
npm run demo:prepare
npm run dev
```

Open **http://127.0.0.1:5173**. Account 1 is the victim; both vaults start with
5 ETH contract backing and 5 ETH recorded victim credit. Wallet balances are
shown separately. Deposit and withdraw normally, then establish fresh identical
conditions from Terminal 3:

```sh
npm run demo:prepare
npm run demo:run
```

The dashboard automatically loads the new addresses and observes both real
callback transactions. The baseline then holds 0 ETH against 5 ETH victim credit;
the secured vault retains 5 ETH backing. Select Account 1 and withdraw **5 ETH**
from each vault through the frontend: baseline produces a mined revert, while
secure repayment succeeds. Inspect real hashes, receipts, senders, recipients,
transaction values, and vault transfer events in history.

To repeat:

```sh
npm run demo:reset
```

This deploys and publishes a new funded vault pair; it preserves old chain history
and wallet gas costs. No page reload or manual address copying is needed. Balances
and chain history poll about every two seconds. There is no application backend,
command execution endpoint, wallet extension, or public blockchain integration.

For a local production preview, run `npm run build` and `npm run preview`, then
open **http://127.0.0.1:4173**. Prepare/reset also publishes metadata into an existing
build. Both Vite servers bind to loopback only.

See [the live demo guide](docs/live-demo.md) for the exact presentation sequence,
validation boundaries, and verification. `npm run test:live` verifies the full
workflow in installed Chrome against owned test servers. `test:dashboard`,
`test:experiment:browser`, and `test:regression:browser` are compatibility aliases
for that current UI verifier. The older recorded-view verifier source remains as
reference; recorded report commands still exist for regression evidence, independently
of the live dashboard.

## General-purpose classroom setup (separate from demo:prepare)

Start `npm run chain:start` in one terminal. In another terminal:

```sh
npm run deploy
npm run seed
```

Deployment waits for both vaults and atomically writes `deployments/local.json` containing
chain/network identity, addresses, ABIs, deployment timestamp, transaction/block hashes,
and bytecode hashes. The generated directory is ignored by Git. No address copying is needed.
The secure vault starts unpaused with a 10 ETH per-transaction withdrawal cap.

Seed uses development account indexes 1 and 2 (index 0 is the deployer). Each vault receives
5 ETH credited to account 1 and 3 ETH to account 2, totaling 8 ETH. Rerunning `seed` at the
target balances sends no transactions. Interrupted seeds can be retried: only missing
credit is deposited. Seeding rejects over-target balances, extra/unaccounted funds, paused
secure vaults, or changed limits and tells you to reset.

For another classroom demonstration:

```sh
npm run reset
```

This deploys new vaults, updates the metadata, and seeds them. Existing chain history,
old vault balances, and wallet gas costs remain. To restore **all** wallet funding and
chain history, stop/restart Ganache and run `npm run reset` again. Metadata from a stopped
or restarted chain must be regenerated; services verify it and report stale deployments.
Commands should run sequentially, with no deposits or admin changes during seeding/reset.
After reset, recreate any existing vault service so it loads the new deployment.

## Using the TypeScript service layer

Scripts use `createVaultService()` from `src/features/vault/vault.service.ts` and
`getDevelopmentAccounts()` from `src/blockchain/network.ts`. For example, inside an
async TypeScript function:

```ts
const service = await createVaultService();
const accounts = await getDevelopmentAccounts();
const account = accounts[1];
if (!account) throw new Error("Demo account missing");
const result = await service.deposit({
  version: "secure",
  account,
  amountWei: ethToWei("0.25"),
});
if (result.status === "confirmed") console.log(result.hash, result.events);
if (result.status === "failed") console.error(result.error.message);
if (result.status === "pending")
  console.log("Check this hash later:", result.hash);
```

Import `ethToWei` from `src/utils/currency.ts`. Reads use `getState(version)` and
`getAccountBalance(version, account)`; withdrawals use the same request shape as deposits.
Use decimal strings for ETH and bigint for wei; `formatBalance()` produces an exact display
string. Standalone scripts call `closeProvider()` in a finally block; long-lived callers
share the managed provider. Browser code uses the same core service with a validated
HTTP metadata loader; Node-only filesystem loaders remain separate. Transaction results expose a discriminated status, hash,
normalized receipt, and typed events. No JavaScript-number conversion of wei is required.

## Scope and preserved work

The proposal, **Smart Contract Security: Reproducing and Preventing a DeFi Exploit**,
calls for a local vulnerable/patched DeFi contract comparison. Phase 1 established
infrastructure; Phase 2 adds `BaselineVault` and `SecureVault` with the same IVault API:
`deposit()`, `withdraw(amount)`, `balanceOf(account)`, and `totalBalance()`. Amounts are wei.
The baseline intentionally retains unsafe callback ordering. The secured example uses
OpenZeppelin guards, owner-controlled pause/unpause, and a positive per-transaction
withdrawal limit supplied at deployment. Neither is a production-ready vault.

Tests deploy fresh vaults automatically; no manual migration is required. Normal
operations, secure administration, deployment/seed/reset, and service transactions are
tested. Phase 4 adds bounded callback regressions, administrative/security checks,
and observed-outcome reporting. The Phase 5 dashboard now consumes the shared services and historical report.
Real-incident sourcing and a scripted classroom presentation remain follow-up work.

The previous Truffle contracts, JavaScript tests, demos, shared logic, and frontend
are preserved in `legacy/`, along with their original manifest, lockfile, and docs.
They are excluded from active compilation, tests, linting, and type checking; they
are reference material for later TypeScript migration, not a second supported app.
The earlier 20-test Truffle result is historical, not the result of this phase.

See [docs/architecture.md](docs/architecture.md) for boundaries, versions, and decisions,
and [PROJECT_STATUS.md](PROJECT_STATUS.md) for actual verification and remaining issues.

## Defensive security report

With port 8545 free, run:

```sh
npm run security:report
```

This runs all tests on its own temporary Ganache chain and writes
`reports/latest-security.json` plus the identical frontend-readable
`frontend/public/security-report.json`. Current clean verification: **68 tests passed**,
**19 security scenarios PASS**, **0 FAIL**, and **3 broader properties NOT_VERIFIED**.
PASS for a baseline scenario means its expected weakness was reproduced, not that the
baseline is safe. Test/hook/setup failures produce nonzero command exits and retain
failed/incomplete observations. Report generation never substitutes an old passing run.

An optional installed Slither can be run with `npm run security:static`, followed by
`npm run security:report`. The historical Phase 4 analysis retained 15 detector records,
including the intentional baseline reentrancy warning; it is not a clean-audit claim.
See [docs/security-analysis.md](docs/security-analysis.md) for measured values, status
semantics, findings, and reproducibility, and [docs/improvements.md](docs/improvements.md)
for independent improvement tracking. The dashboard adds no arbitrary-target tooling or public-chain integration. Generated reports are ignored by Git; regenerate them after source changes.

## Browser verification

`npm run test:dashboard` compiles contracts, owns a fresh local chain, deploys/seeds,
builds production assets, starts Vite dev/preview servers, and runs installed Chrome
through pinned Playwright. Stop interactive servers first; ports 8545, 5173, and 4173
must be free. This command replaces the default local deployment metadata with its
owned chain's addresses; run reset when starting the next interactive session.

The verified browser was Chrome 158.0.8127.108 on macOS ARM64. The default executable
is `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`; use `CHROME_BIN`
for another local Chrome executable. Browser binaries are not downloaded automatically.
The verifier blocks non-loopback requests, tests actual operations and errors, captures
screenshots under reports/, and closes its processes. History is session-only; reload
clears it. Pending receipts are checked without automatic resubmission. Delayed-mining
recovery across reloads is not implemented.

The Phase 5 report marks current static analysis NOT_VERIFIED because its input
lockfile fingerprint changed. The previous raw Slither artifact/findings remain retained;
rerun security:static to analyze the updated inputs before generating a new report.

## Historical recorded experiment implementation

The following describes the earlier dashboard. Those components remain in the
repository for reference and extraction tests, but are no longer rendered. Use
`demo:prepare`, `demo:run`, and `demo:reset` for the current live presentation.

The dashboard now places **The reentrancy experiment** directly below the live vault
panels. Use **Initial recorded snapshot**, **Show recorded outcomes**, and **Reset
visualization** to compare the existing RE-BASE / RE-SECURE evidence side by side.
These buttons do not send transactions, execute attacks, or reset live vault balances.

The initial frame is the first recorded callback, not pre-deposit funding. Baseline's
recorded depositor credit and missing backing are shown in red; verified mitigation is
green. Secure final balance is measured after victim recovery, so its zero must not be
read as insolvency. Unexported initial funding and numeric recovery metrics remain
**Not recorded**. Expand the cards for the actual recorded observations and evidence.

See [docs/reentrancy-experiment.md](docs/reentrancy-experiment.md) for a classroom
walkthrough, field mapping, verification, and remaining limits. Run
`npm run test:experiment` for the five pure extraction tests and
`npm run test:experiment:browser` for production rendering and negative-state checks
in installed Chrome. The latter uses preview port 4185 and blocks RPC requests.

The additional **Reentrancy Vulnerability — Reproduction and Mitigation** financial
playback appears immediately below the live vaults. Select **Show Reentrancy Experiment
Results**, then **Show Victim Recovery**, and **Reset Experiment** to repeat. It shares
the recorded report, preserves the original callback viewer, and clearly distinguishes
secure callback backing from the final balance after recovery. Unexported initial
snapshots and secure recovery percentages remain unavailable. See the three-stage
walkthrough in [docs/reentrancy-experiment.md](docs/reentrancy-experiment.md).
