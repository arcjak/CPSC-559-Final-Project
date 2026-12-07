export default function VaultCard({ vault, busy, onAction, amount }) {
  const secure = vault.name === 'SecureVault';
  return <article className={`vault-card ${secure ? 'secure' : 'vulnerable'}`}>
    <div className="card-heading"><span className="eyebrow">{secure ? '02 / PATCHED' : '01 / BASELINE'}</span>
      <span className={`badge ${secure ? 'good' : 'bad'}`}>{secure ? 'Protected' : 'Intentionally insecure'}</span></div>
    <h3>{secure ? 'Secure vault' : 'Vulnerable vault'}</h3>
    <p className="card-description">{secure ? 'Effects before transfers. Guarded withdrawals. Owner-only pause.' : 'Transfers before state updates. No pause authorization.'}</p>
    <div className="metrics"><div><span>Vault balance</span><strong>{vault.funds} <small>ETH</small></strong></div>
      <div><span>Your deposit</span><strong>{vault.credit} <small>ETH</small></strong></div></div>
    <div className="vault-status"><span className={`dot ${vault.paused ? 'amber' : ''}`} />{vault.paused ? 'Paused' : 'Accepting deposits'}<code title={vault.address}>{vault.address.slice(0, 8)}…{vault.address.slice(-6)}</code></div>
    <div className="button-row"><button disabled={busy || vault.paused} onClick={() => onAction(vault.name, 'deposit', amount)}>Deposit ETH</button>
      <button className="secondary" disabled={busy || vault.paused || Number(vault.credit) === 0} onClick={() => onAction(vault.name, 'withdraw')}>Withdraw all</button></div>
    <button className="text-button" disabled={busy} onClick={() => onAction(vault.name, vault.paused ? 'unpause' : 'pause')}>{vault.paused ? 'Unpause' : 'Pause'} with selected account</button>
  </article>;
}
