import {
  LOCAL_CHAIN_ID,
  LOCAL_NETWORK_ID,
  LOCAL_RPC_URL,
} from "@lab/blockchain/local-network";
import { Button } from "../../../shared/components/Button";
import type { useNetwork } from "../hooks/useNetwork";
import { formatBalance } from "@lab/utils/currency";

export interface NetworkStatusProps {
  network: ReturnType<typeof useNetwork>;
  disabled: boolean;
}
export function NetworkStatus({ network, disabled }: NetworkStatusProps) {
  return (
    <section
      className="panel network-panel"
      aria-label="Network and development account"
    >
      <div className="account-selector">
        <label htmlFor="account">Development account</label>
        <select
          id="account"
          value={network.account}
          onChange={(event) => network.setAccount(event.target.value)}
          disabled={disabled || !network.accounts.length}
        >
          {!network.accounts.length && (
            <option value="">Waiting for local accounts…</option>
          )}
          {network.accounts.map((address, index) => (
            <option key={address} value={address}>
              Account {index}
              {index === 0 ? " · deployer" : ""} — {address}
              {network.walletBalances[address] !== undefined
                ? ` · ${formatBalance(network.walletBalances[address]!)}`
                : ""}
            </option>
          ))}
        </select>
        <p className="wallet-balance">
          Wallet balance{" "}
          <strong data-testid="wallet-balance">
            {network.walletBalances[network.account] !== undefined
              ? formatBalance(network.walletBalances[network.account]!)
              : "—"}
          </strong>
        </p>
      </div>
      <div className="network-actions">
        <Button
          variant="secondary"
          onClick={() => {
            void network.refresh();
          }}
          disabled={disabled}
        >
          Reconnect
        </Button>
        <details className="network-details">
          <summary>Network details</summary>
          <p>
            {LOCAL_RPC_URL} · Chain {LOCAL_CHAIN_ID} · Network{" "}
            {LOCAL_NETWORK_ID}
          </p>
          <p>
            {network.accounts.length} development accounts · {network.status}
          </p>
        </details>
      </div>
      {network.error && (
        <p role="alert" className="error">
          {network.error}
        </p>
      )}
    </section>
  );
}
