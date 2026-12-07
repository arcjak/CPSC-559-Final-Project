# Defensive security analysis

CPSC 559, Fall 2026 — Team 3: Daniel Lee and Gabriel Villaruel.
All dynamic verification uses the isolated Ganache lab at 127.0.0.1:8545, chain 1337,
network 5777, with simulated ETH. The contracts remain educational and unaudited.

## Evidence and status semantics

Run `npm run security:report` with port 8545 free. It compiles the project, starts its
own local chain, executes the **complete suite**, and publishes:

- `reports/latest-security.json`: machine-readable local result.
- `frontend/public/security-report.json`: identical generated data for a later frontend;
  no UI components are implemented.

The Phase 4 clean run had **65 passing tests**, no failed/skipped tests, and no hook
failures. Of these, 19 named security scenarios have assertion-backed observations.
Three additional catalog properties are explicitly NOT_VERIFIED. These are different
counts: the complete suite also includes normal functionality, infrastructure/services,
reporting semantics, currency, and callback-fixture boundary tests.

PASS means the scenario matched its stated expectation. For a baseline limitation,
PASS means its documented weakness was reproduced. It never means BaselineVault is safe.
FAIL means an unexpected mismatch, regardless of whether the scenario concerns the
baseline or secure vault. Missing/skipped scenarios or passes without observations
are NOT_VERIFIED. Deferred properties do not become implemented improvements.

`executionStatus` describes completion of the required regression scenarios and the
local suite, not a production audit. Broader unverified properties and all static
findings remain present even when executionStatus is PASS. Static-analysis PASS means
analysis executed successfully, not zero findings. Review that field's description.

A custom Mocha reporter consumes actual pass/fail/pending/hook events. Tests record
measured wei values and callbacks only after assertions succeed. Failures retain error
stacks and cannot be relabeled as expected baseline behavior. Runner initialization
writes an incomplete report before compiling; setup/compile/process failure produces
FAIL rather than preserving an old PASS. Each report includes run ID, timestamps,
actual local client/chain identity, scenario IDs/files, expectations, observations,
classifications, evidence, suite totals, and independent improvement statuses.

Failure handling was exercised using temporary deliberate assertion and setup-hook
failures. The command exited 1; JSON showed 18 security PASS, 1 FAIL, 3 NOT_VERIFIED,
one failed test plus one failed hook, and two unexpected failures. The RE-SECURE
scenario was classified as an unexpected failure, not silently accepted. The temporary
probes were removed before the final clean run. These were reporting checks, not
unresolved contract regressions. Unit tests also cover missing evidence and hook failures.

## Reentrancy and callback-time invariants

Property: credited liabilities should remain backed during execution, and untrusted
callbacks must not reuse stale credit or mutate deposits during withdrawal.

Baseline source review: `BaselineVault.withdraw` performs the external ETH call before
storing a cached remaining balance. The callback sees old credit; repeated calls can
spend the same credit, and outer assignments can overwrite callback changes.
Secure mitigation: debit before calling the recipient, require successful delivery,
and apply OpenZeppelin ReentrancyGuard to both deposit and withdrawal entry points.

Method: `test/security/reentrancy.test.ts` deploys `LocalCallbackProbe`, restricted to
chain 1337 and the exact compiled vault runtime bytecode. It accepts one operator run,
exactly 1 simulated ETH, and at most six withdrawal callbacks. It has no payout function,
external endpoint option, target-scanning logic, or reusable arbitrary-target runner.
The probe records credit/backing inside the first callback. A separate mode attempts
a one-wei nested deposit. A fixture-boundary test checks target, caller, amount, and reuse
restrictions. Both vaults receive the same 5 ETH victim credit and 1 ETH probe deposit.

Observed results:

- RE-BASE: six callbacks; the first callback saw 1 ETH probe credit but only 5 ETH
  backing against 6 ETH total liabilities. The probe received 6 ETH. Final backing
  was zero while the victim still had 5 ETH recorded credit; victim recovery reverted.
  This is an expected baseline limitation.
- RE-SECURE: one callback and one blocked nested withdrawal; the callback saw zero
  probe credit and 5 ETH backing for the victim's 5 ETH. The probe received only its
  own 1 ETH; the victim recovered all 5 ETH, ending with zero liabilities/backing.
