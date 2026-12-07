import { useMemo, useState } from "react";
import type { SecurityReportSource } from "../../hooks/useSecurityReport";
import { extractExperimentEvidence } from "../utils/extractExperimentEvidence";
import type { DemoStage } from "../types";

export function useReentrancyDemo(source: SecurityReportSource) {
  const evidence = useMemo(
    () => (source.report ? extractExperimentEvidence(source.report) : null),
    [source.report],
  );
  const [selection, setSelection] = useState<{
    report: SecurityReportSource["report"];
    stage: DemoStage;
  }>({ report: null, stage: "initial" });
  const stage =
    selection.report === source.report ? selection.stage : "initial";
  const select = (stage: DemoStage) =>
    setSelection({ report: source.report, stage });
  return { evidence, stage, select };
}
