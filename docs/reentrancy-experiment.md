# Recorded reentrancy experiment visualization

This feature presents existing RE-BASE and RE-SECURE regression evidence prominently
below the live vault panels. It does not deploy contracts, send transactions, execute
the callback probe, or reset the classroom blockchain. Existing contract/regression
assertions remain unchanged.

## Presenting the experiment

Start the dashboard using the README instructions, then scroll to **The reentrancy
experiment** immediately below the live vault workspace.

1. Start with **Initial recorded snapshot**. This is the first captured recipient
   callback, after the first ETH transfer. It is not a pre-deposit funding snapshot.
   In the current report both vaults have 5 ETH backing at this moment. Baseline still
   exposes 1 ETH of callback-recipient credit; secured credit is already zero.
2. Select **Show recorded outcomes**. Baseline shows 5 ETH depositor credit with zero
   backing: a 5 ETH shortfall. The secured snapshot shows the recorded 5 ETH protected
   during the callback and its zero final balance after the victim-recovery step.
3. Open **Recorded metrics & recovery evidence** for callbacks, probe receipts, funding
   availability, and numeric recovery fields. Read the actual observed text: baseline
   recorded six callbacks and 6 ETH probe receipts; secure recorded one blocked nested
   call and victim recovery of 5 ETH in its narrative.
4. Explain that baseline sends ETH before reducing credit. CEI debits before transferring;
   ReentrancyGuard additionally blocks another guarded entry while a call is in progress.
5. Select **Reset visualization** to return both charts to the first recorded callback.
   It changes only the selected frame. Use **Reload experiment evidence** to reload the
   same source used by the general regression-results viewer.

All values describe separate test fixtures from the historical run identified on the
section, not the currently selected account or live dashboard contracts. Red denotes
an expected baseline security failure reproduced by a passing regression. Green denotes
mitigation supported by a passing, complete individual regression with a verified
recorded network. Test expectation PASS does not mean the baseline is safe. Failed,
unexecuted, or incomplete results are not given verified outcome colors.

## Actual evidence boundary

| Report field                                     | Interpretation                                                                                |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| RE-BASE.callbackCreditWei                        | Probe credit observed during the first callback, before unsafe baseline accounting clears it. |
| RE-BASE.callbackBackingWei                       | Backing after the first ETH transfer, inside that callback.                                   |
| RE-BASE.victimCreditWei                          | Depositor credit still recorded after the bounded callback sequence.                          |
| RE-BASE.vaultWei                                 | Remaining vault balance after that sequence.                                                  |
| RE-BASE.probeReceiptsWei                         | ETH received by the probe, including its own deposit; not an attacker EOA payout.             |
| RE-SECURE.callbackCreditWei / callbackBackingWei | Credit and backing observed during the secured callback.                                      |
| RE-SECURE.blocked                                | Number of nested calls recorded as blocked.                                                   |
| RE-SECURE.finalVaultWei                          | Final balance after the regression's victim-recovery step.                                    |
| Each result's observedBehavior / executedAt      | Actual observation narrative and scenario execution timestamp.                                |

Baseline shortfall is derived exactly as max(recorded depositor credit minus remaining
backing, zero). Zero backing against positive recorded credit establishes zero ETH
available for that credit. A positive balance alone is not presented as proof that a
withdrawal succeeds or that all other liabilities are covered.

The existing report does not export pre-experiment funding as a structured numeric
field, or a separate numeric secured depositor liability/recovered amount. These metrics
show **Not recorded**; secured numeric solvency is **NOT_VERIFIED**. Its observed narrative
still records successful recovery and is displayed verbatim with an observation label.
The view never copies baseline liability into the secure case, parses expected prose
into supposedly observed money, or interprets the secured final zero as theft.

If a future report explicitly supplies initialVaultWei or victimRecoveredWei, those
unsigned numeric fields can be displayed. Otherwise they remain absent. This feature
does not add measurements to or change existing regression behavior.

## Organization

- `utils/experimentResults.ts`: pure extraction, numeric validation, evidence sufficiency,
  supported outcome interpretation, and bounded bar ratios. Wei remains bigint.
- `hooks/useExperimentResults.ts`: synchronized frame/reset state and report-derived data.
- `components/ReentrancyExperiment.tsx`: provenance, controls, availability, composition.
- `components/ExperimentVaultPanel.tsx`: reusable version-parameterized measured view.
- `components/ExperimentComparison.tsx`: plain-English implications and source design.
- `styles/experiment.css`: restrained red/green outcomes, large labels, responsive layout.

App composes this feature and the existing SecurityResults with a single useSecurityReport
source. Fetching, validation, errors, and reload state are shared, without duplicated
report-loading logic. A new report generation resets the frame to its initial callback.
An unrelated overall report failure remains visible while individual result statuses
are retained. Missing results/required numeric fields produce unavailable/partial
states rather than a fabricated zero or successful mitigation.

## Verification

Run from the repository root:

```sh
npm run test:experiment
npm run typecheck
npm run lint
npm run build
npm run test:experiment:browser
```

Actual outcomes: five isolated extraction tests passed; strict root/frontend TypeScript,
ESLint, and the production build passed. Real installed Chrome verified the production
bundle with the actual generated report, initial/outcome/reset controls, red/green
interpretations, honest absent funding/secured-solvency metrics, and 390px mobile layout.
It also verified incomplete evidence, a missing scenario, a failed scenario, and an
unavailable report, with zero transaction submissions and no uncaught page errors.

