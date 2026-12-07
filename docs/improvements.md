# Implemented improvements and evidence

These controls were implemented in Phase 2 and independently exercised in Phase 4.
Status PASS means the named regression expectations were verified, not a production
audit. Machine statuses are computed from actual scenario results in
`reports/latest-security.json`; missing/failing prerequisites cannot count as completed.
The Phase 4 clean run contains 65 passing tests, 19 measured security scenarios, and three
explicitly unverified broader properties. See security-analysis.md for methodology.

## IMP-CEI — callback-safe accounting and entry-point guards

Description: SecureVault debits credit before sending ETH and guards both deposit and
withdrawal with ReentrancyGuard. Motivation: baseline external-call ordering exposes
stale credit and can overwrite callback mutations.

Source: `contracts/vault/SecureVault.sol`.
Evidence: RE-SECURE and RE-DEPOSIT in `test/security/reentrancy.test.ts`; bounded local
probe in `contracts/test/LocalCallbackProbe.sol`. Secure callback observed zero probe
credit, blocked nested withdrawal/deposit, and retained 5 ETH victim backing. Victim
recovery succeeded. RE-BASE separately reproduced baseline insolvency.

Current status: **PASS — implemented and verified for these callback scenarios.**
Exhaustive callback/formal verification remains NOT_VERIFIED.

## IMP-OWNER — current-owner controls without privileged withdrawals

Description: Ownable restricts pause/unpause and cap changes to the current owner;
withdrawals remain tied to caller credit. Motivation: keep outsiders from changing
availability and prevent administrator access to depositor funds.

Source: `contracts/vault/SecureVault.sol` and installed OpenZeppelin Ownable.
Evidence: AC-DENY, AC-TRANSFER, and AC-CREDIT in `test/security/accessControl.test.ts`.
Outsider operations reverted, new-owner controls worked after transfer, former owner
was rejected, and an owner with no credit could not withdraw 100 wei held for a user.

Current status: **PASS — implemented and verified.**
AC-RENOUNCE additionally confirms the unrepaired availability risk of renouncing while
paused. Recovery, multisig, timelocks, and compromised-owner protection are not completed.

## IMP-PAUSE — explicit emergency stop and restart

Description: apply pause checks to both money-changing entry points and preserve view
access and ledger credit. Motivation: allow owner incident response with explicit events.

Source: `contracts/vault/SecureVault.sol` and installed OpenZeppelin Pausable.
Evidence: PA-ENFORCE, PA-RESUME, PA-STATE in `test/security/emergencyPause.test.ts`.
Paused operations reverted with 100 wei credit/backing intact; a subsequent 50 wei
deposit and full 150 wei withdrawal succeeded after unpause, with matching events.

Current status: **PASS — implemented and verified.**
Pause deliberately suspends legitimate access and does not guarantee owner recovery.

## IMP-LIMIT — positive per-transaction withdrawal bound

Description: owner-configurable positive cap with a previous/new-limit event.
Motivation: bound individual withdrawals and make policy changes visible.

Source: `contracts/vault/SecureVault.sol`.
Evidence: LI-BOUND, LI-CONFIG, LI-SPLIT in `test/security/withdrawalLimit.test.ts`.
101 wei was rejected under a 100 wei cap; exact-cap withdrawal succeeded. Zero
configuration was rejected, and authorized paused-state updates emitted correct values.
Two compliant 100 wei withdrawals were allowed, documenting aggregate-policy limits.

Current status: **PASS — implemented and verified as a transaction bound.**
Daily limits, aggregate rate limiting, and extra governance controls are not implemented.

## IMP-VALIDATION — shared input checks and failed-delivery rollback

Description: both vaults reject zero operations and insufficient caller balances and
require successful delivery. Motivation: preserve ordinary depositor accounting. These
checks are shared protections, not a claimed exclusive advantage of SecureVault.

Sources: `contracts/interfaces/IVault.sol`, `contracts/vault/BaselineVault.sol`, and
`contracts/vault/SecureVault.sol`.
Evidence: VA-DEPOSIT, VA-WITHDRAW, VA-CREDIT, VA-DELIVERY in
`test/security/validation.test.ts`, plus CO-NORMAL in
`test/integration/vaultComparison.test.ts`. Mined invalid operations preserved credit;
failed recipients retained backing; identical legitimate flows reconciled balances.

Current status: **PASS — implemented and verified for normal/selected invalid flows.**
Forced ETH, fuzzing, and economic invariants outside this vault model remain unverified.

## Evidence infrastructure and remaining work

The Mocha reporter, security service, scenario registry, and reporting scripts compute
statuses rather than hardcoding PASS. `test/integration/securityReporting.test.ts`
checks missing evidence, actual-status normalization, and hook-failure handling.
Temporary deliberate assertion/hook failures were also executed through the complete
report command: it exited nonzero and retained FAIL. Those probes were removed, then
the clean full suite regenerated the report.

Slither 0.11.4 completed with 15 detector records, including the intentional high-impact
baseline reentrancy finding. Findings are retained and reviewed in security-analysis.md.
Known compiler advisories were not remediated or declared inapplicable. Production
auditing, exhaustive proofs, forced-ETH policy, historical exploit research, and frontend
components are not marked completed by this document.

Phase 5 note: three browser report-schema checks bring the current full-suite count to 68. See PROJECT_STATUS.md for current results. These historical Phase 4 observations
are retained; the frontend does not invent or automatically rerun security scenarios.
