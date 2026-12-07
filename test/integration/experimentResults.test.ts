import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseSecurityReport } from "../../src/features/security/security.report";
import {
  extractExperimentResults,
  barPercent,
} from "../../frontend/src/features/security/utils/experimentResults";

function actualReport() {
  const value: unknown = JSON.parse(
    readFileSync("test/fixtures/reentrancy-report.json", "utf8"),
  );
  return parseSecurityReport(value);
}
describe("Recorded experiment evidence extraction", () => {
  it("uses actual exported values and distinguishes baseline insolvency from verified mitigation", () => {
    const report = actualReport();
    const data = extractExperimentResults(report);
    assert.ok(data.baseline && data.secure);
    assert.equal(data.baseline.outcome, "failure");
    assert.equal(data.secure.outcome, "mitigated");
    assert.equal(
      data.baseline.metrics.finalVaultWei,
      BigInt(data.baseline.result.evidence.vaultWei!),
    );
    assert.equal(
      data.baseline.shortfallWei,
      data.baseline.metrics.victimCreditWei,
    );
    assert.equal(data.baseline.recoverableWei, 0n);
  });
  it("does not invent setup/recovery values or treat a secure post-recovery zero as insolvency", () => {
    const data = extractExperimentResults(actualReport());
    assert.ok(data.baseline && data.secure);
    assert.equal(data.baseline.metrics.initialVaultWei, null);
    assert.equal(data.secure.metrics.initialVaultWei, null);
    assert.equal(data.secure.metrics.finalVaultWei, 0n);
    assert.equal(data.secure.metrics.victimCreditWei, null);
    assert.equal(data.secure.metrics.recoveredWei, null);
    assert.equal(data.secure.shortfallWei, null);
    assert.equal(data.secure.recoverableWei, null);
  });
  it("leaves missing results/evidence unavailable and rejects malformed or oversized numeric fields", () => {
    const report = actualReport();
    report.results = report.results.filter((entry) => entry.id !== "RE-SECURE");
    assert.equal(extractExperimentResults(report).secure, null);
    const baseline = report.results.find((entry) => entry.id === "RE-BASE");
    assert.ok(baseline);
    for (const value of ["", "-1", "1.5", "1e18", "NaN", "9".repeat(79)]) {
      baseline.evidence.victimCreditWei = value;
      const result = extractExperimentResults(report).baseline;
      assert.ok(result);
      assert.equal(result.metrics.victimCreditWei, null);
      assert.equal(result.outcome, "unverified");
      assert.equal(result.shortfallWei, null);
    }
  });
  it("never upgrades failed, unexecuted, or unverified-network results to a successful visualization", () => {
    const report = actualReport();
    const secure = report.results.find((entry) => entry.id === "RE-SECURE");
    assert.ok(secure);
    for (const status of ["FAIL", "NOT_VERIFIED"] as const) {
      secure.status = status;
      assert.equal(
        extractExperimentResults(report).secure?.outcome,
        "unverified",
      );
    }
    secure.status = "PASS";
    secure.executedAt = null;
    assert.equal(
      extractExperimentResults(report).secure?.outcome,
      "unverified",
    );
    secure.executedAt = report.generatedAt;
    report.network.status = "NOT_VERIFIED";
    assert.equal(
      extractExperimentResults(report).secure?.outcome,
      "unverified",
    );
  });
  it("computes bounded display percentages without converting wei into unsafe numbers", () => {
    const huge = 1n << 255n;
    assert.equal(barPercent(huge, huge), 100);
    assert.equal(barPercent(huge / 2n, huge), 50);
    assert.equal(barPercent(huge, 0n), 0);
    assert.equal(barPercent(huge * 2n, huge), 100);
  });
});
