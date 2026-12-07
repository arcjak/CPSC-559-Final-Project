import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseSecurityReport } from "../../src/features/security/security.report";
import { extractExperimentEvidence } from "../../frontend/src/features/security/reentrancy/utils/extractExperimentEvidence";

function actualReport() {
  return parseSecurityReport(
    JSON.parse(
      readFileSync("test/fixtures/reentrancy-report.json", "utf8"),
    ) as unknown,
  );
}
describe("Financial reentrancy playback evidence", () => {
  it("keeps absent initial snapshots and secure pre-recovery metrics unavailable", () => {
    const evidence = extractExperimentEvidence(actualReport());
    for (const vault of evidence.vaults) {
      assert.ok(Object.values(vault.initial).every((value) => value === null));
    }
    const secure = evidence.vaults[1]!;
    assert.equal(secure.outcome.vault, null);
    assert.equal(secure.outcome.victimCredit, null);
    assert.equal(secure.outcome.shortfall, null);
    assert.equal(secure.finalVault, 0n);
    assert.equal(secure.callbackBacking, 5n * 10n ** 18n);
  });
  it("uses baseline recorded credit and empty backing without inventing total obligations", () => {
    const baseline = extractExperimentEvidence(actualReport()).vaults[0]!;
    assert.equal(baseline.outcome.vault, 0n);
    assert.equal(baseline.outcome.victimCredit, 5n * 10n ** 18n);
    assert.equal(baseline.outcome.shortfall, 5n * 10n ** 18n);
    assert.equal(baseline.outcome.obligations, null);
    assert.equal(baseline.recovered, 0n);
    assert.equal(baseline.recoveryTarget, baseline.outcome.victimCredit);
  });
  it("labels secure recovery from the observed narrative without inventing a percentage denominator", () => {
    const secure = extractExperimentEvidence(actualReport()).vaults[1]!;
    assert.equal(secure.recovered, 5n * 10n ** 18n);
    assert.equal(secure.recoverySource, "observed narrative");
    assert.equal(secure.recoveryTarget, null);
  });
  it("never parses expected prose or unrecognized observed wording into recovery metrics", () => {
    const report = actualReport();
    const result = report.results.find((entry) => entry.id === "RE-SECURE")!;
    result.observedBehavior = "No numeric recovery recorded.";
    assert.equal(extractExperimentEvidence(report).vaults[1]!.recovered, null);
    result.observedBehavior =
      "Secure callback saw 0 wei credit; 1 nested call was blocked and victim recovered 9999999999999999999999999999999999999999999999999999999999999999999999999999999 ETH.";
    assert.equal(extractExperimentEvidence(report).vaults[1]!.recovered, null);
  });
  it("keeps missing, failed, and unexecuted scenarios unverified", () => {
    const report = actualReport();
    const result = report.results.find((entry) => entry.id === "RE-SECURE")!;
    result.status = "FAIL";
    assert.equal(extractExperimentEvidence(report).vaults[1]!.verified, false);
    assert.equal(extractExperimentEvidence(report).vaults[1]!.recovered, null);
    result.status = "PASS";
    result.executedAt = null;
    assert.equal(extractExperimentEvidence(report).vaults[1]!.recovered, null);
    report.results = [];
    const missing = extractExperimentEvidence(report);
    assert.ok(
      missing.vaults.every((vault) => vault.result === null && !vault.verified),
    );
    assert.equal(missing.nestedDeposit, null);
  });
});
