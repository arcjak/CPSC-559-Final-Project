import { useState } from "react";
import type { VerificationStatus } from "@lab/features/security/security.types";
import type { SecurityReportSource } from "../hooks/useSecurityReport";
import { Button } from "../../../shared/components/Button";
import { StatusBadge } from "../../../shared/components/StatusBadge";

export function SecurityResults({ source }: { source: SecurityReportSource }) {
  const { report, loading, error, refresh } = source;
  const [filter, setFilter] = useState<VerificationStatus | "ALL">("ALL");
  return (
    <section className="panel" aria-labelledby="results-heading">
      <div className="section-heading">
        <div>
          <span className="eyebrow">Historical test executions</span>
          <h2 id="results-heading">Defensive regression results</h2>
          <p>Recorded evidence, independent of this session’s live balances.</p>
        </div>
        <Button
          variant="secondary"
          onClick={() => {
            void refresh();
          }}
          disabled={loading}
        >
          Reload results
        </Button>
      </div>
      {loading && <p role="status">Loading recorded report…</p>}
      {error && (
        <div role="alert" className="empty-state error">
          {error}
        </div>
      )}
      {report && (
        <>
          <div className="report-meta">
            <StatusBadge status={report.executionStatus} />
            <span>
              Recorded{" "}
              <time dateTime={report.generatedAt}>
                {new Date(report.generatedAt).toLocaleString()}
              </time>
            </span>
            <span>
              Chain {report.network.chainId ?? "unverified"} · Network{" "}
              {report.network.networkId ?? "unverified"}
            </span>
          </div>
          <p className="hint">
            Run {report.runId}. A baseline PASS means its expected weakness was
            reproduced, not that it is safe.
          </p>
          {report.runnerError && (
            <p role="alert" className="error">
              Recorded runner error: {report.runnerError}
            </p>
          )}
          <div className="report-totals">
            <div>
              <strong>
                {report.suiteTotals.passed}/{report.suiteTotals.tests}
              </strong>
              <span>full-suite tests passed</span>
            </div>
            <div>
              <strong>{report.suiteTotals.failuresIncludingHooks}</strong>
              <span>test / hook failures</span>
            </div>
            {(["PASS", "FAIL", "NOT_VERIFIED"] as const).map((status) => (
              <div key={status}>
                <strong>{report.totals[status]}</strong>
                <StatusBadge status={status} />
              </div>
            ))}
          </div>
          <div className="section-heading">
            <h3>Security scenarios</h3>
            <label className="filter">
              Show{" "}
              <select
                aria-label="Filter security results"
                value={filter}
                onChange={(event) => {
                  const value = event.target.value;
                  if (["ALL", "PASS", "FAIL", "NOT_VERIFIED"].includes(value))
                    setFilter(value as VerificationStatus | "ALL");
                }}
              >
                <option value="ALL">All statuses</option>
                <option>PASS</option>
                <option>FAIL</option>
                <option>NOT_VERIFIED</option>
              </select>
            </label>
          </div>
          <div className="scenario-list">
            {report.results
              .filter((result) => filter === "ALL" || result.status === filter)
              .map((result) => (
                <details key={result.id}>
                  <summary>
                    <span>
                      <span className="scenario-id">{result.id}</span>
                      {result.description}
                    </span>
                    <StatusBadge status={result.status} />
                  </summary>
                  <div className="scenario-body">
                    <p className="eyebrow">
                      {result.classification.replaceAll("_", " ")}
                    </p>
                    <dl>
                      <dt>Expected behavior</dt>
                      <dd>{result.expectedBehavior}</dd>
                      <dt>Observed behavior</dt>
                      <dd>{result.observedBehavior}</dd>
                    </dl>
                    {!!Object.keys(result.evidence).length && (
                      <dl className="evidence">
                        {Object.entries(result.evidence).map(([key, value]) => (
                          <div key={key}>
                            <dt>{key}</dt>
                            <dd>{value}</dd>
                          </div>
                        ))}
                      </dl>
                    )}
                    <p className="hint mono">{result.implementationFile}</p>
                    <p className="hint">
                      {result.executedAt
                        ? `Recorded ${new Date(result.executedAt).toLocaleString()}`
                        : "No execution recorded for this property."}
                    </p>
                  </div>
                </details>
              ))}
          </div>
          <details className="report-detail">
            <summary>Implemented improvements · recorded verification</summary>
            <ul>
              {report.improvements.map((improvement) => (
                <li key={improvement.id}>
                  <StatusBadge status={improvement.status} />{" "}
                  {improvement.description}
                </li>
              ))}
            </ul>
          </details>
          <details className="report-detail">
            <summary>
              Static analysis ·{" "}
              {report.staticAnalysis.status === "PASS"
                ? `${report.staticAnalysis.findings.length} recorded findings`
                : report.staticAnalysis.status}
            </summary>
            <p>{report.staticAnalysis.description}</p>
            {report.staticAnalysis.findings.map((finding, index) => (
              <div className="static-finding" key={`${finding.check}-${index}`}>
                <strong>
                  {finding.impact} · {finding.check}
                </strong>
                <pre>{finding.description}</pre>
              </div>
            ))}
          </details>
          <p className="risk-note">{report.limitations.join(" ")}</p>
        </>
      )}
    </section>
  );
}
