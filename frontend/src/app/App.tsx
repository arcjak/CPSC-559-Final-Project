import { useNetwork } from "../features/network/hooks/useNetwork";
import { NetworkStatus } from "../features/network/components/NetworkStatus";
import { VaultPanel } from "../features/vault/components/VaultPanel";
import { TransactionLog } from "../features/transactions/components/TransactionLog";
import { useChainHistory } from "../features/transactions/hooks/useChainHistory";
import { StatusBadge } from "../shared/components/StatusBadge";
import {
  TransactionProvider,
  useTransactions,
} from "../features/transactions/hooks/useTransactions";

function Dashboard() {
  const network = useNetwork();
  const transactions = useTransactions();
  const chain = useChainHistory();
  return (
    <main className="dashboard">
      <header className="page-header">
        <div>
          <h1>DeFi Security Lab</h1>
          <p>Live Ethereum vault workspace</p>
        </div>
        <div className="inline">
          <span className="muted">Ganache</span>
          <StatusBadge status={network.status} />
        </div>
      </header>
      <NetworkStatus network={network} disabled={transactions.pending} />
      <div className="vault-grid">
        {(["baseline", "secure"] as const).map((version) => (
          <VaultPanel
            key={version}
            version={version}
            account={network.account}
            connected={network.status === "connected"}
          />
        ))}
      </div>
      <TransactionLog
        entries={transactions.entries}
        chain={chain.history}
        chainError={chain.error}
      />
      <footer>
        CPSC 559 · Team 3 · Daniel Lee &amp; Gabriel Villaruel
        <br />
        Local Ganache environment. Simulated assets only.
      </footer>
    </main>
  );
}
export function App() {
  return (
    <TransactionProvider>
      <Dashboard />
    </TransactionProvider>
  );
}