- RE-DEPOSIT: one nested deposit was blocked, the probe retained its 1 ETH, and its
  recorded credit stayed zero. Victim backing stayed 5 ETH.

Limits: these tests exercise bounded callbacks and combined defenses. They do not
prove all callback programs, separate every defense's contribution, or model arbitrary
cross-contract/composability schedules. Exhaustive/formal verification is NOT_VERIFIED.

## Administrative access and availability

Property: only the current owner may change controls; ownership must not grant access
to another user's ETH. Baseline has no owner/admin interface, rather than an insecure
copy of SecureVault's administration. The secure vault uses OpenZeppelin Ownable.

Method: `test/security/accessControl.test.ts` checks static revert reasons and mined
status-0 transactions for outsider pause/unpause/limit changes, then compares settings
and backing. It transfers ownership, checks emitted addresses, rejects the former
owner, and exercises new-owner controls. It also attempts an owner withdrawal without
credit and deliberately renounces ownership while paused.

Observed: AC-DENY rejected all three unauthorized operations with controls unchanged;
AC-TRANSFER accepted the new owner's controls and rejected the old owner; AC-CREDIT
kept the user's 100 wei backed despite the owner's failed withdrawal. AC-RENOUNCE
confirmed an administrative tradeoff: owner became zero while paused, leaving the
100 wei user's withdrawal and unpause unavailable. This behavior is recorded as a
verified availability risk, not a repaired feature.

Limits: no multisig, timelock, lost-key recovery, compromised-owner protection, or safe
renounce policy is implemented. Owner trust remains essential.

## Input, balance, and failed-transfer validation

Property: reject zero operations, individual over-withdrawals, and failed delivery
without losing ledger credit. Both implementations perform basic input/balance checks;
the secure vault additionally applies CEI and guards. Validation is a shared property,
not an improvement claimed exclusively for SecureVault.

Method: `test/security/validation.test.ts` uses both IVault implementations, matches
encoded revert reasons, sends mined failures, and checks account totals against actual
RPC balances. `RejectingVaultReceiver` rejects ETH to exercise transaction rollback.

Observed: VA-DEPOSIT added no credit/ETH for zero; VA-WITHDRAW preserved 100 wei;
VA-CREDIT rejected 2 wei against 1 wei caller credit even with 101 wei overall;
VA-DELIVERY restored each rejecting recipient's 100 wei credit and backing.
Limits: no exhaustive fuzzing, forced-ETH policy validation, or nonstandard external
funding scenarios. The forced-ETH property remains NOT_VERIFIED.

## Emergency pause and recovery

Property: emergency pause stops deposits/withdrawals while preserving credit and views;
authorized unpause restores ordinary operations. Baseline has no emergency stop.
SecureVault applies Pausable modifiers to both money-changing operations.

Method: `test/security/emergencyPause.test.ts` checks both mined paused failures,
view/accounting consistency, emitted events, subsequent deposits/full withdrawals,
and repeated invalid state transitions.

Observed: PA-ENFORCE retained 100 wei backing after both paused operations reverted;
PA-RESUME accepted a new 50 wei deposit and full 150 wei withdrawal after unpause,
with exact events and zero final credit/backing. PA-STATE rejected repeated invalid
transitions and returned to an active state after a valid pause/unpause cycle.
Limits: owner inaction or renunciation can prevent recovery. Pausing deliberately
suspends legitimate user access; it does not automatically remediate an incident.

## Withdrawal cap policy

Property: positive configurable per-transaction caps, exact boundary enforcement,
and explicit events. Baseline has no cap; SecureVault validates configuration and
checks each withdrawal against its cap and caller credit.

Method: `test/security/withdrawalLimit.test.ts` checks cap-plus-one via a mined revert,
exact-cap success, constructor/update zero rejection, authorized paused-state updates,
and multiple individually capped withdrawals.

Observed: LI-BOUND rejected 101 wei against a 100 wei cap, then accepted 100 wei;
LI-CONFIG rejected zero limits and emitted a 100-to-200 wei update while paused;
LI-SPLIT accepted two 100 wei withdrawals (200 wei aggregate) under a 100 wei cap.
Limits: it is not a rate limiter, daily allowance, or protection against repeated
transactions/owner misuse. Splitting increases gas costs for legitimate users.

