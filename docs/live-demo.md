# Live end-to-end classroom demonstration

The dashboard reads local chain balances and transaction receipts. The terminal
uses the same active vault addresses. There is no recorded-results playback or
report JSON dependency in the application.

## Commands

Use Node 24.16.0 / npm 11.13.0 and the installed dependencies (`npm ci` if needed).
Run these commands from the project root.

Terminal 1 — keep an already-running interactive Ganache, or start one:

```sh
npm run chain:start
```

Terminal 2 — prepare a fresh live workspace and start the dashboard:

```sh
npm run demo:prepare
npm run dev
```

Open http://127.0.0.1:5173. If the dashboard is already running, leave it running.
Preparation publishes the new addresses automatically. Account 1 is the victim;
Account 0 operates the existing bounded callback fixture.

Terminal 3 — after demonstrating normal deposits/withdrawals:

```sh
npm run demo:prepare
npm run demo:run
```

Preparation creates fresh vaults, deposits 5 simulated ETH for Account 1 in each,
and deploys the existing `LocalCallbackProbe` against each exact vault. It uses
the existing live regression service's prepare/run implementation. `demo:run`
submits the same 1 ETH, at-most-six-callback scenario used by RE-BASE/RE-SECURE.
It prints actual transaction hashes and verifies the resulting state. It does
**not** withdraw the victim's deposit; that is the presenter's next frontend step.

Select Account 1 and submit a **5 ETH withdrawal in each vault**. The baseline
withdrawal is broadcast with a bounded gas limit and mines as reverted. The
secured withdrawal succeeds. Both receipts appear in history.

To repeat:

```sh
npm run demo:reset
```

This publishes fresh vaults with 5 ETH backing/credit per vault. Old vaults and
transactions remain on-chain; wallet funding and gas costs are not reset. History
switches to the active pair. To restore development wallets too, stop/restart
Ganache and run `demo:prepare` again. Do not use the older `npm run reset` or
`seed` between prepare/run: those commands implement a different 8 ETH classroom
fixture, and the live runner deliberately rejects it.

## Ten-minute presentation

1. **0–2 minutes:** Show network/account/wallet balance and the two 5 ETH vaults.
   Deposit 0.25 ETH into the secure vault, then withdraw 0.25 ETH. Show the real
   receipts and updated credit. Switch accounts briefly, then return to Account 1.
2. **2–3 minutes:** Run `npm run demo:prepare` in the terminal. Watch the dashboard
   change addresses and return to identical 5 ETH victim credit/backing without
   reloading. Explain that credit and contract ETH are separate reads.
3. **3–5 minutes:** Run `npm run demo:run`. Match its two hashes to the browser's
   history. The baseline becomes 0 ETH funds / 5 ETH victim credit. The secure
   vault remains 5 ETH funds / 5 ETH victim credit.
4. **5–7 minutes:** Attempt a normal 5 ETH victim withdrawal in the baseline UI.
   Show the red shortfall and the mined reverted receipt/hash. Recorded credit
   remains 5 ETH. Gas is paid even though the withdrawal transfers no ETH.
5. **7–8 minutes:** Withdraw 5 ETH from the secure vault. Show success, the actual
   Withdrawn event, zero remaining victim credit, and the updated wallet balance.
   The wallet increase is slightly below 5 ETH because of gas.
6. **8–9 minutes:** Expand vault events for the terminal callback transactions.
   Baseline emits a 1 ETH deposit and six 1 ETH withdrawals; secure emits one
   deposit and one withdrawal. These are mined contract events, not an invented
   internal call trace. The baseline callback can reuse stale credit; the secured
   implementation updates credit first and blocks the nested withdrawal.
7. **9–10 minutes:** Run `npm run demo:reset`. Watch fresh addresses, balances, and
   history appear. Summarize the actual observed loss of backing versus successful
   legitimate recovery.

## Validation and behavior

- The CLI accepts only `prepare` or `run`, with no URL, target address, contract,
  shell command, or account arguments. The live CLI requires fixed loopback
  `127.0.0.1:8545`, Ganache client identity, chain 1337, and network 5777.
- Deployment receipt, genesis hash, runtime bytecode, and addresses are checked.
  Both vault runtimes must match the compiled lab contracts. Each probe's actual
  creation transaction must match the existing compiled fixture and constructor
  arguments, originate from Account 0, and point to its corresponding vault.
- Both fixtures must have exactly 5 ETH backing/credit, unstarted probes, and the
  secure vault must be active with its 10 ETH cap before either scenario runs.
  Unexpected conditions or an already-run probe cause an error, not a fabricated
  successful outcome. Prepare again after partial/interrupted execution.
- Run one demonstration command at a time, and wait for it to finish before
  submitting browser transactions. A file lock serializes the CLI commands.
  If a process is forcibly killed, verify no live command remains before removing
  its stale `deployments/local.json.live.lock`.
- The saved workspace manifest contains only deployment/fixture identifiers, not
  balance snapshots, outcomes, or transaction history. The browser loads address
  metadata, then reads balances, logs, blocks, and receipts directly from Ganache.
- Wallet balances are distinct from vault credit. The red shortfall compares the
  selected account's credit to actual backing; it is not a claim about all
  possible vault liabilities. Successful recovery is shown only by actual
  transaction outcomes and mined withdrawal events.
- Dashboard submissions appear pending immediately. Terminal activity appears
  after mining, usually within two seconds. History is scoped to the active
  vault deployments and includes top-level transactions that target those vaults
  or emit their events, including callback transactions and failed withdrawals.
- History labels transaction value separately from vault transfer events. A
  withdrawal normally has zero top-level transaction value but an outgoing
  Withdrawn event. A reverted transaction commits neither value nor events.
  No internal-call tracing or intermediate balances are invented.
- Dashboard withdrawals opt into a 300,000 gas limit so real failed withdrawals
  can be mined and displayed. Default service callers retain their existing
  estimation behavior. Contracts, mitigations, and original tests/fixtures are
  unchanged.
- The chain reader scans up to 200 blocks per poll and reports its synchronization
  progress. It clears cached history after a deployment change or detected reorg.
  Submitted old-deployment requests do not become current-deployment evidence.

## Verification

```sh
npm run typecheck
npm run lint
npm run security:experiment
npm run test:live
```

`security:experiment` preserves the original isolated regression workflow on
8546 and runs all original tests plus new workspace integration coverage. It is
**not** the live presentation command. The browser does not read its JSON report.

`test:live` builds production assets, owns Ganache on 8546 and a preview server on
4189, and uses installed Chrome (`CHROME_BIN` may override its location). Its
browser RPC is routed exclusively to that owned chain, leaving interactive port
8545 and its deployment metadata unchanged. It checks deposits/withdrawals,
wallet/account changes, a separate terminal process running the actual scenario,
automatic balance and history updates, the real baseline reverted receipt,
secure victim recovery, reset without reload, and mobile layout. Screenshots are
written under reports/. No new dependencies or Solidity changes are required.

Verified implementation: **82 tests passed**, including all original regression
tests and four new live-workspace integration tests. TypeScript, ESLint,
repository formatting, and the frontend production build passed. The live Chrome
verifier passed the full separate-terminal/browser workflow, actual receipt
checks, reset, mobile layout, and zero uncaught page errors. SHA-256 comparisons
confirmed all 26 original contract, test, and fixture files remained unchanged.
