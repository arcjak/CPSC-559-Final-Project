import type { SecurityReport } from "./security.types";

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
const text = (value: unknown): value is string => typeof value === "string";
const strings = (value: unknown): boolean =>
  Array.isArray(value) && value.every(text);
const status = (value: unknown): boolean =>
  typeof value === "string" && ["PASS", "FAIL", "NOT_VERIFIED"].includes(value);
const count = (value: unknown): boolean =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

/** Validate the generated report boundary before React consumes any displayed fields. */
export function parseSecurityReport(value: unknown): SecurityReport {
  const invalid = (): never => {
    throw new Error(
      "Security report is malformed. Regenerate it with npm run security:report.",
    );
  };
  if (
    !record(value) ||
    value.schemaVersion !== 1 ||
    !text(value.runId) ||
    !text(value.generatedAt) ||
    !Number.isFinite(Date.parse(value.generatedAt)) ||
    !status(value.executionStatus) ||
    !record(value.network) ||
    !text(value.network.rpcUrl) ||
    !status(value.network.status) ||
    !(value.network.chainId === null || count(value.network.chainId)) ||
    !(value.network.networkId === null || count(value.network.networkId)) ||
    !record(value.suiteTotals) ||
    !Object.values(value.suiteTotals).every(count) ||
    !["tests", "passed", "failed", "skipped", "failuresIncludingHooks"].every(
      (key) =>
        count(
          value.suiteTotals &&
            (value.suiteTotals as Record<string, unknown>)[key],
        ),
    ) ||
    !record(value.totals) ||
    !["PASS", "FAIL", "NOT_VERIFIED"].every((key) =>
      count((value.totals as Record<string, unknown>)[key]),
    ) ||
    !Array.isArray(value.results) ||
    !Array.isArray(value.improvements) ||
    !strings(value.limitations) ||
    !record(value.staticAnalysis) ||
    !status(value.staticAnalysis.status) ||
    !text(value.staticAnalysis.description) ||
    !Array.isArray(value.staticAnalysis.findings) ||
    !(value.runnerError === null || text(value.runnerError))
  )
    return invalid();
  const observed = { PASS: 0, FAIL: 0, NOT_VERIFIED: 0 };
  const ids = new Set<string>();
  for (const result of value.results) {
    if (
      !record(result) ||
      ![
        "id",
        "description",
        "category",
        "kind",
        "classification",
        "expectedBehavior",
        "observedBehavior",
        "implementationFile",
      ].every((key) => text(result[key])) ||
      !status(result.status) ||
      !record(result.evidence) ||
      !Object.values(result.evidence).every(text) ||
      !(result.executedAt === null || text(result.executedAt)) ||
      !(result.testFile === null || text(result.testFile)) ||
      typeof result.required !== "boolean"
    )
      return invalid();
    if (ids.has(String(result.id))) return invalid();
    ids.add(String(result.id));
    observed[result.status as keyof typeof observed]++;
  }
  for (const key of ["PASS", "FAIL", "NOT_VERIFIED"] as const)
    if (observed[key] !== value.totals[key]) return invalid();
  for (const improvement of value.improvements) {
    if (
      !record(improvement) ||
      !text(improvement.id) ||
      !text(improvement.description) ||
      !text(improvement.motivation) ||
      !strings(improvement.implementationFiles) ||
      !strings(improvement.scenarioIds) ||
      !status(improvement.status)
    )
      return invalid();
  }
  for (const finding of value.staticAnalysis.findings) {
    if (
      !record(finding) ||
      !["check", "impact", "confidence", "description"].every((key) =>
        text(finding[key]),
      )
    )
      return invalid();
  }
  return value as unknown as SecurityReport;
}