## Cross-implementation legitimate behavior

`test/integration/vaultComparison.test.ts` runs the same multi-user deposits and
partial/full withdrawals through IVault. CO-NORMAL reconciled 3.5 ETH backing after
partial withdrawal and zero final credit/backing in both versions. CO-CONTROLS checked
that the baseline ABI has no owner/pause/limit controls and that a baseline withdrawal
remained available while the secured peer was paused with 100 wei credit intact.
The existing 32 Phase 1–2 tests and 10 Phase 3 tests remain operational. No unrelated
DeFi features or frontend components were added.

## Static analysis: completed with findings

Slither **0.11.4** installed in a temporary Python 3.9 virtual environment without
changing the project's npm dependencies. The analysis reused local Hardhat build info,
without deploying or connecting to a public chain. Command:

```sh
VIRTUAL_ENV=/tmp/metoken-slither-venv \
SLITHER_BIN=/tmp/metoken-slither-venv/bin/slither npm run security:static
```

For another machine, install `slither-analyzer==0.11.4` in a local virtual environment, activate it, and
run `npm run security:static`, then `npm run security:report`. The optional executable
can be selected with SLITHER_BIN. Analysis target stays this repository. The temporary
installation is not bundled; it must be recreated if /tmp is cleared. Exact installed
Python package versions were exported to `reports/slither-requirements.txt`.

Actual result: **17 contracts, 100 detectors, 15 detector records**; Slither returned
255 with JSON success=true, indicating findings rather than compilation failure.
The wrapper retains that exit code, version, timestamp, and contract/build-configuration
fingerprint in `reports/slither-context.json`. Full output is `reports/slither.json`.
Report generation includes findings only when the source fingerprint still matches;
missing/failed/stale analysis becomes NOT_VERIFIED. The wrapper's exit 0 records a
completed analysis, not a zero-finding policy. Duplicate compilation-unit records can
overlap; these are not 15 independent exploitable vulnerabilities.

| Detector                | Count | Impact        | Review                                                                                                                       |
| ----------------------- | ----- | ------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| reentrancy-eth          | 1     | High          | BaselineVault stale accounting; expected and dynamically reproduced. Retained intentionally for education.                   |
| reentrancy-benign       | 2     | Low           | Callback probe writes its blocked counter after attempted nested calls; test-only bounded instrumentation.                   |
| reentrancy-events       | 1     | Low           | Baseline emits withdrawal after external interaction; expected baseline ordering concern.                                    |
| pragma                  | 2     | Informational | Project's exact pragma and dependency range differ; compiler remains pinned to 0.8.21.                                       |
| solc-version            | 4     | Informational | Compiler/range known-bug warnings retained. Applicability and compiler upgrade were not investigated in this phase.          |
| low-level-calls         | 2     | Informational | ETH sends in both vaults. Secure CEI/guard/success checks and failed-delivery tests address selected risks; warning remains. |
| too-many-digits         | 1     | Informational | Probe's exact runtime-bytecode hash constraint; fixture-only code generation.                                                |
| unindexed-event-address | 2     | Informational | OpenZeppelin Pausable event parameters; dependency implementation retained.                                                  |

No high reentrancy finding named SecureVault in this run. This observation does not
prove absence of vulnerabilities. Static warnings and administrative limitations are
not erased by passing regressions. The compiler advisories remain review work.

## Remaining unverified properties

NV-EXHAUSTIVE: arbitrary callbacks, schedules, and formal proofs.
NV-FORCED: forced ETH and unexpected external funding policy.
NV-PRODUCTION: independent production audit, governance, and economic security.

No claim of production readiness, complete exploit coverage, external target support,
or reproduction of a selected recent historical incident is made. Reports are snapshots;
regenerate after changes, and consult timestamps/network identity before using them.

Phase 5 note: three browser report-schema checks bring the current full-suite count to 68. See PROJECT_STATUS.md for current results. These historical Phase 4 observations
are retained; the frontend does not invent or automatically rerun security scenarios.
