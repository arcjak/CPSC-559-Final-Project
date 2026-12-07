import { formatBalance } from "@lab/utils/currency";
import { barPercent } from "../../utils/experimentResults";
import type { DemoStage, VaultEvidence } from "../types";

export const amount = (value: bigint | null) =>
  value === null ? "Not recorded" : formatBalance(value);
export function ExperimentVaultCard({
  vault,
  stage,
}: {
  vault: VaultEvidence;
  stage: DemoStage;
}) {
  const state =
    stage === "initial"
      ? vault.initial
      : stage === "recovery" && vault.version === "secure"
        ? { ...vault.outcome, vault: vault.finalVault }
        : vault.outcome;
  const color =
    stage !== "initial" && vault.verified
      ? vault.version === "baseline"
        ? "failure"
        : "mitigated"
      : "unverified";
  const title =
    vault.version === "baseline"
      ? "Baseline Vault — Vulnerable"
      : "Secure Vault — Protected";
  const metrics: [string, bigint | null][] = [
    ["Initial vault balance", vault.initial.vault],
    ["Initial victim deposit", null],
    ["Actual ETH held by vault", state.vault],
    ["Victim’s recorded balance", state.victimCredit],
    ["Victim’s recoverable funds", state.recoverable],
    [
      "Victim funds recovered",
      stage === "recovery" && vault.verified ? vault.recovered : null,
    ],
    ["Test participant’s initial deposit", state.participantDeposit],
    ["Outstanding financial obligations (total)", state.obligations],
    [
      vault.version === "baseline" && stage !== "initial"
        ? "Financial shortfall against victim credit"
        : "Financial shortfall",
      state.shortfall,
    ],
  ];
  const coverage =
    state.victimCredit !== null &&
    state.victimCredit > 0n &&
    state.vault !== null
      ? barPercent(state.vault, state.victimCredit)
      : null;
  return (
    <article className={`experiment-vault ${color}`} aria-label={title}>
      <h3>{title}</h3>
      <p>Regression verification: {vault.result?.status ?? "NOT_VERIFIED"}</p>
      {!vault.result && (
        <p className="experiment-unavailable">Regression result unavailable.</p>
      )}
      <p className="experiment-outcome">
        {stage === "initial"
          ? "Awaiting recorded results"
          : !vault.verified
            ? "Outcome unverified"
            : vault.version === "baseline"
              ? "VULNERABILITY REPRODUCED"
              : "VULNERABILITY MITIGATED"}
      </p>
      {stage !== "initial" && vault.verified && (
        <p className="demo-result-explanation">
          {vault.version === "baseline" && vault.outcome.victimCredit !== null
            ? `The vault still owes the victim ${amount(vault.outcome.victimCredit)} but no longer possesses the funds necessary to repay them.`
            : "The secured vault preserves the victim’s financial backing under the same tested conditions."}
        </p>
      )}
      <p className="hint">
        {stage === "recovery"
          ? "Final snapshot after the victim’s recovery attempt"
          : stage === "results"
            ? vault.version === "baseline"
              ? "After bounded callbacks and failed victim withdrawal"
              : "Before victim recovery: separate snapshot not exported"
            : "Initial conditions: pre-callback snapshot not exported in the current report"}
      </p>
      <dl className="experiment-metrics">
        {metrics.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{amount(value)}</dd>
          </div>
        ))}
      </dl>
      <p className="experiment-solvency">
        <strong>Vault solvency: </strong>
        {state.shortfall !== null && state.shortfall > 0n
          ? "Insolvent for recorded obligations"
          : state.shortfall === 0n && state.obligations !== null
            ? "Solvent for recorded obligations"
            : "Unavailable — liabilities or backing not recorded"}
      </p>
      <div
        className={`experiment-bar ${coverage === null ? "unknown" : ""}`}
        role="img"
        aria-label={`Victim credit backing: ${coverage !== null ? `${coverage}%` : "Unavailable"}`}
      >
        {coverage !== null && <span style={{ width: `${coverage}%` }} />}
      </div>
      <p className="hint">Financial backing against recorded victim credit</p>
      {stage !== "initial" && vault.version === "secure" && (
        <p className="experiment-timing">
          Callback backing: {amount(vault.callbackBacking)}. Final vault balance{" "}
          <strong>after</strong> victim recovery: {amount(vault.finalVault)}.
          These are distinct measurement points; a final zero after recovery
          does not establish a loss.
        </p>
      )}
      {vault.result && (
        <details className="demo-source">
          <summary>
            {vault.result.id} · recorded test {vault.result.status}
          </summary>
          <p>{vault.result.observedBehavior}</p>
          <p>
            Source test: <code>{vault.result.testFile ?? "Not recorded"}</code>
          </p>
          <p>
            Solidity: <code>{vault.result.implementationFile}</code>
          </p>
          <p>Executed: {vault.result.executedAt ?? "Not recorded"}</p>
        </details>
      )}
    </article>
  );
}
