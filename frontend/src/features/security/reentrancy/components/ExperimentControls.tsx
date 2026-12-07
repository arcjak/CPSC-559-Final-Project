import { Button } from "../../../../shared/components/Button";
import type { DemoStage } from "../types";

export function ExperimentControls({
  stage,
  select,
  disabled,
}: {
  stage: DemoStage;
  select: (stage: DemoStage) => void;
  disabled: boolean;
}) {
  return (
    <div
      className="experiment-controls"
      aria-label="Financial experiment playback"
    >
      <Button
        variant="secondary"
        disabled={disabled}
        aria-pressed={stage === "initial"}
        onClick={() => select("initial")}
      >
        View Initial Conditions
      </Button>
      <Button
        disabled={disabled}
        aria-pressed={stage === "results"}
        onClick={() => select("results")}
      >
        Show Reentrancy Experiment Results
      </Button>
      <Button
        disabled={disabled || stage === "initial"}
        aria-pressed={stage === "recovery"}
        onClick={() => select("recovery")}
      >
        Show Victim Recovery
      </Button>
      <Button
        variant="secondary"
        disabled={disabled}
        onClick={() => select("initial")}
      >
        Reset Experiment
      </Button>
    </div>
  );
}
