import type { SecurityReportSource } from "../../hooks/useSecurityReport";
import { useReentrancyDemo } from "../hooks/useReentrancyDemo";
import { ExperimentControls } from "./ExperimentControls";
import { RegressionRefresh } from "./RegressionRefresh";
import { amount } from "./ExperimentVaultCard";
import "../../styles/experiment.css";
import "../reentrancy.css";

export function SecurityDemonstration({
  source,
}: {
  source: SecurityReportSource;
}) {
  const { evidence, stage, select } = useReentrancyDemo(source);
  return (
    <section
      className="panel security-demonstration"
      aria-labelledby="security-demo-heading"
      aria-busy={source.loading}
    >
      <div className="section-heading">
        <div>
          <h2 id="security-demo-heading">Security demonstration</h2>
          <p>Recorded regression evidence · separate from your live vaults</p>
        </div>
      </div>
      <RegressionRefresh source={source} compact />
      {source.error && (
        <p role="alert" className="error">
          {source.error}
        </p>
      )}
      {source.report && source.report.executionStatus !== "PASS" && (
        <p role="alert" className="error">
          Report {source.report.executionStatus}. Individual observations retain
          their recorded status.
        </p>
      )}
      <ExperimentControls
        stage={stage}
        select={select}
        disabled={source.loading || !evidence}
      />
      {evidence && stage === "initial" && (
        <p className="hint">
          Initial balance snapshots were not exported. View experiment results
          for measured outcomes; complete evidence and limitations are in
          Verification.
        </p>
      )}
      {evidence && stage !== "initial" && (
        <div className="experiment-grid">
          {evidence.vaults.map((vault) => {
            const baseline = vault.version === "baseline";
            const metrics: [string, bigint | null][] = baseline
              ? [
                  ["Actual vault funds", vault.outcome.vault],
                  ["Victim’s recorded credit", vault.outcome.victimCredit],
                  ["Victim’s recoverable funds", vault.outcome.recoverable],
                  ["Shortfall against victim credit", vault.outcome.shortfall],
                ]
              : [
                  ["Vault backing at first callback", vault.callbackBacking],
                  ["Vault funds after victim recovery", vault.finalVault],
                ];
            if (stage === "recovery" && vault.verified)
              metrics.push(["Victim funds recovered", vault.recovered]);
            return (
              <article
                key={vault.version}
                className={`experiment-vault ${vault.verified ? (baseline ? "failure" : "mitigated") : "unverified"}`}
                aria-label={`${baseline ? "Baseline" : "Secure"} regression outcome`}
              >
                <h3>{baseline ? "Baseline vault" : "Secure vault"}</h3>
                <p className="experiment-outcome">
                  {!vault.verified
                    ? "Outcome unverified"
                    : baseline
                      ? "Victim backing depleted"
                      : "Nested withdrawal blocked"}
                </p>
                <dl className="experiment-metrics">
                  {metrics
                    .filter(([, value]) => value !== null)
                    .map(([label, value]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{amount(value)}</dd>
                      </div>
                    ))}
                </dl>
                <p className="hint">
                  {!vault.verified
                    ? "See Verification for missing or failed evidence."
                    : baseline
                      ? "Victim withdrawal reverted; recorded credit remains unpaid."
                      : vault.recovered !== null &&
                          vault.recoverySource === "observed narrative"
                        ? `The recorded observation confirms ${amount(vault.recovered)} recovered by the victim. Final vault funds are measured after repayment.`
                        : "Callback backing and final vault funds are separate measurement points. See Verification for recovery evidence."}
                </p>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
