import { formatBalance } from "@lab/utils/currency";
import type { ExperimentResults } from "../utils/experimentResults";

export interface ExperimentComparisonProps {
  results: ExperimentResults;
}
export function ExperimentComparison({ results }: ExperimentComparisonProps) {
  const baseline = results.baseline;
  const secure = results.secure;
  return (
    <div className="experiment-explanation">
      <div>
        <h3>What the recorded experiment establishes</h3>
        <p>
          {baseline?.outcome === "failure" && baseline.shortfallWei !== null
            ? `The baseline has a ${formatBalance(baseline.shortfallWei)} shortfall against recorded depositor credit. A ledger entry cannot pay a withdrawal when the backing is gone.`
            : "The available baseline evidence does not establish a reproduced backing shortfall."}
        </p>
        <p>
          {secure?.outcome === "mitigated"
            ? `The secured regression recorded ${String(secure.metrics.blocked)} blocked nested call(s) and zero callback-recipient credit during the callback. Read its observed recovery result above.`
            : "The available secured evidence does not establish verified mitigation."}
        </p>
      </div>
      <div>
        <h3>Why ordering matters</h3>
        <p>
          <strong>Baseline:</strong> send ETH → recipient callback → update
          credit. The callback can reuse stale credit before the outer
          withdrawal updates it.
        </p>
        <p>
          <strong>Checks-effects-interactions:</strong> validate the request →
          reduce credit → send ETH. The callback sees credit that has already
          been debited.
        </p>
        <p>
          <strong>ReentrancyGuard:</strong> blocks another guarded deposit or
          withdrawal while the first guarded operation is still executing.
        </p>
      </div>
      <p className="experiment-scope">
        These controls are evaluated by a bounded local regression, not an
        exhaustive proof or production audit. A baseline test PASS means the
        expected weakness was reproduced. Red denotes the reproduced security
        failure; green denotes verified mitigation, not a live security
        guarantee.
      </p>
    </div>
  );
}
