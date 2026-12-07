import type { SecurityReportSource } from "../../hooks/useSecurityReport";
import { useReentrancyDemo } from "../hooks/useReentrancyDemo";
import { ExperimentControls } from "./ExperimentControls";
import { ExperimentVaultCard } from "./ExperimentVaultCard";
import { RecoveryComparison } from "./RecoveryComparison";
import { MitigationExplanation } from "./MitigationExplanation";
import { RegressionRefresh } from "./RegressionRefresh";
import { RecordedChronology } from "./RecordedChronology";
import "../../styles/experiment.css";
import "../reentrancy.css";

export function ReentrancyDemo({ source }: { source: SecurityReportSource }) {
  const { evidence, stage, select } = useReentrancyDemo(source);
  return (
    <section
      className="panel reentrancy-experiment financial-demo"
      aria-labelledby="reentrancy-demo-heading"
      aria-busy={source.loading}
    >
      <h2 id="reentrancy-demo-heading">
        Reentrancy Vulnerability — Reproduction and Mitigation
      </h2>
      <p className="experiment-intro">
        This controlled security experiment compares the financial accounting
        behavior of the vulnerable and secured vaults under identical test
        conditions.
      </p>
      <p className="demo-recorded-label">
        Recorded regression experiment — independent of current live vault
        balances.
      </p>
      <RegressionRefresh source={source} />
      {source.loading && <p role="status">Loading recorded evidence…</p>}
      {source.error && (
        <p role="alert" className="experiment-unavailable">
          Experiment unavailable. {source.error}
        </p>
      )}
      <ExperimentControls
        stage={stage}
        select={select}
        disabled={source.loading || !evidence}
      />
      {source.report && evidence && (
        <>
          <p className="hint">
            Generated{" "}
            <time dateTime={source.report.generatedAt}>
              {new Date(source.report.generatedAt).toLocaleString()}
            </time>{" "}
            · Report {source.report.executionStatus} · Network verification{" "}
            {source.report.network.status} · Run {source.report.runId}
          </p>
          {source.report.executionStatus !== "PASS" && (
            <p role="alert" className="experiment-unavailable">
              This report is not a clean verification run. Individual test
              evidence retains its recorded status.
            </p>
          )}
          <p role="status" className="experiment-stage">
            {stage === "initial"
              ? "Initial conditions — both fixtures use the same funding setup in test/fixtures/securityFixture.ts. The report does not export its numeric starting snapshot; absent values remain Not recorded."
              : stage === "results"
                ? "Recorded results — baseline lost backing; secure recovery is documented separately from its final vault balance."
                : "Victim recovery — recorded withdrawal outcomes, recovered funds, and remaining liabilities."}
          </p>
          <div className="experiment-grid">
            {evidence.vaults.map((vault) => (
              <ExperimentVaultCard
                key={vault.version}
                vault={vault}
                stage={stage}
              />
            ))}
          </div>
          {stage === "recovery" && (
            <RecoveryComparison vaults={evidence.vaults} />
          )}
          <RecordedChronology vaults={evidence.vaults} />
          <p className="experiment-data-note">
            Not recorded means unavailable evidence, never zero. Total
            obligations, secure pre-recovery liability, initial funding, and
            initial deposits are not exported by the current report. Playback
            changes this view only; it sends no transactions.
          </p>
          <details className="demo-source">
            <summary>
              RE-DEPOSIT · nested deposit evidence ·{" "}
              {evidence.nestedDeposit?.status ?? "Unavailable"}
            </summary>
            {evidence.nestedDeposit ? (
              <>
                <p>{evidence.nestedDeposit.observedBehavior}</p>
                <p>
                  Separate fixture: its backing is not substituted for RE-SECURE
                  measurements.
                </p>
                <p>
                  Source:{" "}
                  <code>
                    {evidence.nestedDeposit.testFile ?? "Not recorded"}
                  </code>
                </p>
                <p>
                  Executed:{" "}
                  {evidence.nestedDeposit.executedAt ?? "Not recorded"}
                </p>
              </>
            ) : (
              <p>Nested-deposit regression result not recorded.</p>
            )}
          </details>
        </>
      )}
      <MitigationExplanation />
    </section>
  );
}
