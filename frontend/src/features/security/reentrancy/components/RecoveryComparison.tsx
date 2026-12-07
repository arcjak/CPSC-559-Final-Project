import { barPercent } from "../../utils/experimentResults";
import type { VaultEvidence } from "../types";
import { amount } from "./ExperimentVaultCard";

export function RecoveryComparison({ vaults }: { vaults: VaultEvidence[] }) {
  return (
    <div className="demo-recovery" aria-label="Victim recovery comparison">
      <h3>Victim Recovery Comparison</h3>
      <div className="experiment-grid">
        {vaults.map((vault) => {
          const recovered = vault.verified ? vault.recovered : null;
          const target = vault.verified ? vault.recoveryTarget : null;
          const percent =
            recovered !== null &&
            target !== null &&
            target > 0n &&
            recovered <= target
              ? barPercent(recovered, target)
              : null;
          return (
            <div
              key={vault.version}
              className={`experiment-vault ${vault.verified ? (vault.version === "baseline" ? "failure" : "mitigated") : "unverified"}`}
            >
              <h4>
                {vault.version === "baseline"
                  ? "Baseline victim recovery"
                  : "Secure victim recovery"}
              </h4>
              <p>
                Victim withdrawal:{" "}
                {vault.verified &&
                vault.version === "baseline" &&
                vault.result?.observedBehavior.endsWith(
                  "victim recovery reverted.",
                )
                  ? "Failed"
                  : vault.verified &&
                      vault.version === "secure" &&
                      vault.recoverySource === "observed narrative"
                    ? "Successful"
                    : "Not recorded"}
              </p>
              <p className="demo-recovery-value">
                {amount(recovered)} <span>out of {amount(target)}</span>
              </p>
              <p>
                {percent === null
                  ? "Recovery percentage: Unavailable"
                  : `${percent}% recovered`}
              </p>
              <div
                className={`experiment-bar ${percent === null ? "unknown" : ""}`}
                role="img"
                aria-label={`${vault.version} victim recovery: ${percent === null ? "percentage unavailable" : `${percent}%`}`}
              >
                {percent !== null && <span style={{ width: `${percent}%` }} />}
              </div>
              <p>
                Outstanding unpaid balance:{" "}
                {vault.version === "baseline" && vault.verified
                  ? amount(vault.outcome.victimCredit)
                  : "Not recorded"}
              </p>
              <p>
                Final status:{" "}
                {vault.verified && vault.version === "baseline"
                  ? "Insolvent"
                  : vault.verified &&
                      vault.recoverySource === "observed narrative"
                    ? "Funds successfully recovered"
                    : "Unavailable"}
              </p>
              <p className="hint">
                {vault.recoverySource === "observed narrative"
                  ? "Recovered amount comes from the actual recorded observation. Original victim entitlement is not exported numerically; no percentage is assumed."
                  : vault.recoverySource === "empty vault"
                    ? "Zero backing against positive victim credit establishes zero recoverable funds."
                    : "Only verified, recorded recovery evidence is displayed."}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
