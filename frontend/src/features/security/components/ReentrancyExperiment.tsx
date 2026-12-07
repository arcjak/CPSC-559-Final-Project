import type { SecurityReportSource } from "../hooks/useSecurityReport";
import { useExperimentResults } from "../hooks/useExperimentResults";
import { Button } from "../../../shared/components/Button";
import { StatusBadge } from "../../../shared/components/StatusBadge";
import { ExperimentVaultPanel } from "./ExperimentVaultPanel";
import { ExperimentComparison } from "./ExperimentComparison";
import "../styles/experiment.css";

export interface ReentrancyExperimentProps {
  source: SecurityReportSource;
}
export function ReentrancyExperiment({ source }: ReentrancyExperimentProps) {
  const { results, phase, setPhase, reset } = useExperimentResults(source);
  return (
    <section
      className="panel reentrancy-experiment"
      aria-labelledby="experiment-heading"
      aria-busy={source.loading}
    >
      <div className="section-heading">
        <div>
          <span className="eyebrow">
            Historical regression evidence · visualization only
          </span>
          <h2 id="experiment-heading">The reentrancy experiment</h2>
          <p className="experiment-intro">
            Compare the recorded callback and outcome snapshots. These are
            separate test vaults, not the live vault balances above.
          </p>
        </div>
        <Button
          variant="secondary"
          disabled={source.loading}
          onClick={() => {
            reset();
            void source.refresh();
          }}
        >
          Reload experiment evidence
        </Button>
      </div>
      {source.loading && (
        <p role="status">Loading recorded experiment evidence…</p>
      )}
      {source.error && (
        <p className="experiment-unavailable" role="alert">
          Experiment unavailable. {source.error}
        </p>
      )}
      {source.report && results && (
        <>
          <div className="experiment-provenance">
            <StatusBadge status={source.report.executionStatus} />
            <span>Report execution</span>
            <time dateTime={source.report.generatedAt}>
              {new Date(source.report.generatedAt).toLocaleString()}
            </time>
            <span>
              Recorded chain {source.report.network.chainId ?? "not verified"} /
              network {source.report.network.networkId ?? "not verified"}
            </span>
          </div>
          <p className="hint mono">Run {source.report.runId}</p>
          {source.report.executionStatus !== "PASS" && (
            <p className="experiment-unavailable" role="alert">
              The overall report is {source.report.executionStatus}. Individual
              results below retain their recorded status; this is not a clean
              verification run.
            </p>
          )}
          <div
            className="experiment-controls"
            aria-label="Experiment visualization controls"
          >
            <Button
              variant={phase === "callback" ? "primary" : "secondary"}
              aria-pressed={phase === "callback"}
              onClick={() => setPhase("callback")}
            >
              Initial recorded snapshot
            </Button>
            <Button
              variant={phase === "outcome" ? "primary" : "secondary"}
              aria-pressed={phase === "outcome"}
              onClick={() => setPhase("outcome")}
            >
              Show recorded outcomes
            </Button>
            <Button variant="secondary" onClick={reset}>
              Reset visualization
            </Button>
          </div>
          <p className="experiment-stage" role="status">
            {phase === "callback"
              ? "First captured recipient callback — after the first ETH transfer, not a pre-deposit funding snapshot."
              : "Recorded outcomes — baseline after the bounded callbacks; secure balance after the victim-recovery step."}
          </p>
          <div className="experiment-grid">
            <ExperimentVaultPanel
              version="baseline"
              record={results.baseline}
              phase={phase}
            />
            <ExperimentVaultPanel
              version="secure"
              record={results.secure}
              phase={phase}
            />
          </div>
          <p className="experiment-data-note">
            Funding and recovery totals appear only when explicitly exported.
            “Not recorded” is missing evidence, never zero. Snapshot/reset
            buttons only change this view; they send no transactions, rerun no
            tests, and reset no blockchain state.
          </p>
          <ExperimentComparison results={results} />
        </>
      )}
    </section>
  );
}
