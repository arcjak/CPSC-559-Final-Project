import { formatBalance } from "@lab/utils/currency";
import {
  barPercent,
  type ExperimentPhase,
  type ExperimentRecord,
  type ExperimentVersion,
} from "../utils/experimentResults";

export interface ExperimentVaultPanelProps {
  version: ExperimentVersion;
  record: ExperimentRecord | null;
  phase: ExperimentPhase;
}
function amount(value: bigint | null): string {
  return value === null ? "Not recorded" : formatBalance(value);
}
function EvidenceBar({
  label,
  value,
  maximum,
}: {
  label: string;
  value: bigint | null;
  maximum: bigint;
}) {
  return (
    <div className="experiment-bar-row">
      <div>
        <span>{label}</span>
        <strong>{amount(value)}</strong>
      </div>
      <div
        className={`experiment-bar ${value === null ? "unknown" : ""}`}
        role="img"
        aria-label={`${label}: ${amount(value)}`}
      >
        {value !== null && (
          <span style={{ width: `${barPercent(value, maximum)}%` }} />
        )}
      </div>
    </div>
  );
}
export function ExperimentVaultPanel({
  version,
  record,
  phase,
}: ExperimentVaultPanelProps) {
  const title = version === "baseline" ? "Baseline vault" : "Secure vault";
  if (!record)
    return (
      <article
        className="experiment-vault unverified"
        aria-label={`${title} experiment`}
        data-outcome="unverified"
      >
        <h3>{title}</h3>
        <p className="experiment-unavailable" role="status">
          {version === "baseline" ? "RE-BASE" : "RE-SECURE"} result unavailable.
          No outcome can be visualized.
        </p>
      </article>
    );
  const { metrics, result, outcome } = record;
  const maximum = [
    metrics.callbackBackingWei ?? 0n,
    metrics.callbackCreditWei ?? 0n,
    metrics.victimCreditWei ?? 0n,
    metrics.finalVaultWei ?? 0n,
  ].reduce((largest, value) => (value > largest ? value : largest), 0n);
  const label =
    outcome === "failure"
      ? "Security failure reproduced"
      : outcome === "mitigated"
        ? "Mitigation verified in this regression"
        : "Outcome not verified from this evidence";
  return (
    <article
      className={`experiment-vault ${outcome}`}
      aria-label={`${title} experiment`}
      data-outcome={outcome}
    >
      <div className="experiment-card-heading">
        <div>
          <span className="eyebrow">{result.id} · recorded regression</span>
          <h3>{title}</h3>
        </div>
        <span className="experiment-test-status">
          Test expectation: {result.status}
        </span>
      </div>
      <p className="experiment-outcome">{label}</p>
      {record.missingEvidence.length > 0 && (
        <p className="experiment-unavailable" role="status">
          Incomplete evidence: {record.missingEvidence.join(", ")}. Missing
          values are not treated as zero.
        </p>
      )}
      {result.status !== "PASS" && (
        <p className="experiment-unavailable">
          This result did not pass. No successful protection or baseline
          reproduction is assumed.
        </p>
      )}
      <div
        className="experiment-snapshot"
        data-testid={`experiment-${version}-snapshot`}
      >
        <span className="eyebrow">
          {phase === "callback"
            ? "Initial recorded snapshot: first callback"
            : "Recorded outcome snapshot"}
        </span>
        {phase === "callback" ? (
          <>
            <EvidenceBar
              label="Vault backing during callback"
              value={metrics.callbackBackingWei}
              maximum={maximum}
            />
            <EvidenceBar
              label="Callback recipient’s recorded credit"
              value={metrics.callbackCreditWei}
              maximum={maximum}
            />
          </>
        ) : version === "baseline" ? (
          <>
            <EvidenceBar
              label="Depositor credit still recorded"
              value={metrics.victimCreditWei}
              maximum={maximum}
            />
            <EvidenceBar
              label="Remaining vault backing"
              value={metrics.finalVaultWei}
              maximum={maximum}
            />
          </>
        ) : (
          <>
            <EvidenceBar
              label="Backing protected during callback"
              value={metrics.callbackBackingWei}
              maximum={maximum}
            />
            <EvidenceBar
              label="Final vault balance after recovery step"
              value={metrics.finalVaultWei}
              maximum={maximum}
            />
          </>
        )}
      </div>
      <details className="experiment-details">
        <summary>Recorded metrics &amp; recovery evidence</summary>
        <dl className="experiment-metrics">
          <div>
            <dt>Initial vault funding</dt>
            <dd data-testid={`experiment-${version}-funding`}>
              {amount(metrics.initialVaultWei)}
            </dd>
          </div>
          <div>
            <dt>Recorded depositor credit at outcome</dt>
            <dd>{amount(metrics.victimCreditWei)}</dd>
          </div>
          <div>
            <dt>
              {version === "baseline"
                ? "Remaining financial backing"
                : "Final balance after recovery step"}
            </dt>
            <dd data-testid={`experiment-${version}-backing`}>
              {amount(metrics.finalVaultWei)}
            </dd>
          </div>
          <div>
            <dt>
              {version === "baseline"
                ? "Funds recoverable from empty vault"
                : "Recovered amount, numeric field"}
            </dt>
            <dd>
              {amount(
                version === "baseline"
                  ? record.recoverableWei
                  : metrics.recoveredWei,
              )}
            </dd>
          </div>
          <div>
            <dt>Recorded callbacks</dt>
            <dd>
              {metrics.callbacks === null
                ? "Not recorded"
                : String(metrics.callbacks)}
            </dd>
          </div>
          <div>
            <dt>
              {version === "baseline"
                ? "Probe receipts (includes its deposit)"
                : "Blocked nested calls"}
            </dt>
            <dd>
              {version === "baseline"
                ? amount(metrics.probeReceiptsWei)
                : metrics.blocked === null
                  ? "Not recorded"
                  : String(metrics.blocked)}
            </dd>
          </div>
        </dl>
      </details>
      <p className="experiment-solvency">
        <strong>Numeric solvency check: </strong>
        {version === "baseline" && record.shortfallWei !== null
          ? record.shortfallWei > 0n
            ? `Insolvent for the recorded depositor: ${formatBalance(record.shortfallWei)} shortfall.`
            : "No shortfall against this depositor’s recorded credit; other liabilities are not measured here."
          : "NOT_VERIFIED — final depositor liability is not exported as a numeric field."}
      </p>
      {version === "secure" && (
        <p className="experiment-timing">
          The secured regression measures final balance after its recovery step.
          Zero here must not be interpreted as stolen funds. Recovery evidence
          is in the actual observation below.
        </p>
      )}
      <div className="experiment-observation">
        <span className="eyebrow">Actual observed behavior</span>
        <p>Recorded observation: {result.observedBehavior}</p>
      </div>
      <p className="hint">
        Scenario execution:{" "}
        {result.executedAt
          ? new Date(result.executedAt).toLocaleString()
          : "Not executed"}
      </p>
    </article>
  );
}
