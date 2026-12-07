import type {
  SecurityReport,
  SecurityTestResult,
} from "../../../../../src/features/security/security.types";

export type ExperimentPhase = "callback" | "outcome";
export type ExperimentVersion = "baseline" | "secure";
export interface ExperimentMetrics {
  callbacks: bigint | null;
  blocked: bigint | null;
  callbackCreditWei: bigint | null;
  callbackBackingWei: bigint | null;
  probeReceiptsWei: bigint | null;
  victimCreditWei: bigint | null;
  finalVaultWei: bigint | null;
  initialVaultWei: bigint | null;
  recoveredWei: bigint | null;
}
export interface ExperimentRecord {
  version: ExperimentVersion;
  result: SecurityTestResult;
  metrics: ExperimentMetrics;
  missingEvidence: string[];
  outcome: "failure" | "mitigated" | "unverified";
  shortfallWei: bigint | null;
  recoverableWei: bigint | null;
}
export interface ExperimentResults {
  baseline: ExperimentRecord | null;
  secure: ExperimentRecord | null;
}

function unsigned(value: string | undefined): bigint | null {
  if (
    typeof value !== "string" ||
    !value ||
    value.length > 78 ||
    !/^\d+$/.test(value)
  )
    return null;
  const parsed = BigInt(value);
  return parsed <= (1n << 256n) - 1n ? parsed : null;
}
function extract(
  report: SecurityReport,
  version: ExperimentVersion,
): ExperimentRecord | null {
  const id = version === "baseline" ? "RE-BASE" : "RE-SECURE";
  const result = report.results.find(
    (entry) => entry.id === id && entry.category === "reentrancy",
  );
  if (!result) return null;
  const evidence = result.evidence;
  const metrics: ExperimentMetrics = {
    callbacks: unsigned(evidence.callbacks),
    blocked: unsigned(evidence.blocked),
    callbackCreditWei: unsigned(evidence.callbackCreditWei),
    callbackBackingWei: unsigned(evidence.callbackBackingWei),
    probeReceiptsWei: unsigned(evidence.probeReceiptsWei),
    victimCreditWei: unsigned(evidence.victimCreditWei),
    finalVaultWei: unsigned(
      version === "baseline" ? evidence.vaultWei : evidence.finalVaultWei,
    ),
    initialVaultWei: unsigned(evidence.initialVaultWei),
    recoveredWei: unsigned(evidence.victimRecoveredWei),
  };
  const required: (keyof ExperimentMetrics)[] =
    version === "baseline"
      ? [
          "callbacks",
          "callbackCreditWei",
          "callbackBackingWei",
          "probeReceiptsWei",
          "victimCreditWei",
          "finalVaultWei",
        ]
      : [
          "callbacks",
          "blocked",
          "callbackCreditWei",
          "callbackBackingWei",
          "finalVaultWei",
        ];
  const missingEvidence = required.filter((key) => metrics[key] === null);
  // Only the baseline exports the final liability needed for this numeric comparison.
  const shortfallWei =
    metrics.victimCreditWei !== null && metrics.finalVaultWei !== null
      ? metrics.victimCreditWei > metrics.finalVaultWei
        ? metrics.victimCreditWei - metrics.finalVaultWei
        : 0n
      : null;
  // Zero backing establishes zero recoverability; a positive balance alone cannot prove payout.
  const recoverableWei =
    version === "baseline" &&
    metrics.finalVaultWei === 0n &&
    metrics.victimCreditWei !== null &&
    metrics.victimCreditWei > 0n
      ? 0n
      : null;
  const verified =
    result.status === "PASS" &&
    report.network.status === "PASS" &&
    result.executedAt !== null &&
    Number.isFinite(Date.parse(result.executedAt)) &&
    !missingEvidence.length;
  const outcome =
    verified &&
    version === "baseline" &&
    result.classification === "expected_baseline_limitation" &&
    shortfallWei !== null &&
    shortfallWei > 0n &&
    metrics.callbacks !== null &&
    metrics.callbacks > 1n
      ? "failure"
      : verified &&
          version === "secure" &&
          result.classification === "verified_secure_behavior" &&
          metrics.callbackCreditWei === 0n &&
          metrics.blocked !== null &&
          metrics.blocked > 0n &&
          metrics.callbacks !== null &&
          metrics.callbacks > 0n
        ? "mitigated"
        : "unverified";
  return {
    version,
    result,
    metrics,
    missingEvidence,
    outcome,
    shortfallWei,
    recoverableWei,
  };
}
export function extractExperimentResults(
  report: SecurityReport,
): ExperimentResults {
  return {
    baseline: extract(report, "baseline"),
    secure: extract(report, "secure"),
  };
}

/** A bounded display ratio only; ETH/wei values themselves remain bigint. */
export function barPercent(value: bigint, maximum: bigint): number {
  if (maximum <= 0n) return 0;
  const bounded = value > maximum ? maximum : value < 0n ? 0n : value;
  return Number((bounded * 10_000n) / maximum) / 100;
}
