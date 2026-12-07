import { useState } from "react";
import type { SecurityReportSource } from "../../hooks/useSecurityReport";
import { Button } from "../../../../shared/components/Button";

export function RegressionRefresh({
  source,
  compact = false,
}: {
  source: SecurityReportSource;
  compact?: boolean;
}) {
  const [openedAt] = useState(() => Date.now());
  const [previousRun, setPreviousRun] = useState<string | null>(null);
  const [refreshed, setRefreshed] = useState(false);
  const report = source.report;
  const fresh = report && Date.parse(report.startedAt) >= openedAt;
  const changed = refreshed && report && previousRun !== report.runId;
  return (
    <div
      className={compact ? "regression-refresh compact" : "demo-recorded-label"}
      aria-label="Local regression workflow"
    >
      {!compact && (
        <p>
          Run <code>npm run security:experiment</code> in a terminal, then
          refresh here. The existing suite owns a temporary Ganache at
          127.0.0.1:8546; the interactive vaults stay on port 8545. Keep port
          8546 free and run one report command at a time.
        </p>
      )}
      <Button
        variant="secondary"
        disabled={source.loading}
        onClick={() => {
          setPreviousRun(report?.runId ?? null);
          setRefreshed(true);
          void source.refresh();
        }}
      >
        Refresh Experiment Results
      </Button>
      <p role="status">
        {source.loading
          ? "Loading report…"
          : !report
            ? "Regression evidence unavailable."
            : fresh
              ? "Fresh execution — started after this view opened."
              : "Previously recorded evidence — executed before this view opened."}
        {refreshed && !source.loading && report && (
          <> {changed ? "Loaded a different run." : "No new run found."}</>
        )}
      </p>
      {compact ? (
        <details className="regression-instructions">
          <summary>Run a fresh regression</summary>
          <p>
            Run <code>npm run security:experiment</code> in a terminal, then
            refresh here. Keep port 8546 free and run one report command at a
            time. Interactive vaults stay on port 8545.
          </p>
        </details>
      ) : (
        <p className="hint">
          Refresh fetches the published report; it does not execute the suite.
          Freshness describes execution time, independently of PASS or FAIL.
        </p>
      )}
    </div>
  );
}
