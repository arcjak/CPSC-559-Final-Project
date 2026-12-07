# Live security regression demonstration

The presenter runs the existing complete suite in a terminal, then selects
**Refresh Experiment Results** in the financial reentrancy panel. The dashboard
has no command execution endpoint. It fetches the actual published report with
`cache: no-store`; playback and refresh send no blockchain transactions.

## Classroom commands

Use the installed project dependencies and Node 24.16.0 / npm 11.13.0.

Terminal 1 (interactive chain):

```sh
npm run chain:start
```

Terminal 2 (initialize a new classroom session, then launch the dashboard):

```sh
npm run reset
npm run dev
```

If an interactive session already exists, keep it running and omit `reset`.
Open http://127.0.0.1:5173 before running the next command.

Terminal 3:

```sh
npm run security:experiment
```

Wait for completion, then select **Refresh Experiment Results**. Select
**View Initial Conditions**, **Show Reentrancy Experiment Results**, and
**Show Victim Recovery**. **Reset Experiment** resets only playback. The
chronological observations disclosure shows the exported callback snapshot
followed by the final recovery observation for each independent fixture.

## Isolation and report dependencies

- `security:experiment` sets one internal mode before importing the existing
  runner. Node processes then use fixed loopback port **8546**. Hardhat,
  Ganache, and the Node service provider all use that same port. The browser
  and ordinary interactive commands retain **8545**. Chain/network identity
  remains 1337/5777 with deterministic development accounts and simulated ETH.
- Port 8546 must be free. The runner never attaches to an occupied port or
  resets its occupant. It closes its own chain in `finally`. Do not export
  `LOCAL_SECURITY_REGRESSION` in the interactive terminal.
- The unchanged runner compiles with the installed solc, starts Ganache,
  checks its identity, and executes the existing complete Mocha suite,
  including RE-BASE and RE-SECURE. Tests and fixtures are unchanged. Service
  integration tests publish metadata to their own temporary paths.
- The existing reporter atomically publishes `reports/latest-security.json`,
  `frontend/public/security-report.json`, and the report in an existing
  `frontend/dist`. It replaces old passing evidence before setup and retains
  failure/incomplete status. Do not run report commands concurrently because
  they share these destinations.
- `npm test` and `npm run security:report` retain their original port 8545
  behavior. Use `security:experiment` alongside an interactive session.
- Optional Slither inputs remain independent. Missing or stale static analysis
  is NOT_VERIFIED and does not become a successful analysis after dynamic tests.

## What the evidence supports

The baseline report records 6 callbacks, 6 ETH received by the bounded probe,
5 ETH victim credit, an empty final vault, and a reverted victim withdrawal.
Zero recoverable/recovered funds and a 5 ETH shortfall against that victim's
credit follow from the recorded empty backing. PASS means this expected
weakness was reproduced.

The secure report records 1 callback, 1 blocked nested call, zero participant
credit during the callback, and 5 ETH callback backing. Its actual observed
sentence records successful victim recovery of 5 ETH. The final vault has
zero ETH **after** that withdrawal; this does not represent lost victim funds.

Initial vault balance and initial victim deposit are not exported as measured
snapshots. The fixture source deposits 5 ETH for the victim and the test sends
1 ETH through the bounded probe, but those source constants are not substituted
for missing report measurements. Total outstanding obligations, secure
pre-recovery victim credit, secure recovery denominator, and numeric final
victim liability are also not exported. Their displays remain **Not recorded**.
The secure test asserts full backing before withdrawal and zero reconciled
credit afterward; the dashboard does not invent a numeric report field for it.
The victim's “recorded balance” is vault credit, not their external wallet balance.
The report exports the first callback snapshot only: no intermediate transaction
trace, per-callback balances, or synthetic timestamps are generated.

“Fresh execution” means the report started after this view opened. Otherwise it
is “Previously recorded evidence.” Refresh also indicates whether the run ID
changed. Freshness and verification status are independent; an old PASS never
becomes a new execution through refresh. Report timestamp, run ID, network
verification, and individual regression statuses remain visible.

## Verification

```sh
npm run typecheck
npm run build
npm run test:regression:browser
```

The browser verifier uses installed Chrome (`CHROME_BIN` overrides its path),
owns preview port **4187**, opens the existing report, runs the actual suite
on 8546 while the view is open, refreshes the published result, and checks the
changed run ID, freshness, financial playback, chronology, mobile layout, and
absence of browser transactions or page errors. It blocks browser RPC and
external requests. It does not deploy/reset the interactive vaults.

## Completion record

Verified December 6, 2026 (America/Los_Angeles). Fresh run
`955a783f-80c6-4fe4-a0dc-d48169f908ac` completed at 20:24 PST:
**78 tests passed**, **19 security scenarios PASS**, **0 FAIL**, and
**3 NOT_VERIFIED** broader properties. Optional static analysis remains
NOT_VERIFIED. TypeScript and the frontend production build passed. The browser
verifier passed against a genuinely new report generated while the page was
open, including refresh, chronology, recovery, unchanged-run notification,
mobile width, zero browser transactions, and zero page errors.

The interactive chain's block number, deployment metadata, both vault balances,
and all ten development accounts' credits in both vaults were compared before
and after execution and were identical. All three published report copies were
byte-identical. SHA-256 checks confirmed the existing vault contracts, test
contracts, security tests, fixtures, regression runner, and reporting scripts
were unchanged. The temporary chain and preview server closed after use.

Lint and formatting passed for changed code. Repository-wide `npm run lint`
reports an unused `LiveTransaction` import at line 24 of the untouched
`src/features/security/live-reentrancy.service.ts`; it was left outside this
feature's scope.

New files:

- `scripts/setup/run-isolated-regression.ts`
- `scripts/setup/verifyLocalRegression.ts`
- `frontend/src/features/security/reentrancy/components/RegressionRefresh.tsx`
- `frontend/src/features/security/reentrancy/components/RecordedChronology.tsx`
- `docs/live-security-regression.md`

Existing files minimally changed:

- `src/blockchain/local-network.ts`: one fixed internal isolation mode.
- `package.json`: regression and browser verification commands.
- `README.md`: entry point to the isolated workflow.
- `frontend/src/features/security/reentrancy/types.ts` and
  `utils/extractExperimentEvidence.ts`: expose already validated callback credit
  for the chronological viewer.
- Within that feature's `components/`: `ReentrancyDemo.tsx` integrates the new
  controls/viewer; `ExperimentControls.tsx` adds initial conditions;
  `ExperimentVaultCard.tsx` displays requested metric labels and regression
  status; `MitigationExplanation.tsx` clarifies pause and limit behavior.

Generated security reports and production assets were refreshed by the existing
pipeline. No smart contract, existing test/fixture, reporting schema, interactive
vault component, or existing regression implementation was changed.
