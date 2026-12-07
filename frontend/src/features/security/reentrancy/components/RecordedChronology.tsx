import type { VaultEvidence } from "../types";
import { amount } from "./ExperimentVaultCard";

export function RecordedChronology({ vaults }: { vaults: VaultEvidence[] }) {
  return (
    <details className="demo-source">
      <summary>View recorded observations in execution order</summary>
      <p>
        Each vault uses its own fixture. The report exports one callback
        snapshot, not a balance trace for every nested call. Sequence numbers
        below are observation order, not transaction or block numbers.
      </p>
      <div className="experiment-grid">
        {vaults.map((vault) => (
          <div key={vault.version}>
            <h3>{vault.version === "baseline" ? "Baseline" : "Secure"}</h3>
            <ol>
              <li>Initial funding snapshot: Not recorded.</li>
              <li>
                First callback: vault backing {amount(vault.callbackBacking)};
                participant credit {amount(vault.callbackCredit)}.
              </li>
              <li>
                Victim recovery:{" "}
                {vault.verified ? amount(vault.recovered) : "Not verified"}
                {vault.recoverySource === "observed narrative" &&
                  " (recorded observation)"}
                . Final vault funds: {amount(vault.finalVault)}.
              </li>
            </ol>
          </div>
        ))}
      </div>
    </details>
  );
}
