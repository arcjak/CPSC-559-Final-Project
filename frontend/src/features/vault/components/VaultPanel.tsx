import type { VaultVersion } from "@lab/features/vault/vault.types";
import { formatBalance } from "@lab/utils/currency";
import { useVault } from "../hooks/useVault";
import { DepositForm } from "./DepositForm";
import { WithdrawalForm } from "./WithdrawalForm";
import { StatusBadge } from "../../../shared/components/StatusBadge";
import { Button } from "../../../shared/components/Button";
import { useTransactions } from "../../transactions/hooks/useTransactions";

export interface VaultPanelProps {
  version: VaultVersion;
  account: string;
  connected: boolean;
}
export function VaultPanel({ version, account, connected }: VaultPanelProps) {
  const vault = useVault(version, account, connected);
  const { entries } = useTransactions();
  const latest = entries.find(
    (entry) =>
      entry.version === version &&
      entry.account === account &&
      entry.recipient?.toLowerCase() === vault.state?.address.toLowerCase(),
  );
  const title = version === "baseline" ? "Baseline vault" : "Secure vault";
  const paused = vault.state?.version === "secure" && vault.state.paused;
  const disabled =
    vault.pending ||
    vault.loading ||
    !connected ||
    !vault.state ||
    Boolean(paused);
  return (
    <section className={`panel vault-panel ${version}`} aria-label={title}>
      <div className="section-heading">
        <div>
          <h2>{title}</h2>
        </div>
        <Button
          variant="secondary"
          onClick={() => {
            void vault.refresh();
          }}
          disabled={!connected || vault.pending}
        >
          Refresh
        </Button>
      </div>
      {vault.loading && (
        <p className="hint" role="status">
          Reading local vault…
        </p>
      )}
      {vault.error && (
        <p className="error" role="alert">
          {vault.error}
        </p>
      )}
      {!connected && (
        <p className="hint">Connect to Ganache to load this vault.</p>
      )}
      <dl className="balances">
        <div>
          <dt>Actual contract ETH</dt>
          <dd data-testid={`${version}-total`}>
            {vault.state ? formatBalance(vault.state.totalBalanceWei) : "—"}
          </dd>
        </div>
        <div>
          <dt>Your recorded vault credit</dt>
          <dd data-testid={`${version}-credit`}>
            {vault.balanceWei !== null ? formatBalance(vault.balanceWei) : "—"}
          </dd>
        </div>
      </dl>
      <p className="hint">
        Account credit is an accounting entry; contract ETH is the available
        backing.
      </p>
      {vault.state &&
        vault.balanceWei !== null &&
        vault.balanceWei > vault.state.totalBalanceWei && (
          <p className="error" data-testid={`${version}-shortfall`}>
            Shortfall against your credit:{" "}
            {formatBalance(vault.balanceWei - vault.state.totalBalanceWei)}
          </p>
        )}
      <details className="vault-address">
        <summary>Contract details</summary>
        <code>{vault.state?.address ?? "Not loaded"}</code>
      </details>
      {vault.state?.version === "secure" && (
        <div className="control-info">
          <StatusBadge status={paused ? "paused" : "active"} />
          <span>
            Per-transaction cap: {formatBalance(vault.state.withdrawalLimitWei)}
          </span>
        </div>
      )}
      <div className="vault-forms">
        <DepositForm
          disabled={disabled}
          onSubmit={(amount) => vault.submit("deposit", amount)}
        />
        <WithdrawalForm
          disabled={disabled}
          onSubmit={(amount) => vault.submit("withdraw", amount)}
        />
      </div>
      {vault.pending && (
        <p role="status" className="hint">
          A transaction is pending. Controls are locked until its outcome is
          known.
        </p>
      )}
      {latest && !vault.pending && (
        <p
          role="status"
          className={
            latest.status === "failed" ? "error" : "transaction-feedback"
          }
        >
          {latest.operation === "deposit" ? "Deposit" : "Withdrawal"}{" "}
          {latest.status}
          {latest.error ? ` · ${latest.error}` : ""}
        </p>
      )}
      {vault.state && (
        <p className="hint">
          Live read at block {vault.state.blockNumber} · updates automatically
        </p>
      )}
    </section>
  );
}
