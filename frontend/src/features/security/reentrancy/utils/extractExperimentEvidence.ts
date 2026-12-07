import type { SecurityReport } from "../../../../../../src/features/security/security.types";
import { ethToWei } from "../../../../../../src/utils/currency";
import { extractExperimentResults } from "../../utils/experimentResults";
import type { DemoEvidence, FinancialSnapshot, VaultEvidence } from "../types";

function wei(value: string | undefined): bigint | null {
  if (!value || value.length > 78 || !/^\d+$/.test(value)) return null;
  const parsed = BigInt(value);
  return parsed < 1n << 256n ? parsed : null;
}
function snapshot(
  evidence: Record<string, string>,
  prefix: "initial" | "outcome",
): FinancialSnapshot {
  return {
    vault: wei(evidence[`${prefix}VaultWei`]),
    victimCredit: wei(evidence[`${prefix}VictimCreditWei`]),
    recoverable: wei(evidence[`${prefix}VictimRecoverableWei`]),
    participantDeposit: wei(evidence.participantDepositWei),
    obligations: wei(evidence[`${prefix}ObligationsWei`]),
    shortfall: null,
  };
}
function shortfall(state: FinancialSnapshot): void {
  if (state.vault !== null && state.obligations !== null)
    state.shortfall =
      state.obligations > state.vault ? state.obligations - state.vault : 0n;
}

/** Missing snapshots stay absent. Never substitute expectedBehavior or another fixture. */
export function extractExperimentEvidence(
  report: SecurityReport,
): DemoEvidence {
  const records = extractExperimentResults(report);
  const vaults = (["baseline", "secure"] as const).map(
    (version): VaultEvidence => {
      const record = records[version];
      const result = record?.result ?? null;
      const evidence = result?.evidence ?? {};
      const initial = snapshot(evidence, "initial");
      const outcome = snapshot(evidence, "outcome");
      if (version === "baseline" && record) {
        outcome.vault = record.metrics.finalVaultWei;
        outcome.victimCredit = record.metrics.victimCreditWei;
        outcome.recoverable = record.recoverableWei;
        // Only this depositor's outstanding credit is exported, not total liabilities.
        outcome.shortfall = record.shortfallWei;
      }
      shortfall(initial);
      shortfall(outcome);
      const verified = record !== null && record.outcome !== "unverified";
      let recovered = wei(evidence.victimRecoveredWei);
      let recoverySource: VaultEvidence["recoverySource"] =
        recovered === null ? null : "numeric";
      if (
        recovered === null &&
        verified &&
        version === "baseline" &&
        record?.recoverableWei === 0n
      ) {
        recovered = 0n;
        recoverySource = "empty vault";
      }
      // This is an actual observed measurement, not expected prose. Recognize only
      // the existing reporter sentence; changed/unrecognized wording remains unavailable.
      if (recovered === null && verified && version === "secure") {
        const match =
          /^Secure callback saw 0 wei credit; \d+ nested call was blocked and victim recovered ((?:0|[1-9]\d*)(?:\.\d{1,18})?) ETH\.$/.exec(
            result?.observedBehavior ?? "",
          );
        if (match?.[1] && match[1].length <= 78) {
          const parsed = ethToWei(match[1]);
          if (parsed < 1n << 256n) {
            recovered = parsed;
            recoverySource = "observed narrative";
          }
        }
      }
      return {
        version,
        result,
        verified,
        initial,
        outcome,
        recovered,
        recoverySource,
        recoveryTarget:
          wei(evidence.victimRecoveryTargetWei) ??
          (version === "baseline" ? outcome.victimCredit : null),
        finalVault: record?.metrics.finalVaultWei ?? null,
        callbackBacking: record?.metrics.callbackBackingWei ?? null,
        callbackCredit: record?.metrics.callbackCreditWei ?? null,
      };
    },
  );
  return {
    vaults,
    nestedDeposit:
      report.results.find(
        (entry) => entry.id === "RE-DEPOSIT" && entry.category === "reentrancy",
      ) ?? null,
  };
}
