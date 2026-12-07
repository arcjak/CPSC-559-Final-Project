import { formatBalance } from "@lab/utils/currency";
import type {
  ChainHistory,
  ChainTransaction,
} from "@lab/features/transactions/chain-history.service";
import { StatusBadge } from "../../../shared/components/StatusBadge";
import type { TransactionEntry } from "../hooks/useTransactions";

export interface TransactionLogProps {
  entries: readonly TransactionEntry[];
  chain?: ChainHistory | null;
  chainError?: string | null;
}
function ChainEntry({ entry }: { entry: ChainTransaction }) {
  return (
    <li data-transaction-hash={entry.hash}>
      <div className="section-heading">
        <strong>
          {entry.operation} · {entry.version} vault
        </strong>
        <StatusBadge status={entry.status} />
      </div>
      <div className="transaction-detail">
        <span>
          {entry.amountWei === null
            ? "Contract interaction"
            : `${formatBalance(entry.amountWei)} requested`}
        </span>
        <time dateTime={entry.createdAt}>
          {new Date(entry.createdAt).toLocaleTimeString()}
        </time>
      </div>
      <p className="mono muted">Sender {entry.from}</p>
      <p className="mono muted">Recipient {entry.to ?? "Contract creation"}</p>
      <p className="hint">
        Transaction value: {formatBalance(entry.valueWei)} · Transferred to
        recipient: {formatBalance(entry.transferredValueWei)} · Block{" "}
        {entry.blockNumber}
      </p>
      {entry.status === "reverted" && (
        <p className="error">
          Reverted on-chain. No ETH value or vault events committed; gas was
          charged.
        </p>
      )}
      <p className="hash mono">{entry.hash}</p>
      {!!entry.events.length && (
        <details className="transaction-events">
          <summary>Vault transfer events ({entry.events.length})</summary>
          <ul>
            {entry.events.map((event, index) => (
              <li key={index}>
                {event.name === "Deposited" ? "Deposited by" : "Withdrawn to"}{" "}
                <code>{event.account}</code> · {formatBalance(event.amountWei)}
              </li>
            ))}
          </ul>
          <p className="hint">
            Mined vault events; separate from the top-level transaction value
            above.
          </p>
        </details>
      )}
    </li>
  );
}
export function TransactionLog({
  entries,
  chain,
  chainError,
}: TransactionLogProps) {
  const hashes = new Set(chain?.entries.map((entry) => entry.hash));
  const local = entries.filter(
    (entry) =>
      (!entry.hash || !hashes.has(entry.hash)) &&
      (!chain ||
        !entry.recipient ||
        chain.addresses.includes(entry.recipient.toLowerCase())),
  );
  return (
    <section className="panel" aria-labelledby="transactions-heading">
      <div className="section-heading">
        <div>
          <h2 id="transactions-heading">Transaction history</h2>
          <p>Live chain receipts and vault events · dashboard and terminal</p>
        </div>
        <span className="count">
          {(chain?.entries.length ?? 0) + local.length} operations
        </span>
      </div>
      {chainError && (
        <p role="alert" className="error">
          Chain history unavailable: {chainError}
        </p>
      )}
      {chain && (
        <p className="hint history-sync">
          Synced through block {chain.scannedThrough} of {chain.latestBlock} ·
          current vault deployments
        </p>
      )}
      {!chain?.entries.length && !local.length && (
        <div className="empty-state">
          Waiting for transactions on the active local vaults.
        </div>
      )}
      <ol className="transaction-list">
        {local.map((entry) => (
          <li key={entry.id}>
            <div className="section-heading">
              <strong>
                {entry.operation === "deposit" ? "Deposit" : "Withdrawal"} ·{" "}
                {entry.version} vault
              </strong>
              <StatusBadge status={entry.status} />
            </div>
            <div className="transaction-detail">
              <span>{formatBalance(entry.amountWei)} requested</span>
              <time dateTime={entry.createdAt}>
                {new Date(entry.createdAt).toLocaleTimeString()}
              </time>
            </div>
            <p className="mono muted">Sender {entry.account}</p>
            <p className="mono muted">
              Recipient {entry.recipient ?? "Not available"}
            </p>
            {entry.hash ? (
              <p className="hash mono">{entry.hash}</p>
            ) : (
              <p className="hint">
                {entry.status === "pending"
                  ? "Preparing transaction…"
                  : "No transaction was broadcast."}
              </p>
            )}
            {entry.hash && (
              <p className="hint">
                Awaiting chain-history synchronization; transfer details require
                a mined receipt.
              </p>
            )}
            {entry.error && (
              <p className="error" role="alert">
                {entry.error}
              </p>
            )}
            {entry.awaitingReceipt && (
              <p className="hint">
                Checking the submitted hash; no automatic resubmission.
              </p>
            )}
          </li>
        ))}
        {chain?.entries.map((entry) => (
          <ChainEntry key={entry.hash} entry={entry} />
        ))}
      </ol>
    </section>
  );
}
