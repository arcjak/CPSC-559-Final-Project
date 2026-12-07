import assert from "node:assert/strict";
import {
  buildSecurityReport,
  type ReportInput,
} from "../../src/features/security/security.service";

describe("Security reporting failure semantics", () => {
  function input(): ReportInput {
    return {
      runId: "report-unit-check",
      startedAt: new Date().toISOString(),
      network: {
        rpcUrl: "http://127.0.0.1:8545",
        chainId: 1337,
        networkId: 5777,
        clientVersion: "Ganache",
        status: "PASS",
      },
      outcomes: [],
      observations: new Map(),
      failuresIncludingHooks: 0,
      staticAnalysis: {
        status: "NOT_VERIFIED",
        description: "Unit test input, not an analysis execution.",
        findings: [],
      },
    };
  }
  it("keeps missing observations NOT_VERIFIED rather than generating PASS", () => {
    const data = input();
    data.outcomes.push({
      title: "[RE-SECURE] illustrative passed test without evidence",
      file: "unit-input",
      status: "PASS",
      error: null,
      executedAt: new Date().toISOString(),
    });
    const report = buildSecurityReport(data);
    assert.equal(
      report.results.find((result) => result.id === "RE-SECURE")?.status,
      "NOT_VERIFIED",
    );
    assert.equal(report.executionStatus, "NOT_VERIFIED");
    assert.ok(
      report.improvements.every(
        (improvement) => improvement.status === "NOT_VERIFIED",
      ),
    );
  });
  it("records failing baseline assertions as unexpected failures rather than expected limitations", () => {
    const data = input();
    data.outcomes.push({
      title: "[RE-BASE] illustrative failure",
      file: "unit-input",
      status: "FAIL",
      error: "AssertionError: measured value differed",
      executedAt: new Date().toISOString(),
    });
    data.failuresIncludingHooks = 1;
    const report = buildSecurityReport(data);
    assert.equal(report.executionStatus, "FAIL");
    assert.equal(report.totals.FAIL, 1);
    assert.equal(
      report.results.find((result) => result.id === "RE-BASE")?.classification,
      "unexpected_implementation_failure",
    );
    assert.equal(report.unexpectedFailures.length, 1);
  });
  it("retains hook failures and leaves unexecuted scenarios NOT_VERIFIED", () => {
    const data = input();
    data.outcomes.push({
      title: "HOOK: beforeEach setup failed",
      file: "unit-input",
      status: "FAIL",
      error: "Local setup error",
      executedAt: new Date().toISOString(),
    });
    data.failuresIncludingHooks = 1;
    const report = buildSecurityReport(data);
    assert.equal(report.executionStatus, "FAIL");
    assert.equal(report.suiteTotals.tests, 0);
    assert.equal(report.suiteTotals.failuresIncludingHooks, 1);
    assert.ok(
      report.results.every((result) => result.status === "NOT_VERIFIED"),
    );
  });
});