The browser verifier owns only a temporary preview on port 4185. It blocks RPC access
and non-loopback requests; it neither stops nor restarts the classroom Ganache or Vite
servers. It uses browser-only response mutation fixtures for negative cases and never
edits generated report data. Screenshots are in reports/reentrancy-experiment.png and
reports/reentrancy-experiment-mobile.png. The preview/Chrome processes close afterward.

Unit tests use an explicitly labeled captured subset of the actual report in
`test/fixtures/reentrancy-report.json`. It is test input only, never published as current
dashboard evidence. This allows isolated unit checks without changing the live report
or depending on another test runner's transient incomplete output.

The full blockchain regression suite was not rerun for this presentation-only change;
its historical report is intentionally preserved. Five added pure tests will run alongside
it in future complete-suite runs. No smart contracts or existing regression assertions
were changed. This visualization is evidence navigation, not an exploit execution UI,
a pre-experiment funding measurement, exhaustive verification, or a production audit.

## Three-stage financial playback

The new **Reentrancy Vulnerability — Reproduction and Mitigation** section is mounted
immediately below the live vault panels, before the existing callback experiment and
security comparison. The existing callback viewer and all live controls remain intact.

Presentation steps:

1. Start with **Initial conditions**, the default frame. Both vaults use the same
   `callbackFixture` setup. Its source deposits 5 ETH for Alice and the probe runs with
   1 ETH, but the current JSON does not export a pre-callback snapshot. The financial
   cards explicitly show **Not recorded**, rather than claim a measured initial 6 ETH.
2. Select **Show Reentrancy Experiment Results**. The baseline turns red and displays
   **VULNERABILITY REPRODUCED**: zero vault backing, 5 ETH victim credit, zero recoverable
   backing, and a 5 ETH shortfall against that victim. The secure card turns green only
   when the individual evidence establishes mitigation. Its 5 ETH callback backing is
   labeled separately from its unexported pre-recovery financial snapshot.
3. Select **Show Victim Recovery**. Baseline displays failed recovery, 0 out of 5 ETH,
   0%, and 5 ETH still unpaid. Secure displays successful recovery and 5 ETH recovered
   from its actual observation, with its final vault balance of zero clearly labeled
   **after recovery**. Its original numeric entitlement and final victim credit were
   not exported; recovery percentage and unpaid balance remain unavailable.
4. Select **Reset Experiment** to restore initial conditions. Reloading the shared
   report also restores this frame. Playback works with Ganache disconnected and
   never sends a transaction or executes an exploit.

### Evidence and responsibilities

The isolated feature lives in `frontend/src/features/security/reentrancy/`:

- `components/ReentrancyDemo.tsx`: composition, report provenance and availability.
- `components/ExperimentVaultCard.tsx`: financial metrics, solvency, backing bars,
  per-scenario observations, original test filename, execution time and Solidity path.
- `components/ExperimentControls.tsx`: result, recovery and reset controls.
- `components/RecoveryComparison.tsx`: withdrawal outcomes and recovery visualization.
- `components/MitigationExplanation.tsx`: unsafe ordering, CEI, OpenZeppelin guard, and
  the distinction between reentrancy fixes and operational pause/limit controls.
- `hooks/useReentrancyDemo.ts`: three local view states, resetting on report replacement.
- `utils/extractExperimentEvidence.ts`: extraction with bigint validation, reusing the
  existing scenario verification rules. No baseline values are copied to secure, and
  RE-DEPOSIT remains a separate fixture with its own observation/status disclosure.
- `types.ts`, `reentrancy.css`, `index.ts`: model, scoped presentation, public export.

The source is the existing validated `useSecurityReport` result from
`frontend/public/security-report.json`. Structured measurements are used where present.
Secure recovered ETH is extracted only from the recognized **actual observedBehavior**
sentence, labeled as narrative evidence, and only for a verified individual result.
Changed/unrecognized wording remains unavailable. Expected behavior is never parsed.
Total obligations and unexported snapshot values are not inferred from unrelated fields.
The original callback viewer retains its existing numeric-field-only interpretation.

### Verification of the new section

```sh
npm run typecheck
npm run lint
npm run build
npm run test:experiment
node -r ts-node/register -e 'const Mocha=require("mocha");const m=new Mocha();m.addFile("test/integration/reentrancyDemo.test.ts");m.run(n=>process.exitCode=n?1:0)'
npx ts-node scripts/setup/verifyReentrancyDemo.ts
npx ts-node scripts/setup/verifyExperiment.ts
```

The new browser check owns only preview port 4186, blocks RPC and external requests,
uses browser-memory negative cases, and checks all three stages, reset/report reload,
missing/malformed reports, incomplete/missing/failed scenarios, and mobile overflow.
It saves `reports/reentrancy-financial-demo.png` and the corresponding mobile image.
The existing callback verifier uses port 4185. Both need installed Chrome (`CHROME_BIN`
can override its executable). Neither changes generated security evidence.

Validation for the added financial section: root/frontend TypeScript, ESLint, production
build, five existing extraction tests, five new financial-evidence tests, both Chrome
browser verifiers, and 26 existing deposit/withdrawal/administration tests passed.
Administrative checks covered authorization, pause/unpause, and withdrawal cap updates.
Those contract tests deployed fresh vaults on the already running local Ganache and
used an in-memory standard reporter; they did not update dashboard deployments or
replace the historical security report. Both browser verifiers recorded zero transaction
submissions and zero uncaught page errors. Checksum comparisons confirmed contracts, security
tests, fixtures and the frontend report unchanged. The workspace has no `.git` directory,
so Git diff review was unavailable; the minimal App integration and documentation changes
were compared against saved copies instead.
