import assert from "node:assert/strict";
import {
  buildSecurityReport,
  type ReportInput,
} from "../../src/features/security/security.service";
import { parseSecurityReport } from "../../src/features/security/security.report";

function report() {
  const input: ReportInput = {
    runId: "schema-check-only",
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
      description: "Schema unit input, not an analysis run.",
      findings: [],
    },
  };
  return buildSecurityReport(input);
}

describe("Browser report JSON boundary", () => {
  it("preserves unverified statuses and exact totals without adding invented observations", () => {
    const expected = report();
    const actual = parseSecurityReport(
      JSON.parse(JSON.stringify(expected)) as unknown,
    );
    assert.deepEqual(actual, expected);
    assert.equal(actual.totals.PASS, 0);
    assert.ok(
      actual.results.every((result) => result.status === "NOT_VERIFIED"),
    );
  });
  it("rejects malformed network values and incomplete generated data", () => {
    assert.throws(() => parseSecurityReport({}), /malformed/);
    const value = report();
    assert.throws(
      () =>
        parseSecurityReport({
          ...value,
          network: { ...value.network, chainId: {} },
        }),
      /malformed/,
    );
  });
  it("rejects inconsistent totals, duplicate scenarios, and nonstring verification statuses", () => {
    const value = report();
    assert.throws(
      () =>
        parseSecurityReport({
          ...value,
          totals: { ...value.totals, PASS: 999 },
        }),
      /malformed/,
    );
    assert.throws(
      () =>
        parseSecurityReport({
          ...value,
          results: [...value.results, value.results[0]],
        }),
      /malformed/,
    );
    assert.throws(
      () => parseSecurityReport({ ...value, executionStatus: ["PASS"] }),
      /malformed/,
    );
  });
});
