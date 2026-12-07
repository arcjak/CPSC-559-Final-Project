import { useMemo, useState } from "react";
import type { SecurityReportSource } from "./useSecurityReport";
import {
  extractExperimentResults,
  type ExperimentPhase,
} from "../utils/experimentResults";

export function useExperimentResults(source: SecurityReportSource) {
  const results = useMemo(
    () => (source.report ? extractExperimentResults(source.report) : null),
    [source.report],
  );
  const [selection, setSelection] = useState<{
    runId: string | null;
    phase: ExperimentPhase;
  }>({ runId: null, phase: "callback" });
  const runId = source.report?.runId ?? null;
  const phase = selection.runId === runId ? selection.phase : "callback";
  function setPhase(phase: ExperimentPhase) {
    setSelection({ runId, phase });
  }
  return { results, phase, setPhase, reset: () => setPhase("callback") };
}
