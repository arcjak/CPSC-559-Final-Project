import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import {
  improvementDefinitions,
  securityScenarios,
} from "./security.scenarios";
import type {
  SecurityNetwork,
  SecurityObservation,
  SecurityReport,
  SecurityTestResult,
  StaticAnalysis,
  TestOutcome,
} from "./security.types";

export const reportPath = resolve(
  __dirname,
  "../../../reports/latest-security.json",
);
export const frontendReportPath = resolve(
  __dirname,
  "../../../frontend/public/security-report.json",
);
export const securityObservations = new Map<string, SecurityObservation>();
export function recordObservation(
  id: string,
  observation: SecurityObservation,
): void {
  securityObservations.set(id, observation);
}

/** Fingerprint analysis inputs, so stale Slither results cannot describe new contracts. */
export function contractFingerprint(): string {
  const root = resolve(__dirname, "../../..");
  const files: string[] = [];
  function visit(directory: string): void {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) visit(path);
      else if (entry.name.endsWith(".sol")) files.push(path);
    }
  }
  visit(join(root, "contracts"));
  files.push(join(root, "hardhat.config.ts"), join(root, "package-lock.json"));
  const hash = createHash("sha256");
  for (const file of files.sort())
    hash.update(relative(root, file)).update(readFileSync(file));
  return hash.digest("hex");
}

export function readStaticAnalysis(): StaticAnalysis {
  try {
    const raw: unknown = JSON.parse(
      readFileSync(resolve("reports/slither.json"), "utf8"),
    );
    const context: unknown = JSON.parse(
      readFileSync(resolve("reports/slither-context.json"), "utf8"),
    );
    if (
      !isRecord(raw) ||
      raw.success !== true ||
      !isRecord(raw.results) ||
      !Array.isArray(raw.results.detectors) ||
      !isRecord(context) ||
      context.contractFingerprint !== contractFingerprint()
    )
      throw new Error("Missing or stale analysis context");
    const findings = raw.results.detectors.map((entry: unknown) => {
      if (
        !isRecord(entry) ||
        typeof entry.check !== "string" ||
        typeof entry.impact !== "string" ||
        typeof entry.confidence !== "string" ||
        typeof entry.description !== "string"
      )
        throw new Error("Invalid finding");
      return {
        check: entry.check,
        impact: entry.impact,
        confidence: entry.confidence,
        description: entry.description,
      };
    });
    return {
      status: "PASS",
      description: `Static analysis completed; ${findings.length} findings retained. PASS denotes execution, not absence of vulnerabilities.`,
      findings,
      toolVersion:
        typeof context.toolVersion === "string"
          ? context.toolVersion
          : undefined,
      executedAt:
        typeof context.executedAt === "string" ? context.executedAt : undefined,
      exitCode:
        typeof context.exitCode === "number" ? context.exitCode : undefined,
    };
  } catch {
    return {
      status: "NOT_VERIFIED",
      description:
        "No successful, source-matched Slither artifact is available. Static analysis is not completed for these inputs.",
      findings: [],
    };
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
export interface ReportInput {
  runId: string;
  startedAt: string;
  network: SecurityNetwork;
  outcomes: TestOutcome[];
  observations: ReadonlyMap<string, SecurityObservation>;
  failuresIncludingHooks: number;
  staticAnalysis: StaticAnalysis;
}

export function buildSecurityReport(input: ReportInput): SecurityReport {
  const results: SecurityTestResult[] = securityScenarios.map((scenario) => {
    const matching = input.outcomes.filter((outcome) =>
      outcome.title.includes(`[${scenario.id}]`),
    );
    const outcome =
      matching.find((entry) => entry.status === "FAIL") ?? matching.at(-1);
    const observation = input.observations.get(scenario.id);
    const status =
      outcome?.status === "FAIL"
        ? "FAIL"
        : outcome?.status === "PASS" && observation
          ? "PASS"
          : "NOT_VERIFIED";
    const classification =
      status === "FAIL"
        ? "unexpected_implementation_failure"
        : status === "NOT_VERIFIED"
          ? "unverified_property"
          : scenario.kind === "baseline_limitation"
            ? "expected_baseline_limitation"
            : scenario.kind === "secure_behavior"
              ? "verified_secure_behavior"
              : scenario.kind === "administrative_tradeoff"
                ? "verified_administrative_tradeoff"
                : "verified_shared_behavior";
    return {
      ...scenario,
      status,
      classification,
      observedBehavior:
        status === "FAIL"
          ? (outcome?.error ?? "Test failed.")
          : (observation?.observedBehavior ??
            "No completed observation was recorded; property is not verified."),
      evidence: observation?.evidence ?? {},
      executedAt: outcome?.executedAt ?? null,
      testFile: outcome?.file ?? null,
    };
  });
  const totals = { PASS: 0, FAIL: 0, NOT_VERIFIED: 0 };
  for (const result of results) totals[result.status]++;
  const failed = input.outcomes.filter((outcome) => outcome.status === "FAIL");
  const suiteTotals = {
    tests: input.outcomes.filter((entry) => !entry.title.startsWith("HOOK:"))
      .length,
    passed: input.outcomes.filter((entry) => entry.status === "PASS").length,
    failed: failed.filter((entry) => !entry.title.startsWith("HOOK:")).length,
    skipped: input.outcomes.filter((entry) => entry.status === "NOT_VERIFIED")
      .length,
    failuresIncludingHooks: input.failuresIncludingHooks,
  };
  const executionStatus =
    input.failuresIncludingHooks > 0 || failed.length > 0 || totals.FAIL > 0
      ? "FAIL"
      : input.network.status !== "PASS" ||
          results.some((result) => result.required && result.status !== "PASS")
        ? "NOT_VERIFIED"
        : "PASS";
  return {
    schemaVersion: 1,
    runId: input.runId,
    startedAt: input.startedAt,
    generatedAt: new Date().toISOString(),
    executionStatus,
    runnerError: null,
    network: input.network,
    suiteTotals,
    totals,
    results,
    unexpectedFailures: failed,
    improvements: improvementDefinitions.map((improvement) => {
      const statuses = improvement.scenarioIds.map(
        (id) =>
          results.find((result) => result.id === id)?.status ?? "NOT_VERIFIED",
      );
      return {
        ...improvement,
        status: statuses.includes("FAIL")
          ? "FAIL"
          : statuses.every((status) => status === "PASS")
            ? "PASS"
            : "NOT_VERIFIED",
      };
    }),
    staticAnalysis: input.staticAnalysis,
    limitations: [
      "PASS means the regression matched its stated expectation, not that either vault is production-safe.",
      "Expected baseline weaknesses and administrative availability tradeoffs are separate from unexpected failures.",
      "Bounded callbacks and finite scenarios are not exhaustive verification or an independent audit.",
    ],
  };
}

export function writeSecurityReport(report: SecurityReport): void {
  const destinations = [reportPath, frontendReportPath];
  const builtDirectory = resolve(__dirname, "../../../frontend/dist");
  if (existsSync(join(builtDirectory, "index.html")))
    destinations.push(join(builtDirectory, "security-report.json"));
  for (const path of destinations) {
    mkdirSync(dirname(path), { recursive: true });
    const temporary = `${path}.${process.pid}.tmp`;
    writeFileSync(temporary, `${JSON.stringify(report, null, 2)}\n`);
    renameSync(temporary, path);
  }
}
